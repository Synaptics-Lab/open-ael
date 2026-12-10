#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
export REPEATER_HOST="${REPEATER_HOST:-127.0.0.1}"
export REPEATER_PORT="${REPEATER_PORT:-8545}"
export SANDBOX_RPC_URL="${SANDBOX_RPC_URL:-https://nodes.synapticchain.xyz/rpc}"
export LOCAL_ENCLAVE_URL="${LOCAL_ENCLAVE_URL:-http://127.0.0.1:8413}"
echo "[repeater] Starting Open AEL Stateless Repeater on http://${REPEATER_HOST}:${REPEATER_PORT} -> ${SANDBOX_RPC_URL}"
exec node "$ROOT_DIR/packages/synaptic-sandbox-mcp/examples/local_repeater.mjs"
