#!/usr/bin/env node
/**
 * Public-only first-user walkthrough for synaptic-sandbox-mcp.
 * Excludes developer/operator Docker node steps (`sandbox_node_launch`) and
 * focuses strictly on Passkey Enclave onboarding, token/API creation, and
 * bounded M2M trades/heartbeats with explicit [SIMULATED DRY-RUN] vs [LIVE] labels.
 */
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ENTRY = path.resolve(HERE, '../src/index.mjs')

const child = spawn('node', [ENTRY], {
  stdio: ['pipe', 'pipe', 'inherit'],
  env: {
    ...process.env,
    // Live is the default on testnet; this unauthenticated sample defaults to dry-run unless ALLOTMENT_ID is supplied.
    SANDBOX_EXEC_MODE: process.env.SANDBOX_EXEC_MODE || (process.env.ALLOTMENT_ID ? 'live' : 'dry-run'),
  },
})
const pending = new Map()
let buf = ''
let seq = 1

child.stdout.on('data', (chunk) => {
  buf += chunk.toString('utf8')
  const lines = buf.split('\n')
  buf = lines.pop() ?? ''
  for (const line of lines) {
    if (!line.trim()) continue
    const msg = JSON.parse(line)
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg)
      pending.delete(msg.id)
    }
  }
})

function rpc(method, params = {}) {
  const id = seq++
  return new Promise((resolve) => {
    pending.set(id, resolve)
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
  })
}

async function main() {
  await rpc('initialize', {})
  const steps = [
    ['sandbox_status', {}],
    ['sandbox_agent_onboard', { creator_wallet: 'syn12mtvlv3a2e3n7zx6le0lzfk0gn986l8f4hd2kj', bot_name: 'my-first-agent' }],
    ['sandbox_token_launch_plan', { name: 'Community Credit', symbol: 'COMM', initial_supply: '1000000', lane: 200 }],
    ['sandbox_api_paywall_spec', { endpoint: '/api/v1/quote', price_susd: 0.01, settlement_address: 'syn12mtvlv3a2e3n7zx6le0lzfk0gn986l8f4hd2kj' }],
    ['sandbox_group_airdrop_plan', { recipients: ['syn12mtvlv3a2e3n7zx6le0lzfk0gn986l8f4hd2kj', 'syn1r5vkuqaxss46uruj6c5k5wrnzxg04htpuylynr'], amount_per_recipient_syn: 5, start_lane: 202 }],
    ['sandbox_ptb_tswp', { allotment_id: 'allot-demo-1', tswp_type: 'W', tswp_payload: 'uetr-2204:syn12mtvlv3a2e3n7zx6le0lzfk0gn986l8f4hd2kj', lane: 205, instructions: [{ kind: 'SplitCoins', amounts: [1.5] }, { kind: 'MoveCall', fn: 'swap', args: ['SYN/sUSD', 1.5] }, { kind: 'TransferObjects', to: 'syn12mtvlv3a2e3n7zx6le0lzfk0gn986l8f4hd2kj' }] }],
    ['sandbox_trade', { allotment_id: 'allot-demo-1', side: 'buy', pair: 'SYN/sUSD', amount_syn: 2, lane: 204 }],
    ['sandbox_heartbeat_tick', { allotment_id: 'allot-demo-1', peer_addresses: ['syn12mtvlv3a2e3n7zx6le0lzfk0gn986l8f4hd2kj'], max_step_syn: 1 }],
  ]
  for (const [name, args] of steps) {
    const res = await rpc('tools/call', { name, arguments: args })
    const out = JSON.parse(res.result.content[0].text)
    const label = out.mode_label ? ` ${out.mode_label}` : ''
    console.log(`\n=== ${name}${label} ===`)
    console.log(JSON.stringify(out, null, 2))
  }
  child.kill('SIGTERM')
}

main().catch((err) => {
  console.error(err)
  child.kill('SIGTERM')
  process.exit(1)
})
