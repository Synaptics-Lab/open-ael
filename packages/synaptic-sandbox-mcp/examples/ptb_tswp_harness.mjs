#!/usr/bin/env node
/**
 * ptb_tswp_harness.mjs — Plain-English & Multi-Pattern PTB+X402-TSWP Harness
 *
 * Exercises `sandbox_ptb_tswp` over stdio MCP across 6 transaction patterns:
 *   1. Plain transfer + FDC3 UETR (`W`)
 *   2. Atomic swap + transfer (`B`)
 *   3. Escrow lock / DvP (`E`)
 *   4. x402 API multi-way revenue split (`BN`)
 *   5. Solana OUSD cross-rail memo settlement (`G`)
 *   6. Negative guardrail test (rejects unapproved instruction)
 *
 * Defaults to `dry-run` unless `ALLOTMENT_ID` + `SANDBOX_EXEC_MODE=live` are set.
 * Supports `--intent "<plain english>"` to compile and run a single intent.
 */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ENTRY = path.resolve(HERE, '../src/index.mjs')
const ALLOTMENT_ID = process.env.ALLOTMENT_ID || 'allot-demo-1'
const DEMO_ADDR = 'syn12mtvlv3a2e3n7zx6le0lzfk0gn986l8f4hd2kj'
const TREASURY_ADDR = 'syn1k40tmv2pkyu34tc2tvpus34zwdzl8ru39nl022'

/**
 * Lightweight deterministic compiler from plain-English intent -> PTB+TSWP args.
 */
export function compilePlainEnglishIntent(text, allotmentId = ALLOTMENT_ID) {
  const lower = String(text || '').toLowerCase()
  const amtMatch = lower.match(/(\d+(?:\.\d+)?)\s*(syn|ousd|sol|xrp|ctzs|ckes|cngn|czar)\b/)
  const amount = amtMatch ? Number(amtMatch[1]) : 0.05
  const currency = amtMatch ? amtMatch[2].toUpperCase() : 'SYN'

  if (lower.includes('escrow') || lower.includes('dvp')) {
    return {
      label: 'Plain-English Escrow / DvP',
      args: {
        allotment_id: allotmentId,
        currency,
        lane: 206,
        tswp_type: 'E',
        tswp_payload: `dvp-intent-${Date.now()}:${DEMO_ADDR.slice(0, 12)}`,
        instructions: [
          { kind: 'SplitCoins', amounts: [amount] },
          { kind: 'MoveCall', contract: 'DvPEscrow', fn: 'openDeal', args: [DEMO_ADDR, amount] },
        ],
      },
    }
  }
  if (lower.includes('swap') || lower.includes('trade')) {
    return {
      label: 'Plain-English Atomic Swap',
      args: {
        allotment_id: allotmentId,
        currency,
        lane: 205,
        tswp_type: 'B',
        tswp_payload: `swap-${currency.toLowerCase()}-susd:${DEMO_ADDR.slice(0, 12)}`,
        instructions: [
          { kind: 'SplitCoins', amounts: [amount] },
          { kind: 'MoveCall', contract: 'CorridorMarket', fn: 'swap', args: [`${currency}/sUSD`, amount] },
          { kind: 'TransferObjects', to: DEMO_ADDR },
        ],
      },
    }
  }
  if (lower.includes('split') || lower.includes('x402')) {
    const p1 = Number((amount * 0.8).toFixed(6))
    const p2 = Number((amount * 0.2).toFixed(6))
    return {
      label: 'Plain-English x402 Revenue Split (80/20)',
      args: {
        allotment_id: allotmentId,
        currency,
        lane: 207,
        tswp_type: 'BN',
        tswp_payload: `x402-split-${Date.now()}:api`,
        instructions: [
          { kind: 'SplitCoins', amounts: [p1, p2] },
          { kind: 'TransferObjects', to: DEMO_ADDR },
          { kind: 'TransferObjects', to: TREASURY_ADDR },
        ],
      },
    }
  }
  return {
    label: 'Plain-English Wire Transfer (UETR)',
    args: {
      allotment_id: allotmentId,
      currency,
      lane: 205,
      tswp_type: 'W',
      tswp_payload: `uetr-${Date.now()}:${DEMO_ADDR.slice(0, 12)}`,
      instructions: [
        { kind: 'SplitCoins', amounts: [amount] },
        { kind: 'TransferObjects', to: DEMO_ADDR },
      ],
    },
  }
}

