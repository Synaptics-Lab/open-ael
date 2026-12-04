#!/usr/bin/env node
/**
 * Autonomous Agent-Wallet Loop (Emergence-style Choice Harness)
 *
 * Demonstrates how an autonomous AI agent operates as a wallet-linked entity
 * via `synaptic-sandbox-mcp` without ever holding private keys:
 *   1. Perceive: read live L1 status + short-term action memory
 *   2. Choose:   ask an LLM (Ollama / OpenAI-compatible) to pick any of the
 *                16 MCP tools, or use the built-in goal-driven fallback
 *   3. Act:      execute via stdio MCP under creator-signed enclave caps
 *   4. Remember: append the receipt to agent memory for the next tick
 *
 * Usage:
 *   node packages/synaptic-sandbox-mcp/examples/autonomous_agent_loop.mjs
 *
 * Optional env:
 *   ALLOTMENT_ID=allot_...
 *   CREATOR_WALLET=syn1...
 *   AGENT_TICKS=3
 *   OLLAMA_URL=http://127.0.0.1:11434/api/chat
 *   OLLAMA_MODEL=llama3.2
 */
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ENTRY = path.resolve(HERE, '../src/index.mjs')

const CREATOR_WALLET = process.env.CREATOR_WALLET || 'syn12mtvlv3a2e3n7zx6le0lzfk0gn986l8f4hd2kj'
const ENCLAVE_URL = (process.env.SANDBOX_ENCLAVE_URL || 'https://wallet.synapticchain.xyz/api/playground').replace(/\/$/, '')
let ALLOTMENT_ID = process.env.ALLOTMENT_ID || ''
const TICKS = Math.max(1, Number(process.env.AGENT_TICKS ?? 3))
const OLLAMA_URL = process.env.OLLAMA_URL || ''
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'llama3.2'

async function resolveAllotmentId() {
  if (ALLOTMENT_ID) return ALLOTMENT_ID
  try {
    const res = await fetch(`${ENCLAVE_URL}/allotments?owner=${encodeURIComponent(CREATOR_WALLET)}`, {
      signal: AbortSignal.timeout(6000),
    })
    if (res.ok) {
      const data = await res.json()
      const active = (data.allotments || []).find((a) => !a.revoked)
      if (active?.id) return active.id
    }
  } catch {
    /* fallback to demo allotment */
  }
  return 'allot-demo-1'
}

function startMcp() {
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

  const rpc = (method, params = {}) => {
    const id = seq++
    return new Promise((resolve) => {
      pending.set(id, resolve)
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
    })
  }

  return { child, rpc }
}

async function chooseActionWithLlm({ tick, tools, status, memory }) {
  const toolSummary = tools.map((t) => `- ${t.name}: ${t.description}`).join('\n')
  const prompt = [
    `You are an autonomous SynapticChain agent-wallet (allotment: ${ALLOTMENT_ID}, creator: ${CREATOR_WALLET}).`,
    `Tick ${tick}. Live status: ${JSON.stringify(status)}.`,
    `Recent memory: ${JSON.stringify(memory.slice(-3))}.`,
    `Available MCP tools:\n${toolSummary}`,
    `Choose ONE tool and return ONLY strict JSON: {"tool":"<name>","arguments":{...},"reason":"<short why>"}`,
  ].join('\n\n')

  const res = await fetch(OLLAMA_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model: OLLAMA_MODEL,
      stream: false,
      messages: [{ role: 'user', content: prompt }],
    }),
    signal: AbortSignal.timeout(15_000),
  })
  const data = await res.json()
  const text = data?.message?.content || ''
  const match = text.match(/\{[\s\S]*\}/)
  if (!match) throw new Error('LLM did not return JSON choice')
  return JSON.parse(match[0])
}

function chooseActionFallback({ tick }) {
  const choices = [
    {
      tool: 'sandbox_agent_onboard',
      arguments: { creator_wallet: CREATOR_WALLET, bot_name: 'emergence-trader-1' },
      reason: 'Verify wallet-gated onboarding binding to creator_wallet on lanes [200..255]',
    },
    {
      tool: 'sandbox_corridor_swap',
      arguments: { allotment_id: ALLOTMENT_ID, corridor: 'xrp-to-susd', amount: 1.5 },
      reason: 'Execute multi-rail corridor swap under enclave spend cap',
    },
    {
      tool: 'sandbox_api_paywall_spec',
      arguments: { endpoint: '/api/v1/alpha-signal', price_susd: 0.05, settlement_address: CREATOR_WALLET },
      reason: 'Publish HTTP 402 paywalled endpoint to earn revenue for creator_wallet',
    },
  ]
  return choices[(tick - 1) % choices.length]
}

async function main() {
  ALLOTMENT_ID = await resolveAllotmentId()
  const { child, rpc } = startMcp()
  const memory = []

  try {
    await rpc('initialize', {})
    const toolsRes = await rpc('tools/list', {})
    const tools = toolsRes.result?.tools || []
    console.log(`Loaded ${tools.length} MCP tools for autonomous agent-wallet (${ALLOTMENT_ID})`)

    for (let tick = 1; tick <= TICKS; tick++) {
      const statusRes = await rpc('tools/call', { name: 'sandbox_status', arguments: {} })
      const status = JSON.parse(statusRes.result.content[0].text)

      let choice
      if (OLLAMA_URL) {
        try {
          choice = await chooseActionWithLlm({ tick, tools, status, memory })
        } catch (err) {
          console.log(`[tick ${tick}] LLM fallback (${err.message})`)
          choice = chooseActionFallback({ tick })
        }
      } else {
        choice = chooseActionFallback({ tick })
      }

      const actRes = await rpc('tools/call', {
        name: choice.tool,
        arguments: choice.arguments || {},
      })
      const rawText = actRes.result?.content?.[0]?.text || '{}'
      const outcome = JSON.parse(rawText)

      const entry = {
        tick,
        chosen_tool: choice.tool,
        reason: choice.reason,
        ok: outcome.ok ?? !actRes.result?.isError,
        outcome,
      }
      memory.push(entry)
      console.log(`\n=== Tick ${tick}: ${choice.tool} ===`)
      console.log(`Reason: ${choice.reason}`)
      console.log(JSON.stringify(outcome, null, 2))
    }
  } finally {
    child.kill('SIGTERM')
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
