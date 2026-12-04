#!/usr/bin/env node
/**
 * 5-minute end-to-end developer walkthrough for synaptic-sandbox-mcp.
 * Runs the full lifecycle over stdio MCP:
 *   status -> token launch -> HTTP 402 paywall -> 256-lane group airdrop ->
 *   enclave-governed trade & heartbeat tick -> SquashFS/Docker node plan.
 */
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ENTRY = path.resolve(HERE, '../src/index.mjs')

const child = spawn('node', [ENTRY], { stdio: ['pipe', 'pipe', 'inherit'] })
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
    ['sandbox_token_launch_plan', { name: 'Community Credit', symbol: 'COMM', initial_supply: '1000000', lane: 200 }],
    ['sandbox_api_paywall_spec', { endpoint: '/api/v1/quote', price_susd: 0.01, settlement_address: 'syn12mtvlv3a2e3n7zx6le0lzfk0gn986l8f4hd2kj' }],
    ['sandbox_group_airdrop_plan', { recipients: ['syn12mtvlv3a2e3n7zx6le0lzfk0gn986l8f4hd2kj', 'syn1r5vkuqaxss46uruj6c5k5wrnzxg04htpuylynr'], amount_per_recipient_syn: 5, start_lane: 202 }],
    ['sandbox_trade', { allotment_id: 'allot-demo-1', side: 'buy', pair: 'SYN/sUSD', amount_syn: 2, lane: 204 }],
    ['sandbox_heartbeat_tick', { allotment_id: 'allot-demo-1', peer_addresses: ['syn12mtvlv3a2e3n7zx6le0lzfk0gn986l8f4hd2kj'], max_step_syn: 1 }],
    ['sandbox_node_launch', { name: 'syn-demo-node', rpc_port: 38647, mode: 'cortex' }],
  ]
  for (const [name, args] of steps) {
    const res = await rpc('tools/call', { name, arguments: args })
    const out = JSON.parse(res.result.content[0].text)
    console.log(`\n=== ${name} ===`)
    console.log(JSON.stringify(out, null, 2))
  }
  child.kill('SIGTERM')
}

main().catch((err) => {
  console.error(err)
  child.kill('SIGTERM')
  process.exit(1)
})
