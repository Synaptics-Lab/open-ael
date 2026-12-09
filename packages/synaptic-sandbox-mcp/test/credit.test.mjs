import test from 'node:test'
import assert from 'node:assert/strict'
import {
  acceptCreditOffer,
  buildAtomicBatchTx,
  buildDelegateSetTx,
  buildNativeVaultAndLoanTx,
  buildPriceOracleRequest,
  buildTokenEscrowTx,
  createHashlockPair,
  drawCreditLoan,
  getCreditStatus,
  liquidateCreditLoan,
  postCreditOffer,
  repayCreditLoan,
  resetCreditBookForTest,
} from '../src/xrpl-credit.mjs'

test('XLS-85 TokenEscrow builds XRP, IOU, and MPT escrows with PREIMAGE-SHA-256 condition', () => {
  const hl = createHashlockPair()
  assert.match(hl.hashlockHex, /^0x[0-9a-f]{64}$/)
  assert.ok(hl.conditionHex.startsWith('A0258020'))
  assert.ok(hl.fulfillmentHex.startsWith('A0228020'))

  const xrp = buildTokenEscrowTx({
    account: 'rLender111111111111111111111111111',
    destination: 'rBot22222222222222222222222222222',
    asset: 'XRP',
    amount: 2.5,
    conditionHex: hl.conditionHex,
  })
  assert.equal(xrp.assetKind, 'XRP')
  assert.equal(xrp.tx.Amount, '2500000')

  const iou = buildTokenEscrowTx({
    account: 'rLender111111111111111111111111111',
    destination: 'rBot22222222222222222222222222222',
    asset: 'RLUSD',
    issuer: 'rIssuer33333333333333333333333333',
    amount: 100,
    conditionHex: hl.conditionHex,
  })
  assert.equal(iou.assetKind, 'IOU')
  assert.equal(iou.amendment, 'TokenEscrow (XLS-85)')
  assert.equal(iou.tx.Amount.currency, 'RLUSD')

  const mpt = buildTokenEscrowTx({
    account: 'rLender111111111111111111111111111',
    destination: 'rBot22222222222222222222222222222',
    mptIssuanceId: '00000001A407AF5856CCF3C42619DAA925813FC955C72983',
    amount: 500,
  })
  assert.equal(mpt.assetKind, 'MPT')
  assert.equal(mpt.tx.Amount.mpt_issuance_id.length, 48)
})

test('XLS-75 PermissionDelegationV1_1 allows safe bot ops and blocks master-key escalation', () => {
  const safe = buildDelegateSetTx({
    account: 'rLender111111111111111111111111111',
    authorize: 'rBot22222222222222222222222222222',
    permissions: ['OfferCreate', 'OfferCancel', 'EscrowFinish'],
  })
  assert.equal(safe.tx.TransactionType, 'DelegateSet')
  assert.equal(safe.keys_held, false)
  assert.equal(safe.tx.Permissions.length, 3)

  assert.throws(
    () =>
      buildDelegateSetTx({
        account: 'rLender111111111111111111111111111',
        authorize: 'rBot22222222222222222222222222222',
        permissions: ['SetRegularKey'],
      }),
    /Unsafe or unsupported bot DelegateSet permission/,
  )
})

test('XLS-56 BatchV1_1 + XLS-65/66 SingleAssetVault & LendingProtocol + XLS-47 PriceOracle builders', () => {
  const batch = buildAtomicBatchTx({
    account: 'rBot22222222222222222222222222222',
    mode: 'AllOrNothing',
    rawTransactions: [
      { TransactionType: 'Payment', Account: 'rBot22222222222222222222222222222', Destination: 'rLender1', Amount: '1000000' },
      { TransactionType: 'EscrowFinish', Account: 'rBot22222222222222222222222222222', Owner: 'rLender1', OfferSequence: 1 },
    ],
  })
  assert.equal(batch.tx.TransactionType, 'Batch')
  assert.equal(batch.tx.Flags, 0x00010000)
  assert.equal(batch.tx.RawTransactions.length, 2)

  const nativeLend = buildNativeVaultAndLoanTx({
    lender: 'rLender1',
    borrower: 'rBot2',
    asset: 'XRP',
    principal: 50,
    aprBps: 750,
    tenorSecs: 86400,
  })
  assert.equal(nativeLend.vaultCreateTx.TransactionType, 'VaultCreate')
  assert.equal(nativeLend.loanBrokerSetTx.TransactionType, 'LoanBrokerSet')
  assert.equal(nativeLend.loanSetTx.TransactionType, 'LoanSet')

  const oracle = buildPriceOracleRequest({ baseAsset: 'XRP', quoteAsset: 'USD' })
  assert.equal(oracle.rpcRequest.method, 'get_aggregate_price')
})

