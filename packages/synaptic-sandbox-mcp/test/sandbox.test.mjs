import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import {
  assertEnclaveAllotment,
  assertNoKeyMaterial,
  assertPtbTswpPayload,
  assertRelayBatch,
  assertSandboxLane,
  assertSpendAllowed,
  assertValidSynAddress,
  assertVrfCurrency,
  getPolicyState,
  recordSpend,
  setSpendingCaps,
} from '../src/policy.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ENTRY = path.resolve(HERE, '../src/index.mjs')

test('policy enforces sandbox lane partition [200..255]', () => {
  assert.equal(assertSandboxLane(200), 200)
  assert.equal(assertSandboxLane(255), 255)
  assert.throws(() => assertSandboxLane(7), /policy_denied/)
  assert.throws(() => assertSandboxLane(256), /policy_denied/)
})

test('policy enforces maxTxSyn cap and bech32m address format', () => {
  assertSpendAllowed(50)
  assert.throws(() => assertSpendAllowed(500), /exceeds maxTxSyn/)
  assertValidSynAddress('syn12mtvlv3a2e3n7zx6le0lzfk0gn986l8f4hd2kj')
  assert.throws(() => assertValidSynAddress('0x1234'), /invalid/)
})

test('MCP stdio initialize, tools/list, and group airdrop plan', async () => {
  const child = spawn('node', [ENTRY], { stdio: ['pipe', 'pipe', 'pipe'] })
  const responses = []
  let buf = ''

  child.stdout.on('data', (chunk) => {
    buf += chunk.toString('utf8')
    const lines = buf.split('\n')
    buf = lines.pop() ?? ''
    for (const line of lines) {
      if (line.trim()) responses.push(JSON.parse(line))
    }
  })

  const send = (obj) => child.stdin.write(JSON.stringify(obj) + '\n')
  send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })
  send({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} })
  send({
    jsonrpc: '2.0',
    id: 3,
    method: 'tools/call',
    params: {
      name: 'sandbox_group_airdrop_plan',
      arguments: {
        recipients: [
          'syn12mtvlv3a2e3n7zx6le0lzfk0gn986l8f4hd2kj',
          'syn1r5vkuqaxss46uruj6c5k5wrnzxg04htpuylynr',
        ],
        amount_per_recipient_syn: 10,
        start_lane: 200,
      },
    },
  })

  await new Promise((r) => {
    const start = Date.now()
    const iv = setInterval(() => {
      if (responses.length >= 3 || Date.now() - start > 3000) {
        clearInterval(iv)
        r()
      }
    }, 25)
  })
  child.kill('SIGTERM')

  assert.equal(responses.length, 3)
  assert.equal(responses[0].result.serverInfo.name, 'synaptic-sandbox-mcp')
  assert.equal(responses[1].result.tools.length, 32)
  const toolNames = new Set(responses[1].result.tools.map((t) => t.name))
  for (const name of [
    'sandbox_xrpl_amendments',
    'sandbox_lend_offer',
    'sandbox_borrow_escrow',
    'sandbox_loan_status',
    'sandbox_repay_loan',
    'sandbox_liquidate_loan',
    'sandbox_configure_agent_endpoints',
    'sandbox_market_list',
    'sandbox_market_create',
    'sandbox_market_bet',
    'sandbox_market_chat',
  ]) {
    assert.ok(toolNames.has(name), `missing credit/endpoint/arena tool ${name}`)
  }
  const plan = JSON.parse(responses[2].result.content[0].text)
  assert.equal(plan.ok, true)
  assert.equal(plan.total_syn, 20)
  assert.deepEqual(
    plan.assignments.map((a) => a.lane),
    [200, 201],
  )
})

test('policy blocks raw key material and requires enclave allotment', () => {
  assert.throws(() => assertNoKeyMaterial({ private_key: '0xdeadbeef' }), /key_material_forbidden/)
  assert.throws(() => assertNoKeyMaterial({ nested: { seed: 'abc' } }), /key_material_forbidden/)
  assert.throws(() => assertEnclaveAllotment(''), /allotment_id required/)
  assert.equal(assertEnclaveAllotment('allot-demo-1'), 'allot-demo-1')
})

