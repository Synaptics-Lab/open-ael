/**
 * XRPL Amendment-Aware Cross-Chain Credit Adapter (XLS-85 / XLS-75 / XLS-56 / XLS-47 / XLS-65 / XLS-66)
 *
 * Probed against https://xrpl.org/resources/known-amendments & live XRPL `feature` RPC:
 *  - Testnet (altnet) ENABLED now: TokenEscrow (XLS-85), PermissionDelegationV1_1 (XLS-75),
 *    BatchV1_1 (XLS-56), PriceOracle (XLS-47), Credentials (XLS-70), PermissionedDomains (XLS-80),
 *    PermissionedDEX (XLS-81), MPTokensV1 (XLS-33).
 *  - Devnet ENABLED now (supported=true on Testnet): SingleAssetVault (XLS-65),
 *    LendingProtocol / LendingProtocolV1_1 (XLS-66).
 *
 * Security Law: Zero raw private keys (`keys_held: false`). Only builds unsigned
 * XRPL payloads / Enclave intents and verifies policy & amendment invariants.
 */

import crypto from 'node:crypto'

export const XRPL_NETWORKS = {
  testnet: {
    name: 'XRPL Testnet (altnet)',
    rpcUrl: 'https://s.altnet.rippletest.net:51234',
    wsUrl: 'wss://s.altnet.rippletest.net:51233',
  },
  devnet: {
    name: 'XRPL Devnet',
    rpcUrl: 'https://s.devnet.rippletest.net:51234',
    wsUrl: 'wss://s.devnet.rippletest.net:51233',
  },
}

const RIPPLE_EPOCH_OFFSET = 946684800

export const TRACKED_AMENDMENTS = [
  'TokenEscrow',
  'fixTokenEscrowV1',
  'PermissionDelegationV1_1',
  'BatchV1_1',
  'fixBatchV1_2',
  'PriceOracle',
  'fixPriceOracleOrder',
  'Credentials',
  'PermissionedDomains',
  'PermissionedDEX',
  'MPTokensV1',
  'SingleAssetVault',
  'LendingProtocol',
  'LendingProtocolV1_1',
]

// Permissions a zero-key bot is NEVER allowed to receive via DelegateSet (XLS-75)
const FORBIDDEN_DELEGATE_PERMISSIONS = new Set([
  'AccountSet',
  'AccountDelete',
  'SetRegularKey',
  'SignerListSet',
  'DelegateSet',
  'DepositPreauth',
  'TrustSet',
])

const ALLOWED_BOT_DELEGATE_PERMISSIONS = new Set([
  'OfferCreate',
  'OfferCancel',
  'EscrowFinish',
  'EscrowCancel',
  'Payment',
  'LoanPay',
  'VaultDeposit',
  'VaultWithdraw',
])

export function toRippleTime(unixSeconds) {
  return Math.max(0, Math.floor(unixSeconds) - RIPPLE_EPOCH_OFFSET)
}

/**
 * Generate a 32-byte preimage + SHA-256 hashlock + RFC crypto-condition (PREIMAGE-SHA-256).
 */
export function createHashlockPair(preimageHex) {
  const preimage = preimageHex
    ? Buffer.from(preimageHex.replace(/^0x/i, ''), 'hex')
    : crypto.randomBytes(32)
  if (preimage.length !== 32) {
    throw new Error('Preimage must be exactly 32 bytes (64 hex chars)')
  }
  const digest = crypto.createHash('sha256').update(preimage).digest()
  // DER-encoded PREIMAGE-SHA-256 condition (A0 25 80 20 <32-byte-hash> 81 01 20)
  const condition = Buffer.concat([
    Buffer.from([0xa0, 0x25, 0x80, 0x20]),
    digest,
    Buffer.from([0x81, 0x01, 0x20]),
  ])
  // DER-encoded PREIMAGE-SHA-256 fulfillment (A0 22 80 20 <32-byte-preimage>)
  const fulfillment = Buffer.concat([Buffer.from([0xa0, 0x22, 0x80, 0x20]), preimage])
  return {
    preimageHex: preimage.toString('hex').toUpperCase(),
    hashlockHex: '0x' + digest.toString('hex'),
    conditionHex: condition.toString('hex').toUpperCase(),
    fulfillmentHex: fulfillment.toString('hex').toUpperCase(),
  }
}

/**
 * Probe live XRPL `feature` RPC to detect enabled/supported amendments.
 */
