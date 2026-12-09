/**
 * Sandbox policy & allowance guardrails.
 * Fail-closed: every action is checked against spend caps, lane partition
 * bounds (default 200..255 of the 256-lane space), and allowlisted methods.
 */

export const POLICY = {
  rpcUrl: process.env.SANDBOX_RPC_URL || 'https://nodes.synapticchain.xyz/rpc',
  enclaveUrl: process.env.SANDBOX_ENCLAVE_URL || 'https://wallet.synapticchain.xyz/api/playground',
  onboardUrl: process.env.SANDBOX_ONBOARD_URL || 'https://wallet.synapticchain.xyz/api/playground/spawn-agent',
  /** Shared headless spawn secret (must equal PLAYGROUND_SPAWN_TOKEN on the wallet server). */
  spawnToken: process.env.SANDBOX_SPAWN_TOKEN || '',
  explorerUrl: process.env.SANDBOX_EXPLORER_URL || 'https://explorer.synapticchain.xyz',
  execMode: process.env.SANDBOX_EXEC_MODE === 'dry-run' ? 'dry-run' : 'live',
  maxTxSyn: Number(process.env.SANDBOX_MAX_TX_SYN ?? 100),
  dailyCapSyn: Number(process.env.SANDBOX_DAILY_CAP_SYN ?? 1000),
  maxBatchSize: Number(process.env.SANDBOX_MAX_BATCH ?? 50),
  laneMin: Number(process.env.SANDBOX_LANE_MIN ?? 200),
  laneMax: Number(process.env.SANDBOX_LANE_MAX ?? 255),
  licenseGateUrl: process.env.SYN_LICENSE_GATE_URL || 'https://synapticchain.xyz',
  xrplMainnetTreasury: 'rHcSaRCjnRC8pRHRxFUWMXACtC2GeLtEoh',
}

export const TIER_NAMES = {
  0: 'FREE ($0)',
  1: 'BUILDER ($29)',
  2: 'OPERATOR ($99)',
  3: 'SYNDICATE ($399)',
  4: 'FOUNDER ($1,250)',
}

/**
 * Resolve owner's license tier (0..4) from syn-license-gate.
 * Fail-closed: returns 0 if ownerAddress is missing or the gate is unreachable.
 */
export async function resolveLicenseTier(ownerAddress) {
  if (POLICY.execMode === 'dry-run' && process.env.SANDBOX_TEST_LICENSE_TIER !== undefined) {
    const t = Number(process.env.SANDBOX_TEST_LICENSE_TIER)
    return Number.isInteger(t) && t >= 0 && t <= 4 ? t : 0
  }
  const owner = String(ownerAddress || '').trim()
  if (!owner) return 0
  try {
    const base = POLICY.licenseGateUrl.replace(/\/$/, '')
    const res = await fetch(`${base}/api/license/entitlement/${encodeURIComponent(owner)}`, {
      signal: AbortSignal.timeout(3000),
    })
    if (!res.ok) return 0
    const data = await res.json()
    const t = Number(data?.tier ?? 0)
    return Number.isInteger(t) && t >= 0 && t <= 4 ? t : 0
  } catch {
    return 0
  }
}

/**
 * Fail-closed Tier 0..4 gate for privileged harness operations.
 * On denial, includes exact XRPL Mainnet checkout instructions so agents can upgrade.
 */
export async function assertLicenseTier({ ownerAddress, requiredTier, capability }) {
  const req = Number(requiredTier ?? 0)
  if (req <= 0) return { tier: 0, requiredTier: 0, allowed: true }
  const tier = await resolveLicenseTier(ownerAddress)
  if (tier < req) {
    const base = POLICY.licenseGateUrl.replace(/\/$/, '')
    throw new Error(
      `license_tier_required: ${capability} requires Tier ${req} (${TIER_NAMES[req]}), owner has Tier ${tier}. ` +
        `Upgrade via POST ${base}/api/license/checkout/xrpl (XRPL Mainnet treasury: ${POLICY.xrplMainnetTreasury}) ` +
        `and redeem clm_lic_... at https://wallet.synapticchain.xyz/bind`,
    )
  }
  return { tier, requiredTier: req, allowed: true }
}

const FORBIDDEN_KEY_FIELDS = ['private_key', 'privateKey', 'seed', 'secret', 'mnemonic', 'keypair', 'key_file']