test('sandbox_agent_onboard auto-initializes local Enclave or uses creator_wallet and targets wallet.synapticchain.xyz gate', async () => {
  const child = spawn('node', [ENTRY], {
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, SANDBOX_EXEC_MODE: 'dry-run', SYNAPTIC_ENCLAVE_PATH: '/tmp/test-mcp-enclave.json' },
  })
  const responses = []
  let buf = ''

  child.stdout.on('data', (chunk) => {
    buf += chunk.toString('utf8')
    const lines = buf.split('\n')
    buf = lines.pop() ?? ''
    for (const line of lines) {
      if (line.trim()) responses.push(JSON.parse(line))
    }
  })

  const send = (obj) => child.stdin.write(JSON.stringify(obj) + '\n')
  send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })
  send({
    jsonrpc: '2.0',
    id: 2,
    method: 'tools/call',
    params: {
      name: 'sandbox_agent_onboard',
      arguments: { bot_name: 'local-enclave-auto' },
    },
  })
  send({
    jsonrpc: '2.0',
    id: 3,
    method: 'tools/call',
    params: {
      name: 'sandbox_agent_onboard',
      arguments: {
        creator_wallet: 'syn12mtvlv3a2e3n7zx6le0lzfk0gn986l8f4hd2kj',
        bot_name: 'linked-agent',
      },
    },
  })

  await new Promise((r) => {
    const start = Date.now()
    const iv = setInterval(() => {
      if (responses.length >= 3 || Date.now() - start > 3000) {
        clearInterval(iv)
        r()
      }
    }, 25)
  })
  child.kill('SIGTERM')

  assert.equal(responses.length, 3)
  const localPlan = JSON.parse(responses[1].result.content[0].text)
  assert.equal(localPlan.ok, true)
  assert.equal(localPlan.keys_held, false)
  assert.match(localPlan.creator_wallet, /^syn1[a-z0-9]{38}$/)
  const okPlan = JSON.parse(responses[2].result.content[0].text)
  assert.equal(okPlan.ok, true)
  assert.equal(okPlan.keys_held, false)
  assert.equal(okPlan.creator_wallet, 'syn12mtvlv3a2e3n7zx6le0lzfk0gn986l8f4hd2kj')
  assert.equal(okPlan.onboard_url, 'https://wallet.synapticchain.xyz/api/playground/spawn-agent')
  assert.deepEqual(okPlan.lane_partition, [200, 255])
})

test('sandbox_ptb_tswp and multi-currency VRF enforce strict allowlists', () => {
  const valid = assertPtbTswpPayload({
    tswpType: 'W',
    tswpPayload: '1789811559:syn12mtvlv3a2e3n7zx6le0lzfk0gn986l8f4hd2kj',
    instructions: [{ kind: 'SplitCoins' }, { kind: 'MoveCall', fn: 'swap' }],
  })
  assert.equal(valid.wire, 'X402W:1789811559:syn12mtvlv3a2e3n7zx6le0lzfk0gn986l8f4hd2kj')
  assert.throws(
    () =>
      assertPtbTswpPayload({
        tswpType: 'W',
        tswpPayload: 'ok',
        instructions: [{ kind: 'ShellExec' }],
      }),
    /unapproved PTB instruction/,
  )
  assert.equal(assertVrfCurrency('ousd'), 'OUSD')
  assert.throws(() => assertVrfCurrency('DOGE'), /unapproved VRF currency/)
})

test('sandbox_relay_batch enforces [200..255] lanes and zero raw keys', () => {
  const ok = assertRelayBatch([{ signed_tx: '0xdeadbeefcafebabe1234', lane: 205 }])
  assert.equal(ok.length, 1)
  assert.equal(ok[0].lane, 205)
  assert.throws(() => assertRelayBatch([{ signed_tx: '0xdeadbeefcafebabe1234', lane: 5 }]), /outside sandbox partition/)
  assert.throws(
    () => assertRelayBatch([{ signed_tx: '0xdeadbeefcafebabe1234', private_key: 'abc' }]),
    /key_material_forbidden/,
  )
})

test('multi-currency spend deduction and runtime spending caps work for PTB and VRF', () => {
  setSpendingCaps({ maxTxSyn: 60, dailyCapSyn: 200, currency: 'OUSD', maxTx: 25, dailyCap: 50 })
  assertSpendAllowed(40, 'SYN')
  recordSpend(40, 'SYN')
  assertSpendAllowed(10, 'OUSD')
  recordSpend(10, 'OUSD')
  const st = getPolicyState()
  assert.equal(st.maxTxSyn, 60)
  assert.equal(st.spentTodaySyn, 40)
  assert.equal(st.remainingDailySyn, 160)
  assert.equal(st.spentByCurrency.OUSD, 10)
  assert.throws(() => assertSpendAllowed(30, 'OUSD'), /exceeds maxTx/)
})