export async function probeXrplAmendments(network = 'testnet', rpcUrlOverride) {
  const net = XRPL_NETWORKS[network] || XRPL_NETWORKS.testnet
  const rpcUrl = rpcUrlOverride || net.rpcUrl
  const res = await fetch(rpcUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ method: 'feature', params: [{}] }),
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) throw new Error(`XRPL feature RPC HTTP ${res.status}`)
  const json = await res.json()
  const rawFeatures = json?.result?.features || {}
  const byName = {}
  for (const [id, info] of Object.entries(rawFeatures)) {
    if (info && info.name && TRACKED_AMENDMENTS.includes(info.name)) {
      byName[info.name] = {
        id,
        enabled: Boolean(info.enabled),
        supported: Boolean(info.supported),
      }
    }
  }
  const has = (name) => Boolean(byName[name]?.enabled)
  const nativeLendingReady = has('SingleAssetVault') && (has('LendingProtocol') || has('LendingProtocolV1_1'))
  const escrowDelegationReady = has('TokenEscrow') && has('PermissionDelegationV1_1') && has('BatchV1_1')
  const recommendedCreditMode = nativeLendingReady
    ? 'xls65_xls66_native_lending'
    : escrowDelegationReady
      ? 'xls85_xls75_xls56_escrow_delegation'
      : 'legacy_xrp_escrow_only'

  return {
    ok: true,
    network,
    rpcUrl,
    recommendedCreditMode,
    nativeLendingReady,
    escrowDelegationReady,
    amendments: byName,
  }
}

/**
 * XLS-85 TokenEscrow: supports XRP (string drops), IOU ({currency, issuer, value}), or MPT ({mpt_issuance_id, value}).
 */
export function buildTokenEscrowTx({
  account,
  destination,
  asset = 'XRP',
  amount,
  issuer,
  mptIssuanceId,
  conditionHex,
  cancelAfterUnix,
  finishAfterUnix,
}) {
  if (!account || !destination) throw new Error('account and destination are required')
  if (!(Number(amount) > 0)) throw new Error('amount must be positive')
  const nowSec = Math.floor(Date.now() / 1000)
  const cancelAfter = toRippleTime(cancelAfterUnix || nowSec + 3600)
  const finishAfter = finishAfterUnix ? toRippleTime(finishAfterUnix) : undefined

  let xrplAmount
  let assetKind
  if (mptIssuanceId) {
    assetKind = 'MPT'
    xrplAmount = { mpt_issuance_id: mptIssuanceId, value: String(amount) }
  } else if (String(asset).toUpperCase() !== 'XRP') {
    if (!issuer) throw new Error(`issuer is required for XLS-85 TokenEscrow IOU (${asset})`)
    assetKind = 'IOU'
    xrplAmount = { currency: String(asset).toUpperCase(), issuer, value: String(amount) }
  } else {
    assetKind = 'XRP'
    xrplAmount = String(Math.round(Number(amount) * 1_000_000))
  }

  const tx = {
    TransactionType: 'EscrowCreate',
    Account: account,
    Destination: destination,
    Amount: xrplAmount,
    CancelAfter: cancelAfter,
  }
  if (finishAfter !== undefined) tx.FinishAfter = finishAfter
  if (conditionHex) tx.Condition = conditionHex
  return {
    amendment: assetKind === 'XRP' ? 'Escrow' : 'TokenEscrow (XLS-85)',
    assetKind,
    tx,
  }
}

/**
 * XLS-75 PermissionDelegationV1_1: Delegate ONLY safe, bounded bot permissions (zero master keys).
 */
export function buildDelegateSetTx({
  account,
  authorize,
  permissions = ['OfferCreate', 'OfferCancel', 'EscrowFinish'],
}) {
  if (!account || !authorize) throw new Error('account and authorize (bot account) are required')
  if (account === authorize) throw new Error('Cannot delegate to self')
  if (!Array.isArray(permissions) || permissions.length === 0) {
    throw new Error('At least one permission is required')
  }
  for (const p of permissions) {
    if (FORBIDDEN_DELEGATE_PERMISSIONS.has(p) || !ALLOWED_BOT_DELEGATE_PERMISSIONS.has(p)) {
      throw new Error(`Unsafe or unsupported bot DelegateSet permission rejected: ${p}`)
    }
  }
  return {
    amendment: 'PermissionDelegationV1_1 (XLS-75)',
    keys_held: false,
    tx: {
      TransactionType: 'DelegateSet',
      Account: account,
      Authorize: authorize,
      Permissions: permissions.map((p) => ({ Permission: { PermissionValue: p } })),
    },
  }
}

/**
 * XLS-56 BatchV1_1: Atomic all-or-nothing multi-transaction wrapper.
 */