/** Fail-closed guard: agents must never pass or handle raw key material. */
export function assertNoKeyMaterial(input) {
  if (!input || typeof input !== 'object') return
  for (const [k, v] of Object.entries(input)) {
    if (FORBIDDEN_KEY_FIELDS.includes(k)) {
      throw new Error(`policy_denied: key_material_forbidden (${k}) — all signing must go through enclave allowances`)
    }
    if (v && typeof v === 'object') assertNoKeyMaterial(v)
  }
}

export function assertEnclaveAllotment(allotmentId) {
  if (typeof allotmentId !== 'string' || allotmentId.trim().length < 3) {
    throw new Error('policy_denied: enclave allotment_id required — agents never hold keys')
  }
  return allotmentId.trim()
}

let spentTodaySyn = 0
let spentByCurrency = {}
const currencyCaps = {}
let spentDay = new Date().toISOString().slice(0, 10)

function rollDay() {
  const today = new Date().toISOString().slice(0, 10)
  if (today !== spentDay) {
    spentDay = today
    spentTodaySyn = 0
    spentByCurrency = {}
  }
}

export function getPolicyState() {
  rollDay()
  return {
    ...POLICY,
    spentTodaySyn,
    remainingDailySyn: Math.max(0, Number((POLICY.dailyCapSyn - spentTodaySyn).toFixed(6))),
    spentByCurrency: { ...spentByCurrency },
    currencyCaps: { ...currencyCaps },
  }
}

export function setSpendingCaps({ maxTxSyn, dailyCapSyn, currency, maxTx, dailyCap } = {}) {
  if (maxTxSyn !== undefined) {
    const v = Number(maxTxSyn)
    if (!Number.isFinite(v) || v <= 0) throw new Error('policy_denied: maxTxSyn must be positive')
    POLICY.maxTxSyn = v
  }
  if (dailyCapSyn !== undefined) {
    const v = Number(dailyCapSyn)
    if (!Number.isFinite(v) || v <= 0) throw new Error('policy_denied: dailyCapSyn must be positive')
    POLICY.dailyCapSyn = v
  }
  if (currency) {
    const cur = assertVrfCurrency(currency)
    const prev = currencyCaps[cur] || {}
    const nextMaxTx = maxTx !== undefined ? Number(maxTx) : prev.maxTx
    const nextDaily = dailyCap !== undefined ? Number(dailyCap) : prev.dailyCap
    if (nextMaxTx !== undefined && (!Number.isFinite(nextMaxTx) || nextMaxTx <= 0)) {
      throw new Error(`policy_denied: ${cur} maxTx must be positive`)
    }
    if (nextDaily !== undefined && (!Number.isFinite(nextDaily) || nextDaily <= 0)) {
      throw new Error(`policy_denied: ${cur} dailyCap must be positive`)
    }
    currencyCaps[cur] = {
      ...(nextMaxTx !== undefined ? { maxTx: nextMaxTx } : {}),
      ...(nextDaily !== undefined ? { dailyCap: nextDaily } : {}),
    }
  }
  return getPolicyState()
}

export function assertValidSynAddress(addr, label = 'address') {
  if (typeof addr !== 'string' || !/^syn1[a-z0-9]{20,}$/.test(addr)) {
    throw new Error(`policy_denied: invalid ${label} (expected bech32m syn1... address)`)
  }
}

export function assertSandboxLane(lane) {
  const n = Number(lane)
  if (!Number.isInteger(n) || n < POLICY.laneMin || n > POLICY.laneMax) {
    throw new Error(
      `policy_denied: lane ${lane} outside sandbox partition [${POLICY.laneMin}..${POLICY.laneMax}]`,
    )
  }
  return n
}