function startMcp() {
  const child = spawn('node', [ENTRY], {
    stdio: ['pipe', 'pipe', 'inherit'],
    env: {
      ...process.env,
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

  return { child, rpc }
}

async function callTool(rpc, name, args) {
  const res = await rpc('tools/call', { name, arguments: args })
  if (res.error) return { ok: false, error: res.error.message || JSON.stringify(res.error) }
  const text = res.result?.content?.[0]?.text || '{}'
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, error: text }
  }
  if (res.result?.isError) return { ok: false, ...parsed }
  return parsed
}

async function callPtb(rpc, args) {
  return callTool(rpc, 'sandbox_ptb_tswp', args)
}

async function main() {
  const intentIdx = process.argv.indexOf('--intent')
  const { child, rpc } = startMcp()
  try {
    await rpc('initialize', {})
    let activeAllotmentId = ALLOTMENT_ID
    if (process.env.SANDBOX_EXEC_MODE === 'live' && !process.env.ALLOTMENT_ID) {
      const onboard = await callTool(rpc, 'sandbox_agent_onboard', {
        bot_name: 'ptb-tswp-harness',
        ...(process.env.SYNAPTIC_PLAYGROUND_SPAWN_TOKEN ? { spawn_token: process.env.SYNAPTIC_PLAYGROUND_SPAWN_TOKEN } : {}),
      })
      assert.equal(onboard.ok, true, `Live onboard failed: ${JSON.stringify(onboard)}`)
      activeAllotmentId = onboard.allotment_id || onboard.allotmentId || onboard.id || activeAllotmentId
      console.log(`ONBOARDED live allotment_id=${activeAllotmentId} creator=${onboard.creator_wallet}`)
    }

    if (intentIdx !== -1 && process.argv[intentIdx + 1]) {
      const compiled = compilePlainEnglishIntent(process.argv[intentIdx + 1], activeAllotmentId)
      const out = await callPtb(rpc, compiled.args)
      assert.equal(out.ok, true, `Intent failed: ${JSON.stringify(out)}`)
      console.log(`PASS [${compiled.label}] wire=${out.tswp_wire} mode=${out.exec_mode}`)
      console.log(JSON.stringify(out, null, 2))
      return
    }

    const scenarios = [
      {
        name: '1. Regular Wire Transfer + UETR (W)',
        expectOk: true,
        args: {
          allotment_id: activeAllotmentId,
          currency: 'SYN',
          lane: 205,
          tswp_type: 'W',
          tswp_payload: `uetr-2204:${DEMO_ADDR}`,
          instructions: [
            { kind: 'SplitCoins', amounts: [0.01] },
            { kind: 'TransferObjects', to: DEMO_ADDR },
          ],
        },
      },
      {
        name: '2. Atomic Swap + Transfer (B)',
        expectOk: true,
        args: {
          allotment_id: activeAllotmentId,
          currency: 'SYN',
          lane: 206,
          tswp_type: 'B',
          tswp_payload: 'swap-syn-susd:pool-v3',
          instructions: [
            { kind: 'SplitCoins', amounts: [0.01] },
            { kind: 'MoveCall', contract: 'CorridorMarket', fn: 'swap', args: ['SYN/sUSD', 0.01] },
            { kind: 'TransferObjects', to: DEMO_ADDR },
          ],
        },
      },
      {
        name: '3. Escrow Lock / DvP Deal (E)',
        expectOk: true,
        args: {
          allotment_id: activeAllotmentId,
          currency: 'SYN',
          lane: 207,
          tswp_type: 'E',
          tswp_payload: 'dvp-deal-42:seller-1',
          instructions: [
            { kind: 'SplitCoins', amounts: [0.01] },
            { kind: 'MoveCall', contract: 'DvPEscrow', fn: 'openDeal', args: [DEMO_ADDR, 0.01] },
          ],
        },
      },
      {
        name: '4. x402 API 80/20 Split Batch (BN)',
        expectOk: true,
        args: {
          allotment_id: activeAllotmentId,
          currency: 'SYN',
          lane: 208,
          tswp_type: 'BN',
          tswp_payload: 'x402-inv-901:api-quote',
          instructions: [
            { kind: 'SplitCoins', amounts: [0.008, 0.002] },
            { kind: 'TransferObjects', to: DEMO_ADDR },
            { kind: 'TransferObjects', to: TREASURY_ADDR },
          ],
        },
      },
      {
        name: '5. Solana OUSD Cross-Rail Memo Settlement (G)',
        expectOk: true,
        args: {
          allotment_id: activeAllotmentId,
          currency: 'OUSD',
          lane: 209,
          tswp_type: 'G',
          tswp_payload: 'sol-ousd:memo-required-01',
          instructions: [
            { kind: 'SplitCoins', amounts: [0.01] },
            { kind: 'TransferObjects', to: DEMO_ADDR },
          ],
        },
      },
      {
        name: '6. Negative Guardrail: Reject Unapproved Instruction',
        expectOk: false,
        args: {
          allotment_id: activeAllotmentId,
          currency: 'SYN',
          lane: 205,
          tswp_type: 'G',
          tswp_payload: 'bad-ix-test',
          instructions: [{ kind: 'ArbitraryShellExec', args: ['rm -rf'] }],
        },
      },
    ]

    let passed = 0
    for (const sc of scenarios) {
      const out = await callPtb(rpc, sc.args)
      if (sc.expectOk) {
        assert.equal(out.ok, true, `${sc.name} failed unexpectedly: ${JSON.stringify(out)}`)
        const tx = out.enclave?.txHash || out.enclave?.onchainTxHash || out.enclave?.signature || out.enclave?.result?.txHash || 'n/a'
        console.log(`PASS  ${sc.name} -> wire=${out.tswp_wire} lane=${out.lane} mode=${out.exec_mode} tx=${tx}`)
      } else {
        assert.equal(out.ok, false, `${sc.name} should have been rejected`)
        console.log(`PASS  ${sc.name} -> rejected cleanly`)
      }
      passed++
    }
    console.log(`\nPTB+TSWP Harness: ${passed}/${scenarios.length} scenarios passed.`)
  } finally {
    child.kill('SIGTERM')
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
