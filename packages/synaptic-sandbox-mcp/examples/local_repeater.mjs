#!/usr/bin/env node
/**
 * SynapticChain Open AEL — Stateless Local JSON-RPC Repeater (v1.2.0)
 *
 * Available on Tier 0 through Tier 4 (no validator license required).
 * - Listens on 127.0.0.1:8545 (or REPEATER_HOST / REPEATER_PORT)
 * - Forwards JSON-RPC calls to SANDBOX_RPC_URL (default: https://nodes.synapticchain.xyz/rpc)
 * - Auto-discovers optional Local Passkey Enclave (LOCAL_ENCLAVE_URL, default: http://127.0.0.1:8413)
 * - Enforces 1 MiB max body size guard (OWASP A04/A05)
 */
import http from 'node:http'

const HOST = process.env.REPEATER_HOST || '127.0.0.1'
const PORT = Number(process.env.REPEATER_PORT || 8545)
const UPSTREAM_RPC = process.env.SANDBOX_RPC_URL || 'https://nodes.synapticchain.xyz/rpc'
const LOCAL_ENCLAVE = process.env.LOCAL_ENCLAVE_URL || 'http://127.0.0.1:8413'
const MAX_BODY_BYTES = 1024 * 1024

const server = http.createServer(async (req, res) => {
  res.setHeader('access-control-allow-origin', '*')
  res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS')
  res.setHeader('access-control-allow-headers', 'content-type, authorization')
  res.setHeader('x-content-type-options', 'nosniff')
  res.setHeader('x-repeater-version', '1.2.0')

  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    return res.end()
  }

  if (req.method === 'GET' && (req.url === '/health' || req.url === '/')) {
    try {
      const [rpcRes, encRes] = await Promise.all([
        fetch(UPSTREAM_RPC, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'syn_getStatus', params: [] }),
          signal: AbortSignal.timeout(5000),
        }).then((r) => r.json()),
        fetch(`${LOCAL_ENCLAVE}/health`, { signal: AbortSignal.timeout(1200) })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ])
      res.writeHead(200, { 'content-type': 'application/json' })
      return res.end(
        JSON.stringify({
          ok: true,
          version: '1.2.0',
          tier_required: 'Tier 0+ (open)',
          repeater: `http://${HOST}:${PORT}`,
          upstream_rpc: UPSTREAM_RPC,
          mesh: rpcRes?.result || null,
          local_enclave: encRes
            ? { url: LOCAL_ENCLAVE, ok: true, id: encRes.enclaveId || null }
            : { url: LOCAL_ENCLAVE, ok: false },
        }),
      )
    } catch (e) {
      res.writeHead(502, { 'content-type': 'application/json' })
      return res.end(JSON.stringify({ ok: false, error: e.message }))
    }
  }

  if (req.method !== 'POST') {
    res.writeHead(405, { 'content-type': 'application/json' })
    return res.end(JSON.stringify({ error: 'POST JSON-RPC or GET /health' }))
  }

  const chunks = []
  let total = 0
  for await (const c of req) {
    total += c.length
    if (total > MAX_BODY_BYTES) {
      res.writeHead(413, { 'content-type': 'application/json' })
      return res.end(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'payload_too_large' } }))
    }
    chunks.push(c)
  }
  const body = Buffer.concat(chunks)

  try {
    const up = await fetch(UPSTREAM_RPC, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
      signal: AbortSignal.timeout(15000),
    })
    const text = await up.text()
    res.writeHead(up.status, { 'content-type': 'application/json' })
    res.end(text)
  } catch (e) {
    res.writeHead(502, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32000, message: e.message } }))
  }
})

server.listen(PORT, HOST, () => {
  console.log(`Synaptic Open AEL Repeater v1.2.0 listening on http://${HOST}:${PORT} -> ${UPSTREAM_RPC}`)
})