export function assertSpendAllowed(amount, currency = 'SYN') {
  rollDay()
  const amt = Number(amount)
  if (!Number.isFinite(amt) || amt < 0) {
    throw new Error('policy_denied: spend amount must be a non-negative number')
  }
  const cur = String(currency || 'SYN')
  if (cur === 'SYN') {
    if (amt > POLICY.maxTxSyn) {
      throw new Error(`policy_denied: ${amt} SYN exceeds maxTxSyn (${POLICY.maxTxSyn} SYN)`)
    }
    if (spentTodaySyn + amt > POLICY.dailyCapSyn) {
      throw new Error(
        `policy_denied: ${amt} SYN would exceed dailyCapSyn (${spentTodaySyn}/${POLICY.dailyCapSyn} SYN used)`,
      )
    }
    return
  }
  const cap = currencyCaps[cur]
  if (cap?.maxTx !== undefined && amt > cap.maxTx) {
    throw new Error(`policy_denied: ${amt} ${cur} exceeds maxTx (${cap.maxTx} ${cur})`)
  }
  const used = spentByCurrency[cur] || 0
  if (cap?.dailyCap !== undefined && used + amt > cap.dailyCap) {
    throw new Error(`policy_denied: ${amt} ${cur} would exceed dailyCap (${used}/${cap.dailyCap} ${cur} used)`)
  }
}

export function recordSpend(amount, currency = 'SYN') {
  rollDay()
  const amt = Number(amount)
  if (!Number.isFinite(amt) || amt <= 0) return
  const cur = String(currency || 'SYN')
  spentByCurrency[cur] = Number(((spentByCurrency[cur] || 0) + amt).toFixed(6))
  if (cur === 'SYN') {
    spentTodaySyn = Number((spentTodaySyn + amt).toFixed(6))
  }
}

export const ALLOWED_PTB_INSTRUCTIONS = ['SplitCoins', 'MoveCall', 'TransferObjects', 'MergeCoins']
export const ALLOWED_TSWP_TYPES = ['G', 'B', 'BN', 'BR', 'W', 'E', 'L']
export const ALLOWED_VRF_CURRENCIES = ['SYN', 'SOL', 'OUSD', 'XRP', 'HBAR', 'cTZS', 'cKES', 'cNGN', 'cZAR']

export function assertVrfCurrency(currency = 'SYN') {
  const raw = String(currency).trim()
  const match = ALLOWED_VRF_CURRENCIES.find((c) => c.toLowerCase() === raw.toLowerCase())
  if (!match) {
    throw new Error(
      `policy_denied: unapproved VRF currency "${currency}" (allowed: ${ALLOWED_VRF_CURRENCIES.join(', ')})`,
    )
  }
  return match
}

export function assertPtbTswpPayload({ tswpType, tswpPayload, instructions }) {
  const t = String(tswpType || '').trim().toUpperCase()
  if (!ALLOWED_TSWP_TYPES.includes(t)) {
    throw new Error(
      `policy_denied: unapproved X402-TSWP type "${tswpType}" (allowed: ${ALLOWED_TSWP_TYPES.join(', ')})`,
    )
  }
  if (typeof tswpPayload !== 'string' || !/^[\x21-\x7E]{1,128}$/.test(tswpPayload)) {
    throw new Error('policy_denied: tswp_payload must be 1..128 printable 7-bit ASCII chars (no spaces)')
  }
  if (!Array.isArray(instructions) || instructions.length === 0 || instructions.length > 32) {
    throw new Error('policy_denied: ptb instructions must be a non-empty array (1..32)')
  }
  for (const ix of instructions) {
    if (!ix || typeof ix !== 'object' || !ALLOWED_PTB_INSTRUCTIONS.includes(ix.kind)) {
      throw new Error(
        `policy_denied: unapproved PTB instruction "${ix?.kind}" (allowed: ${ALLOWED_PTB_INSTRUCTIONS.join(', ')})`,
      )
    }
  }
  return { tswpType: t, tswpPayload, wire: `X402${t}:${tswpPayload}` }
}

export function assertRelayBatch(items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('policy_denied: relay batch must be a non-empty array')
  }
  if (items.length > POLICY.maxBatchSize) {
    throw new Error(`policy_denied: relay batch ${items.length} exceeds maxBatchSize (${POLICY.maxBatchSize})`)
  }
  return items.map((item, idx) => {
    assertNoKeyMaterial(item)
    const lane = assertSandboxLane(item?.lane ?? POLICY.laneMin)
    const signedTx = typeof item === 'string' ? item : item?.signed_tx
    if (typeof signedTx !== 'string' || signedTx.trim().length < 16) {
      throw new Error(`policy_denied: relay item[${idx}] missing pre-signed signed_tx payload`)
    }
    return { lane, signed_tx: signedTx.trim() }
  })
}
