/**
 * Read/simulation JSON-RPC client for SynapticChain L1.
 */
import { POLICY } from './policy.mjs'

export async function rpcCall(method, params = [], timeoutMs = 8000) {
  const res = await fetch(POLICY.rpcUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method, params }),
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!res.ok) throw new Error(`RPC HTTP ${res.status} on ${method}`)
  const body = await res.json()
  if (body.error) throw new Error(`RPC ${method} error: ${body.error.message || JSON.stringify(body.error)}`)
  return body.result
}

export const getStatus = () => rpcCall('syn_getStatus', [])
export const getValidators = () => rpcCall('syn_getValidators', [])
export const listCheckpoints = (limit = 5) => rpcCall('syn_listCheckpoints', [limit])
export const getGasConfig = () => rpcCall('syn_getGasConfig', [])
export const getBalance = (address) => rpcCall('syn_getBalance', [address, 'latest'])
export const getNonce = (address, lane = 200) => rpcCall('syn_getNonce', [address, true, lane])
export const getReceipt = (hash) => rpcCall('syn_getTransactionReceipt', [hash])

export const callContractV2 = (contract, fn, args = [], caller = null, gasLimit = 1_000_000) =>
  rpcCall('syn_callContractV2', [contract, fn, args, caller, gasLimit])

export const sendTransactionBatch = (signedTxs) =>
  rpcCall('syn_sendTransactionBatch', [signedTxs], 15_000)
