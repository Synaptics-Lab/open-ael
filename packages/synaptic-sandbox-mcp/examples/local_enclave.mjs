#!/usr/bin/env node
/**
 * local_enclave.mjs — Local Zero-Key Secure Enclave Service (Tier 0+ / All Tiers)
 *
 * Binds strictly to 127.0.0.1:8413 (LOCAL_ENCLAVE_HOST / LOCAL_ENCLAVE_PORT),
 * loads/creates ~/.synaptic/enclave.json (0600) via ensureLocalEnclave(), and
 * exposes /health + /attest while NEVER returning private key material.
 */
import http from 'node:http'
import { ensureLocalEnclave, signLocalEnclaveAttestation } from '../src/enclave.mjs'

const HOST = process.env.LOCAL_ENCLAVE_HOST || '127.0.0.1'
const PORT = Number(process.env.LOCAL_ENCLAVE_PORT || 8413)
const MAX_BODY_BYTES = 4096
const APPROVED_PREFIXES = [
  'synaptic-bind-enclave-v1:',
  'SYNAPTIC-PLAYGROUND-SPEND::v1::',
  'synaptic-license-redeem-v1:',
]

const enclave = ensureLocalEnclave()

function sendJson(res, status, body) {
  res.setHeader('x-content-type-options', 'nosniff')
  res.setHeader('cache-control', 'no-store')
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(body))
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/health') {
    return sendJson(res, 200, {
      ok: true,
      enclaveId: 'local-enclave-v1',
      address: enclave.address,
      publicKeyHex: enclave.publicKeyHex,
      keys_held_by_agent: false,
    })
  }

  if (req.method === 'POST' && req.url === '/attest') {
    const chunks = []
    let total = 0
    let tooLarge = false
    for await (const chunk of req) {
      total += chunk.length
      if (total > MAX_BODY_BYTES) {
        tooLarge = true
        break
      }
      chunks.push(chunk)
    }
    if (tooLarge) {
      return sendJson(res, 413, { ok: false, error: 'payload_too_large' })
    }
    let body
    try {
      body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
    } catch {
      return sendJson(res, 400, { ok: false, error: 'invalid_json' })
    }
    const message = typeof body.message === 'string' ? body.message : ''
    if (!APPROVED_PREFIXES.some((p) => message.startsWith(p))) {
      return sendJson(res, 403, { ok: false, error: 'unapproved_attestation_domain' })
    }
    const proof = signLocalEnclaveAttestation(message)
    return sendJson(res, 200, {
      ok: true,
      address: proof.address,
      publicKeyHex: proof.publicKeyHex,
      signedMessage: proof.signedMessage,
      signatureHex: proof.signatureHex,
    })
  }

  return sendJson(res, 404, { ok: false, error: 'not_found' })
})

server.listen(PORT, HOST, () => {
  console.log(`Synaptic local enclave listening on http://${HOST}:${PORT} (address=${enclave.address})`)
})