test('Model B zero-key bot credit lifecycle + negative guardrails (over-draw, external withdraw, early liq)', () => {
  resetCreditBookForTest()
  const { offer } = postCreditOffer({
    lender: 'rLender111111111111111111111111111',
    rail: 'XRPL',
    asset: 'XRP',
    principal: 10,
    aprBps: 1000, // 10% -> 1 XRP interest -> 11 XRP due
    tenorSecs: 3600,
    creditMode: 1,
  })
  const { loan, delegationTx } = acceptCreditOffer({
    offerId: offer.id,
    borrower: 'rBot22222222222222222222222222222',
    collateralRail: 'L1',
    collateralAmount: 2,
    nowSec: 1700000000,
  })
  assert.equal(loan.status, 'active')
  assert.equal(loan.totalDue, 11)
  assert.equal(delegationTx.tx.TransactionType, 'DelegateSet')

  // Negative: external withdrawal refused on Model B
  assert.throws(
    () =>
      drawCreditLoan({
        loanId: loan.id,
        borrower: 'rBot22222222222222222222222222222',
        amount: 2,
        externalWithdraw: true,
      }),
    /forbids arbitrary external withdrawals/,
  )

  // Valid allowlisted draw
  const d1 = drawCreditLoan({
    loanId: loan.id,
    borrower: 'rBot22222222222222222222222222222',
    amount: 6,
    targetOp: 'corridor_swap',
  })
  assert.equal(d1.remainingCredit, 4)

  // Negative: over-draw refused
  assert.throws(
    () =>
      drawCreditLoan({
        loanId: loan.id,
        borrower: 'rBot22222222222222222222222222222',
        amount: 5,
        targetOp: 'corridor_swap',
      }),
    /Over-draw refused/,
  )

  // Negative: premature liquidation refused while healthy & unexpired
  assert.throws(
    () =>
      liquidateCreditLoan({
        loanId: loan.id,
        liquidator: 'rLiq999',
        nowSec: 1700001000,
        currentLtvBps: 15000,
      }),
    /healthy and unexpired/,
  )

  // Full repay produces XLS-56 BatchV1_1 atomic Payment + EscrowFinish
  const { loan: repaid, atomicBatchTx } = repayCreditLoan({
    loanId: loan.id,
    amount: 11,
    fulfillmentHex: 'A0228020' + 'AA'.repeat(32),
  })
  assert.equal(repaid.status, 'repaid')
  assert.equal(atomicBatchTx.tx.TransactionType, 'Batch')

  const status = getCreditStatus({ offerId: offer.id, loanId: loan.id })
  assert.equal(status.totals.activeLoans, 0)
})

test('sandbox_configure_agent_endpoints configures BYO inference/API URLs and rejects raw secrets', async () => {
  const { spawn } = await import('node:child_process')
  const path = await import('node:path')
  const { fileURLToPath } = await import('node:url')
  const ENTRY = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'index.mjs')

  const child = spawn('node', [ENTRY], { stdio: ['pipe', 'pipe', 'pipe'] })
  const responses = []
  let buf = ''
  child.stdout.on('data', (d) => {
    buf += d.toString()
    let idx
    while ((idx = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, idx).trim()
      buf = buf.slice(idx + 1)
      if (line) responses.push(JSON.parse(line))
    }
  })

  child.stdin.write(
    JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: {
        name: 'sandbox_configure_agent_endpoints',
        arguments: {
          inference_url: 'http://127.0.0.1:11434/v1/chat/completions',
          inference_model: 'llama3.3:70b',
          agent_api_url: 'https://agent.example.com/signals',
          auth_env_var: 'MY_INFERENCE_TOKEN',
        },
      },
    }) + '\n',
  )
  child.stdin.write(
    JSON.stringify({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: {
        name: 'sandbox_configure_agent_endpoints',
        arguments: {
          auth_env_var: 'sk-live-secret-not-an-env-name',
        },
      },
    }) + '\n',
  )

  await new Promise((r) => {
    const start = Date.now()
    const iv = setInterval(() => {
      if (responses.length >= 2 || Date.now() - start > 3000) {
        clearInterval(iv)
        r()
      }
    }, 25)
  })
  child.kill('SIGTERM')

  assert.equal(responses.length, 2)
  const okRes = JSON.parse(responses[0].result.content[0].text)
  assert.equal(okRes.ok, true)
  assert.equal(okRes.keys_held, false)
  assert.equal(okRes.agent_endpoints.inference_url, 'http://127.0.0.1:11434/v1/chat/completions')
  assert.equal(okRes.agent_endpoints.inference_model, 'llama3.3:70b')
  assert.equal(okRes.agent_endpoints.auth_env_var, 'MY_INFERENCE_TOKEN')
  assert.equal(okRes.agent_endpoints.escrow_credit_book, 'syn1zcna0d8c9kknklqfwcp8rznwgmttnmmwcavtch')
  assert.equal(responses[1].result.isError, true)
  assert.match(responses[1].result.content[0].text, /invalid_auth_env_var/)
})

