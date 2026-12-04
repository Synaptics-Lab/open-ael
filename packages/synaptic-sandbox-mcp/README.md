# synaptic-sandbox-mcp

Scoped Antigravity MCP sandbox harness for **SynapticChain L1** (zero external npm dependencies; runs on Node.js `>=20`).

## Guardrails
- **Zero raw keys:** Private keys never enter the agent context.
- **256-lane isolation:** All sandbox operations are restricted to lanes `[200..255]` (`SANDBOX_LANE_MIN`..`SANDBOX_LANE_MAX`), preventing nonce collisions with production/operator lanes.
- **Fail-closed policy caps:** `SANDBOX_MAX_TX_SYN` (`100`), `SANDBOX_DAILY_CAP_SYN` (`1000`), and `SANDBOX_MAX_BATCH` (`50`).
- **Pre-flight simulation:** `sandbox_simulate` runs `syn_callContractV2` and policy checks before any broadcast.

## Quickstart
```bash
node packages/synaptic-sandbox-mcp/src/index.mjs
```
See `mcp_config.example.json` and `.agents/skills/synaptic-sandbox/SKILL.md`.