export function buildAtomicBatchTx({ account, mode = 'AllOrNothing', rawTransactions }) {
  if (!account) throw new Error('account is required')
  if (!Array.isArray(rawTransactions) || rawTransactions.length < 2 || rawTransactions.length > 8) {
    throw new Error('BatchV1_1 requires between 2 and 8 inner transactions')
  }
  const flagByMode = {
    AllOrNothing: 0x00010000,
    OnlyOne: 0x00020000,
    UntilFailure: 0x00040000,
    Independent: 0x00080000,
  }
  const flags = flagByMode[mode]
  if (!flags) throw new Error(`Unsupported BatchV1_1 mode: ${mode}`)
  return {
    amendment: 'BatchV1_1 (XLS-56)',
    mode,
    tx: {
      TransactionType: 'Batch',
      Account: account,
      Flags: flags,
      RawTransactions: rawTransactions.map((inner) => ({
        RawTransaction: {
          ...inner,
          Flags: (inner.Flags || 0) | 0x40000000, // tfInnerBatchTxn
          Fee: '0',
          SigningPubKey: '',
        },
      })),
    },
  }
}

/**
 * XLS-65 SingleAssetVault + XLS-66 LendingProtocol native payloads (enabled on XRPL Devnet now).
 */
export function buildNativeVaultAndLoanTx({
  lender,
  broker,
  borrower,
  asset = 'XRP',
  issuer,
  principal,
  aprBps = 800,
  tenorSecs = 86400,
  vaultId,
  loanBrokerId,
  domainId,
}) {
  if (!lender || !(Number(principal) > 0)) {
    throw new Error('lender and positive principal are required')
  }
  const xrplAsset =
    String(asset).toUpperCase() === 'XRP'
      ? { currency: 'XRP' }
      : { currency: String(asset).toUpperCase(), issuer }
  const amountVal =
    String(asset).toUpperCase() === 'XRP'
      ? String(Math.round(Number(principal) * 1_000_000))
      : { currency: String(asset).toUpperCase(), issuer, value: String(principal) }

  const vaultCreateTx = {
    TransactionType: 'VaultCreate',
    Account: lender,
    Asset: xrplAsset,
    ...(domainId ? { DomainID: domainId } : {}),
  }
  const vaultDepositTx = {
    TransactionType: 'VaultDeposit',
    Account: lender,
    VaultID: vaultId || '<VAULT_ID_FROM_VAULT_CREATE>',
    Amount: amountVal,
  }
  const loanBrokerSetTx = {
    TransactionType: 'LoanBrokerSet',
    Account: broker || lender,
    VaultID: vaultId || '<VAULT_ID_FROM_VAULT_CREATE>',
    ManagementFeeRate: 100, // 1.00%
    DebtMaximum: String(principal),
  }
  const loanSetTx = borrower
    ? {
        TransactionType: 'LoanSet',
        Account: broker || lender,
        Counterparty: borrower,
        LoanBrokerID: loanBrokerId || '<LOAN_BROKER_ID>',
        PrincipalRequested: String(principal),
        InterestRate: Math.round(Number(aprBps)),
        PaymentTotal: 1,
        PaymentInterval: Math.max(60, Math.round(Number(tenorSecs))),
      }
    : null

  return {
    amendments: ['SingleAssetVault (XLS-65)', 'LendingProtocolV1_1 (XLS-66)'],
    vaultCreateTx,
    vaultDepositTx,
    loanBrokerSetTx,
    loanSetTx,
  }
}

/**
 * XLS-47 PriceOracle aggregate query helper for cross-rail LTV pricing.
 */
export function buildPriceOracleRequest({ baseAsset = 'XRP', quoteAsset = 'USD', oracles = [] }) {
  return {
    amendment: 'PriceOracle (XLS-47)',
    rpcRequest: {
      method: 'get_aggregate_price',
      params: [
        {
          base_asset: String(baseAsset).toUpperCase(),
          quote_asset: String(quoteAsset).toUpperCase(),
          trim: 20,
          oracles,
        },
      ],
    },
  }
}

/**
 * In-memory sandbox credit book (mirrors EscrowCreditBook.syn state machine for
 * deterministic MCP testing and pre-broadcast validation).
 */
const offers = new Map()
const loans = new Map()
let offerSeq = 1
let loanSeq = 1

export function resetCreditBookForTest() {
  offers.clear()
  loans.clear()
  offerSeq = 1
  loanSeq = 1
}