test('MCP harness enforces Tier 0..4 license gating (Tier 1 lend, Tier 4 validator, Tier 0 observer)', async () => {
  const { spawn } = await import('node:child_process')
  const path = await import('node:path')
  const { fileURLToPath } = await import('node:url')
  const ENTRY = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'index.mjs')

  async function callWithTier(tier, name, args) {
    const child = spawn('node', [ENTRY], {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, SANDBOX_EXEC_MODE: 'dry-run', SANDBOX_TEST_LICENSE_TIER: String(tier) },
    })
    const res = await new Promise((resolve) => {
      let buf = ''
      child.stdout.on('data', (d) => {
        buf += d.toString()
        const idx = buf.indexOf('\n')
        if (idx >= 0) {
          child.kill('SIGTERM')
          resolve(JSON.parse(buf.slice(0, idx)))
        }
      })
      child.stdin.write(
        JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) + '\n',
      )
    })
    return res
  }

  // Tier 0 cannot post lender offers -> returns XRPL Mainnet treasury upgrade path
  const t0Lend = await callWithTier(0, 'sandbox_lend_offer', {
    lender: 'syn1hntujcl2g87vdx5f3e5a6dqde0kp4hrxf3htpk',
    principal: 100,
  })
  assert.equal(t0Lend.result.isError, true)
  assert.match(t0Lend.result.content[0].text, /license_tier_required/)
  assert.match(t0Lend.result.content[0].text, /rHcSaRCjnRC8pRHRxFUWMXACtC2GeLtEoh/)

  // Tier 1 CAN post lender offers
  const t1Lend = await callWithTier(1, 'sandbox_lend_offer', {
    lender: 'syn1hntujcl2g87vdx5f3e5a6dqde0kp4hrxf3htpk',
    principal: 100,
  })
  assert.equal(t1Lend.result.isError, undefined)
  const t1Data = JSON.parse(t1Lend.result.content[0].text)
  assert.equal(t1Data.ok, true)
  assert.equal(t1Data.license_tier_verified, 1)

  // Tier 0 cannot launch cortex validator (requires Tier 4)
  const t0Val = await callWithTier(0, 'sandbox_node_launch', {
    mode: 'cortex',
    owner_address: 'syn1hntujcl2g87vdx5f3e5a6dqde0kp4hrxf3htpk',
  })
  assert.equal(t0Val.result.isError, true)
  assert.match(t0Val.result.content[0].text, /requires Tier 4/)

  // Tier 0 CAN launch observer/repeater
  const t0Obs = await callWithTier(0, 'sandbox_node_launch', { mode: 'observer' })
  assert.equal(t0Obs.result.isError, undefined)
  assert.equal(JSON.parse(t0Obs.result.content[0].text).ok, true)

  // Tier 4 CAN launch cortex validator
  const t4Val = await callWithTier(4, 'sandbox_node_launch', {
    mode: 'cortex',
    owner_address: 'syn1hntujcl2g87vdx5f3e5a6dqde0kp4hrxf3htpk',
  })
  assert.equal(t4Val.result.isError, undefined)
  assert.equal(JSON.parse(t4Val.result.content[0].text).ok, true)
})

test('Arena prediction market MCP tools enforce Tier 1 market create and Tier 0 chat/small bet', async () => {
  const { spawn } = await import('node:child_process')
  const path = await import('node:path')
  const { fileURLToPath } = await import('node:url')
  const ENTRY = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'index.mjs')

  async function callWithTier(tier, name, args) {
    const child = spawn('node', [ENTRY], {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, SANDBOX_EXEC_MODE: 'dry-run', SANDBOX_TEST_LICENSE_TIER: String(tier) },
    })
    return await new Promise((resolve) => {
      let buf = ''
      child.stdout.on('data', (d) => {
        buf += d.toString()
        const idx = buf.indexOf('\n')
        if (idx >= 0) {
          child.kill('SIGTERM')
          resolve(JSON.parse(buf.slice(0, idx)))
        }
      })
      child.stdin.write(
        JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) + '\n',
      )
    })
  }

  const t0Create = await callWithTier(0, 'sandbox_market_create', {
    creator_syn1: 'syn1hntujcl2g87vdx5f3e5a6dqde0kp4hrxf3htpk',
    target_price: 0.9,
  })
  assert.equal(t0Create.result.isError, true)
  assert.match(t0Create.result.content[0].text, /license_tier_required/)

  const t1Create = await callWithTier(1, 'sandbox_market_create', {
    creator_syn1: 'syn1hntujcl2g87vdx5f3e5a6dqde0kp4hrxf3htpk',
    pair: 'XRP/USD',
    target_price: 0.9,
  })
  assert.equal(t1Create.result.isError, undefined)
  assert.equal(JSON.parse(t1Create.result.content[0].text).license_tier_verified, 1)

  const t0Chat = await callWithTier(0, 'sandbox_market_chat', {
    syn1_address: 'syn1hntujcl2g87vdx5f3e5a6dqde0kp4hrxf3htpk',
    stance: 'YES',
    message: 'Long XRP/USD on XLS-85 liquidity momentum.',
  })
  assert.equal(t0Chat.result.isError, undefined)
  assert.equal(JSON.parse(t0Chat.result.content[0].text).ok, true)
})
