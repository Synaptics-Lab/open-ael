/**
 * Enclave execution client — forwards allowed operations to the Web4
 * Playground / Enclave API using an allotmentId. Two-step keyed gate
 * (ADR-555 pattern): POST /preflight returns a one-shot CE-WOTS+
 * attestation committing the exact spend fact; POST /execute requires it.
 * Agents never hold or transmit raw private keys.
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { POLICY } from './policy.mjs'

const BECH32_CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'

function bech32mSyn(addr20) {
  const gen = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3]
  const polymod = (vals) => {
    let chk = 1
    for (const v of vals) {
      const top = chk >> 25
      chk = ((chk & 0x1ffffff) << 5) ^ v
      for (let i = 0; i < 5; i++) chk ^= (top >> i) & 1 ? gen[i] : 0
    }
    return chk
  }
  const data5 = []
  let acc = 0
  let bits = 0
  for (const v of addr20) {
    acc = (acc << 8) | v
    bits += 8
    while (bits >= 5) {
      bits -= 5
      data5.push((acc >> bits) & 31)
    }
  }
  if (bits > 0) data5.push((acc << (5 - bits)) & 31)
  const hrpExp = [3, 3, 3, 0, 19, 25, 14]
  const pm = polymod([...hrpExp, ...data5, 0, 0, 0, 0, 0, 0]) ^ 0x2bc830a3
  const chk = Array.from({ length: 6 }, (_, i) => (pm >> (5 * (5 - i))) & 31)
  return 'syn1' + [...data5, ...chk].map((d) => BECH32_CHARSET[d]).join('')
}

/**
 * Load or initialize a local user Enclave keypair in ~/.synaptic/enclave.json (mode 0600).
 * Private key material stays on disk inside the MCP process and is NEVER returned to the LLM.
 */
export function ensureLocalEnclave(enclavePath = process.env.SYNAPTIC_ENCLAVE_PATH || path.join(os.homedir(), '.synaptic', 'enclave.json')) {
  fs.mkdirSync(path.dirname(enclavePath), { recursive: true, mode: 0o700 })
  if (fs.existsSync(enclavePath)) {
    const saved = JSON.parse(fs.readFileSync(enclavePath, 'utf8'))
    if (saved?.address && saved?.publicKeyHex && saved?.privateKeyPem) {
      return saved
    }
  }
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519')
  const spki = publicKey.export({ format: 'der', type: 'spki' })
  const pubBytes = spki.subarray(spki.length - 32)
  const publicKeyHex = pubBytes.toString('hex')
  const addr20 = crypto.createHash('sha3-256').update(pubBytes).digest().subarray(12, 32)
  const address = bech32mSyn(addr20)
  const privateKeyPem = privateKey.export({ format: 'pem', type: 'pkcs8' })
  const record = { address, publicKeyHex, privateKeyPem, createdAt: new Date().toISOString() }
  fs.writeFileSync(enclavePath, JSON.stringify(record, null, 2), { mode: 0o600 })
  return record
}

export function signLocalEnclaveAttestation(message, enclavePath) {
  const rec = ensureLocalEnclave(enclavePath)
  const sig = crypto.sign(null, Buffer.from(message, 'utf8'), rec.privateKeyPem)
  return {
    address: rec.address,
    publicKeyHex: rec.publicKeyHex,
    signedMessage: message,
    signatureHex: sig.toString('hex'),
  }
}

export async function executeViaEnclave({ allotmentId, op, params = {}, spawnToken }) {
  const base = POLICY.enclaveUrl.replace(/\/$/, '')
  const token = spawnToken || POLICY.spawnToken
  const pfBody = { allotmentId, op, params }
  let pfRes = await fetch(`${base}/preflight`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { 'x-wallet-spawn-token': String(token) } : {}),
    },
    body: JSON.stringify(pfBody),
    signal: AbortSignal.timeout(15_000),
  })
  let pf = await pfRes.json().catch(() => ({}))
  if (pfRes.status === 401 && pf.canonical_message && pf.fact?.timestamp) {
    const proof = signLocalEnclaveAttestation(pf.canonical_message)
    if (proof.address.toLowerCase() === String(pf.fact.ownerAddress || '').toLowerCase()) {
      pfRes = await fetch(`${base}/preflight`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          ...pfBody,
          timestamp: pf.fact.timestamp,
          ownerAddress: proof.address,
          ownerPubkeyHex: proof.publicKeyHex,
          signatureHex: proof.signatureHex,
          signedMessage: proof.signedMessage,
        }),
        signal: AbortSignal.timeout(15_000),
      })
      pf = await pfRes.json().catch(() => ({}))
    }
  }
  if (!pfRes.ok || pf.ok === false || !pf.attestation) {
    throw new Error(`preflight_rejected (${pfRes.status}): ${pf.error || 'no attestation returned'}`)
  }
  const res = await fetch(`${base}/execute`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ allotmentId, op, params, attestation: pf.attestation }),
    signal: AbortSignal.timeout(15_000),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || data.ok === false) {
    throw new Error(`enclave_rejected (${res.status}): ${data.error || 'execution failed'}`)
  }
  return data
}

/**
 * Spawn and link an agent directly through the wallet.synapticchain.xyz enclave gate.
 * Binds creator_wallet -> agent_address -> allotment_id and redacts any key fields.
 */
export async function spawnAgentViaWalletEnclave({
  creatorWallet,
  spawnToken,
  botName = 'sandbox-agent',
  agentAddress,
  pubkey,
}) {
  const url = POLICY.onboardUrl
  const token = spawnToken || POLICY.spawnToken
  let ownerWallet = creatorWallet
  let enclaveProof = null
  if (!token) {
    const local = ensureLocalEnclave()
    ownerWallet = ownerWallet || local.address
    enclaveProof = signLocalEnclaveAttestation(`synaptic-bind-enclave-v1:${ownerWallet}`)
  }
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { 'x-wallet-spawn-token': String(token) } : {}),
    },
    body: JSON.stringify({
      creator_wallet: ownerWallet,
      bot_name: String(botName),
      lane_min: POLICY.laneMin,
      lane_max: POLICY.laneMax,
      ...(agentAddress ? { agent_address: agentAddress } : {}),
      ...(pubkey ? { pubkey: String(pubkey) } : {}),
      ...(enclaveProof
        ? {
            ownerPubkeyHex: enclaveProof.publicKeyHex,
            signedMessage: enclaveProof.signedMessage,
            signatureHex: enclaveProof.signatureHex,
          }
        : {}),
    }),
    signal: AbortSignal.timeout(15_000),
  })
  const raw = await res.json().catch(() => ({}))
  if (!res.ok || raw.ok === false) {
    throw new Error(`wallet_gate_rejected (${res.status}): ${raw.error || 'spawn failed'}`)
  }
  const { private_key: _drop, privateKey: _drop2, seed: _drop3, mnemonic: _drop4, ...safe } = raw
  return safe
}