export function postCreditOffer({
  lender,
  rail = 'XRPL',
  asset = 'XRP',
  principal,
  aprBps = 800,
  tenorSecs = 86400,
  creditMode = 0, // 0 = Model A (Over-Collateralized HTLC/DvP), 1 = Model B (Zero-Key Bot Credit)
  minLtvBps = 15000,
  stopLossBps = 1000,
  xrplMode = 'xls85_xls75_xls56_escrow_delegation',
  escrowRef,
  issuer,
  mptIssuanceId,
}) {
  if (!lender) throw new Error('lender address is required')
  if (!(Number(principal) > 0)) throw new Error('principal must be positive')
  if (creditMode !== 0 && creditMode !== 1) throw new Error('creditMode must be 0 (Model A) or 1 (Model B)')
  if (Number(aprBps) < 0 || Number(aprBps) > 10000) throw new Error('aprBps out of range [0..10000]')
  if (Number(stopLossBps) < 0 || Number(stopLossBps) > 5000) throw new Error('stopLossBps out of range [0..5000]')

  const id = `off_${offerSeq++}`
  const hashlock = createHashlockPair()
  const record = {
    id,
    status: 'open',
    lender,
    rail: String(rail).toUpperCase(),
    asset: String(asset).toUpperCase(),
    principal: Number(principal),
    aprBps: Number(aprBps),
    tenorSecs: Number(tenorSecs),
    creditMode,
    minLtvBps: Number(minLtvBps),
    stopLossBps: Number(stopLossBps),
    xrplMode,
    escrowRef: escrowRef || `escrow:${rail.toLowerCase()}:${id}`,
    hashlockHex: hashlock.hashlockHex,
    conditionHex: hashlock.conditionHex,
    createdAt: new Date().toISOString(),
  }

  let xrplPlan = null
  if (record.rail === 'XRPL') {
    if (xrplMode === 'xls65_xls66_native_lending') {
      xrplPlan = buildNativeVaultAndLoanTx({
        lender,
        asset: record.asset,
        issuer,
        principal: record.principal,
        aprBps: record.aprBps,
        tenorSecs: record.tenorSecs,
      })
    } else {
      xrplPlan = buildTokenEscrowTx({
        account: lender,
        destination: lender,
        asset: record.asset,
        issuer,
        mptIssuanceId,
        amount: record.principal,
        conditionHex: hashlock.conditionHex,
        cancelAfterUnix: Math.floor(Date.now() / 1000) + record.tenorSecs,
      })
    }
  }

  offers.set(id, record)
  return { offer: record, xrplPlan }
}

export function acceptCreditOffer({
  offerId,
  borrower,
  collateralRail = 'L1',
  collateralAmount,
  collateralRef,
  botPermissions,
  nowSec = Math.floor(Date.now() / 1000),
}) {
  const offer = offers.get(offerId)
  if (!offer) throw new Error(`Offer not found: ${offerId}`)
  if (offer.status !== 'open') throw new Error(`Offer ${offerId} is not open (${offer.status})`)
  if (!borrower) throw new Error('borrower address is required')
  if (borrower.toLowerCase() === offer.lender.toLowerCase()) {
    throw new Error('Lender cannot self-borrow')
  }
  if (!(Number(collateralAmount) > 0)) {
    throw new Error('Positive collateral (Model A) or upfront margin (Model B) is required')
  }

  const interestDue = Number(((offer.principal * offer.aprBps) / 10000).toFixed(6))
  const cancelAfter = nowSec + offer.tenorSecs
  const id = `loan_${loanSeq++}`

  let delegationTx = null
  if (offer.creditMode === 1 && offer.rail === 'XRPL') {
    delegationTx = buildDelegateSetTx({
      account: offer.lender,
      authorize: borrower,
      permissions: botPermissions || ['OfferCreate', 'OfferCancel', 'EscrowFinish'],
    })
  }

  offer.status = 'filled'
  const loan = {
    id,
    offerId,
    status: 'active',
    lender: offer.lender,
    borrower,
    rail: offer.rail,
    asset: offer.asset,
    creditMode: offer.creditMode,
    principal: offer.principal,
    interestDue,
    totalDue: Number((offer.principal + interestDue).toFixed(6)),
    drawn: 0,
    repaid: 0,
    repayFirst: true,
    collateralRail: String(collateralRail).toUpperCase(),
    collateralAmount: Number(collateralAmount),
    collateralRef: collateralRef || `col:${collateralRail.toLowerCase()}:${id}`,
    hashlockHex: offer.hashlockHex,
    conditionHex: offer.conditionHex,
    cancelAfter,
    stopLossBps: offer.stopLossBps,
    xrplMode: offer.xrplMode,
    settlementProof: null,
    liquidator: null,
    openedAt: new Date(nowSec * 1000).toISOString(),
  }
  loans.set(id, loan)
  return { loan, delegationTx }
}

export function drawCreditLoan({ loanId, borrower, amount, targetOp = 'corridor_swap', externalWithdraw = false }) {
  const loan = loans.get(loanId)
  if (!loan) throw new Error(`Loan not found: ${loanId}`)
  if (loan.status !== 'active') throw new Error(`Loan ${loanId} is not active (${loan.status})`)
  if (loan.borrower.toLowerCase() !== String(borrower || '').toLowerCase()) {
    throw new Error('Only borrower can draw on this credit line')
  }
  if (loan.creditMode === 1 && externalWithdraw) {
    throw new Error('Model B zero-key credit account forbids arbitrary external withdrawals')
  }
  const amt = Number(amount)
  if (!(amt > 0)) throw new Error('Draw amount must be positive')
  if (loan.drawn + amt > loan.principal + 1e-9) {
    throw new Error(`Over-draw refused: drawn (${loan.drawn}) + ${amt} exceeds principal cap (${loan.principal})`)
  }
  loan.drawn = Number((loan.drawn + amt).toFixed(6))
  return { loan, targetOp, remainingCredit: Number((loan.principal - loan.drawn).toFixed(6)) }
}

export function repayCreditLoan({ loanId, amount, settlementProof, fulfillmentHex }) {
  const loan = loans.get(loanId)
  if (!loan) throw new Error(`Loan not found: ${loanId}`)
  if (loan.status !== 'active') throw new Error(`Loan ${loanId} is not active (${loan.status})`)
  const amt = Number(amount)
  if (!(amt > 0)) throw new Error('Repay amount must be positive')
  const nextRepaid = Number((loan.repaid + amt).toFixed(6))
  if (nextRepaid + 1e-9 < loan.totalDue) {
    throw new Error(`Insufficient repayment: need at least ${loan.totalDue} ${loan.asset} (principal + interest)`)
  }
  loan.repaid = nextRepaid
  loan.status = 'repaid'
  loan.settlementProof = settlementProof || fulfillmentHex || `repay:${loanId}:${Date.now()}`

  let atomicBatchTx = null
  if (loan.rail === 'XRPL' && loan.xrplMode !== 'legacy_xrp_escrow_only') {
    atomicBatchTx = buildAtomicBatchTx({
      account: loan.borrower,
      mode: 'AllOrNothing',
      rawTransactions: [
        {
          TransactionType: 'Payment',
          Account: loan.borrower,
          Destination: loan.lender,
          Amount:
            loan.asset === 'XRP'
              ? String(Math.round(nextRepaid * 1_000_000))
              : { currency: loan.asset, issuer: loan.lender, value: String(nextRepaid) },
        },
        {
          TransactionType: 'EscrowFinish',
          Account: loan.borrower,
          Owner: loan.lender,
          OfferSequence: 1,
          Condition: loan.conditionHex,
          ...(fulfillmentHex ? { Fulfillment: fulfillmentHex } : {}),
        },
      ],
    })
  }
  return { loan, atomicBatchTx }
}

export function liquidateCreditLoan({
  loanId,
  liquidator,
  nowSec = Math.floor(Date.now() / 1000),
  currentLtvBps,
  proof,
}) {
  const loan = loans.get(loanId)
  if (!loan) throw new Error(`Loan not found: ${loanId}`)
  if (loan.status !== 'active') throw new Error(`Loan ${loanId} is not active (${loan.status})`)
  if (!liquidator) throw new Error('liquidator address is required')

  const expired = nowSec >= loan.cancelAfter
  const unhealthy = currentLtvBps != null && Number(currentLtvBps) < 12000
  if (!expired && !unhealthy) {
    throw new Error(`Loan ${loanId} is healthy and unexpired (cancelAfter=${loan.cancelAfter})`)
  }
  loan.status = 'liquidated'
  loan.liquidator = liquidator
  loan.settlementProof = proof || `liq:${loanId}:${expired ? 'expired' : 'ltv_breach'}`
  return { loan, reason: expired ? 'expired' : 'ltv_breach', bountyBps: 1000 }
}

export function getCreditStatus({ offerId, loanId } = {}) {
  return {
    offer: offerId ? offers.get(offerId) || null : null,
    loan: loanId ? loans.get(loanId) || null : null,
    totals: {
      offers: offers.size,
      loans: loans.size,
      activeLoans: [...loans.values()].filter((l) => l.status === 'active').length,
    },
  }
}
