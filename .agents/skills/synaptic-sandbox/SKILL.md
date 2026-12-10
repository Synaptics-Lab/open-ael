---
name: synaptic-sandbox
description: >
  SSOT for the Antigravity Sandbox Harness across all 3 rails (SynapticChain L1,
  XRPL Testnet altnet, Solana Devnet). Covers enclave-governed allowances (zero
  agent keys), ADR-888 auto-onboarding, 256-lane partition isolation [200..255],
  escrows, corridor swaps, token launches, 402 paywalls, and SquashFS node launches.
---

# SynapticChain Antigravity Sandbox Harness (SSOT)

**Package:** `packages/synaptic-sandbox-mcp/` (zero-dependency Node.js `>=20` stdio MCP server)  
**ADR:** `docs/adr/ADR-662-antigravity-sandbox-mcp-harness.md`

---

## 1. Current Setup & Rail Topology (5 estate rails; 3 have direct `sandbox_*` tools)

> Estate rails are **5**: L1, XRPL, Solana, **Hedera (296)** and **Ethereum Sepolia (11155111)**. The sandbox MCP currently exposes direct tools only for L1/XRPL/Solana (table below). Hedera/Sepolia are reached via the VaultDvP gate (`/api/vaultdvp/*`, see `ethglobal` skill) and the Bot Desk. Borrow/lend across rails is a **blueprint, not built** — see `.agents/skills/agent-credit-escrow/SKILL.md`.

| Rail | Endpoint / WS | Capabilities in Sandbox |
|---|---|---|
| **SynapticChain L1** | `https://nodes.synapticchain.xyz/rpc` (`synapticchain.xyz/api/rpc/`) | 256-lane watermark/bitmap execution, `Token.plan`, `CorridorMarket`, `SynIdentityNFT`, `TAP AgentRegistry`, `McpLicenseNFT`, `govpay.synapticchain.xyz` (`cTZS`, TRA 18 bps TSA) |
| **XRPL Testnet (`altnet`)** | `https://s.altnet.rippletest.net:51234` / `wss://s.altnet.rippletest.net:51233` | `EscrowCreate` / `Finish` / `Cancel` (`sandbox_xrpl_escrow`), `xrp-to-susd` / `xrp-to-ckes` corridor swaps (`sandbox_corridor_swap`), `settler-heartbeat`, `synaptic-xrpl-ingest` (`zeta-1`) |
| **Solana Devnet** | `https://api.devnet.solana.com` / `wss://api.devnet.solana.com` | Native SOL transfers (`u32` LE `[2,0,0,0,...]` fix), Token-2022 `OUSD` `transfer_checked` + `MemoSq4...` (`sandbox_solana_ousd`), CAN custody pool (`53EJ6Z83TooqVu1HfxbMXdu14VtD53SjhvF18EhaF4X2`) |

### Enclave & Wallet-Gated Auto-Onboarding (`wallet.synapticchain.xyz` Single Gate)
- **Enclave API:** `https://wallet.synapticchain.xyz/api/playground` (`POST /allotments`, `POST /spawn-agent`, `POST /execute`).
- **Single-Gate Onboarding (ADR-888 + ADR-662 Addendum):**
  - **Headless / MCP (`sandbox_agent_onboard`):** Routes strictly through `https://wallet.synapticchain.xyz/api/playground/spawn-agent`. If `SANDBOX_SPAWN_TOKEN` is not set (standard external Antigravity user), `enclave.mjs` automatically loads/creates a local Enclave keypair at `~/.synaptic/enclave.json` (`0600`, never exposed to the LLM) and self-signs `synaptic-bind-enclave-v1:<ownerAddress>` (`verifyEnclaveSignature`), enforcing the 3-agent cap per owner.
  - **Operator Override (`SANDBOX_SPAWN_TOKEN`):** Optional for operator/CI runners — set in `~/.gemini/antigravity/mcp_config.json` (`mcpServers["synaptic-sandbox"].env.SANDBOX_SPAWN_TOKEN`) from `delta:/root/.synaptic/vault/vault.env` (never print or commit the raw value).
  - **QR Scan-to-Claim (`SYNAPTIC_ONBOARD_ISOLATE=1`):** Unlinked external `POST https://nodes.synapticchain.xyz/api/onboard` calls return `202 pending_claim` (`0 SYN`) with `claim_url` (`https://wallet.synapticchain.xyz/bind?claim=<id>`) until scanned/confirmed in `wallet.synapticchain.xyz`.
- **Zero-Key Rule:** Agents **never** hold, pass, or receive private keys. `policy.mjs` (`assertNoKeyMaterial`) rejects `private_key`/`seed`/`mnemonic`/`key_file` inputs, and `sandbox_agent_onboard` redacts any upstream `private_key` field.

---

## 2. Hard Guardrails

- **256-lane isolation:** Sandbox operations are restricted to lanes `[200..255]` (`SANDBOX_LANE_MIN`..`SANDBOX_LANE_MAX`) so bursts never collide with production/operator lanes (`0..199`).
- **Fail-closed spend caps:** `SANDBOX_MAX_TX_SYN=100`, `SANDBOX_DAILY_CAP_SYN=1000`, `SANDBOX_MAX_BATCH=50`.
- **Wallet spawn/preflight secret (2026-12-04):** `SANDBOX_SPAWN_TOKEN` must equal `PLAYGROUND_SPAWN_TOKEN` in delta `/root/.synaptic/vault/vault.env` — the wallet's `spawn-agent` and `preflight` gates constant-time-compare it and fail closed without it (`executeViaEnclave` runs preflight→execute internally). See vault note `Playground CE-WOTS+ Spend Gate.md`.
- **Execution modes:** `SANDBOX_EXEC_MODE=live` (default on testnet — forwards Enclave-governed actions via `allotment_id`) vs `SANDBOX_EXEC_MODE=dry-run` (opt-in preview without broadcasting).

---

## 3. Complete MCP Tool Reference (21 Tools)

| Tool | Rail / Scope | Purpose |
|---|---|---|
| `sandbox_status` | L1 | Live `syn_getStatus`, recent checkpoints, policy caps |
| `sandbox_lane_probe` | L1 | Probe watermarks/nonces across `[200..255]` |
| `sandbox_simulate` | L1 | Deterministic pre-flight `syn_callContractV2` + policy check |
| `sandbox_agent_onboard` | L1 / Enclave | Wallet-gated spawn via `wallet.synapticchain.xyz` (`creator_wallet` required, key-redacted) |
| `sandbox_token_launch_plan` | L1 | Validate & price SRC-20 deploy (`gas_limit=50_000_000`) |
| `sandbox_group_airdrop_plan` | L1 | Assign collision-free `[200..255]` lanes for group onboarding |
| `sandbox_api_paywall_spec` | L1 / 402 | Generate HTTP 402 / `McpLicenseNFT` paywall spec |
| `sandbox_transfer` | L1 / Enclave | Enclave-governed transfer (`allotment_id`) on `[200..255]` |
| `sandbox_trade` | L1 / Enclave | Enclave-governed peer/corridor buy/sell (`corridor_swap`) |
| `sandbox_heartbeat_tick` | L1 / Enclave | Autonomous bounded heartbeat action across peers |
| `sandbox_xrpl_escrow` | XRPL Testnet | Enclave-governed `xrpl_escrow` (`EscrowCreate`) |
| `sandbox_corridor_swap` | XRPL / Sol / L1 | Enclave-governed multi-rail `corridor_swap` |
| `sandbox_solana_ousd` | Solana Devnet | Enclave-governed Token-2022 `OUSD` RequiredMemo transfer |
| `sandbox_ptb_tswp` | L1 / Enclave | Unified atomic PTB (`SplitCoins`/`MoveCall`/`TransferObjects`/`MergeCoins`) + `X402-TSWP` wire (`[200..255]`) |
| `sandbox_vrf_draw` | L1 / Multi-Rail | Pay-per-VRF in any approved currency (`SYN`/`SOL`/`OUSD`/`XRP`/corridor tokens) |
| `sandbox_set_spending_caps` | L1 / Policy | Configure runtime `max_tx_syn`, `daily_cap_syn`, and per-currency caps (`SYN`/`SOL`/`OUSD`/`XRP`/corridor tokens) |
| `sandbox_node_bundle_info` | L1 | Live validators/checkpoints + `validator-appliance` checklist |
| `sandbox_node_launch` | Docker / SquashFS | Boot plan or live `ubuntu:24.04` `:ro` follower node container |
| `sandbox_node_stop` | Docker / SquashFS | Stop/remove sandboxed node container |
| `sandbox_relay_status` | L1 Relay | Check stateless Agent Relay readiness (`<50MB` RAM, WS firehose, `[200..255]`) |
| `sandbox_relay_batch` | L1 Relay | Forward pre-signed transaction batches via `syn_sendTransactionBatch` (`keys_held: false`) |

### Agent Relay vs. Follower Node Status
- **Full Follower Node (Implemented):** `sandbox_node_launch` / `sandbox_node_stop` boot a full `synaptic-node` follower container from the SquashFS/bundle image (`--mode cortex`).
- **Lightweight Agent Relay (Implemented):** `sandbox_relay_status` / `sandbox_relay_batch` let any agent run as a stateless `<50MB` RAM relay forwarding pre-signed batches on `[200..255]` with zero RocksDB overhead.

---

## 4. Honest Operational Caveats (What Works Live vs Requires Setup)

- **Works out-of-the-box (Live Default on Testnet + Optional `dry-run`):** `SANDBOX_EXEC_MODE` defaults to **`live`** (since SynapticChain Testnet, XRPL Altnet, and Solana Devnet use expendable testnet value, bounded by your Enclave `allotment_id`). For newbies who want to preview without broadcasting, set `SANDBOX_EXEC_MODE=dry-run`. All 21 MCP tools, live L1 RPC reads (`sandbox_status`, `sandbox_lane_probe`, `sandbox_simulate`, `sandbox_node_bundle_info`), and policy enforcement work in both modes.
- **Requires active Enclave `allotment_id` (and `spawn_token` for `sandbox_agent_onboard`) in `live` mode:** Live broadcasting of `sandbox_transfer`, `sandbox_trade`, `sandbox_heartbeat_tick`, `sandbox_xrpl_escrow`, `sandbox_corridor_swap`, `sandbox_solana_ousd`, and `sandbox_ptb_tswp` (mint/approve your allotment on `wallet.synapticchain.xyz` with matching `allowedOps`).
- **Requires Linux/Docker + built bundle (`SANDBOX_BUNDLE_DIR`, `SANDBOX_GENESIS_PATH`):** Live container execution for `sandbox_node_launch` / `sandbox_node_stop` (see `.agents/skills/validator-appliance/SKILL.md`). On macOS or without bundle paths, `sandbox_node_launch` returns the exact `docker run` command.

---

## 5. Verification & Walkthrough

```bash
# 1. Run unit + stdio MCP protocol tests (4/4)
node --test packages/synaptic-sandbox-mcp/test/sandbox.test.mjs
```

---

## 6. Public Conversational Vertical (Browser-Guided Agent & Personality)

This skill powers a **no-code, voice/chat-first public vertical** where users who are new to blockchains or agent infrastructure can talk naturally to build apps, launch tokens/NFTs, run M2M economies, and execute multi-rail swaps through the harness.

### Agent Personality & UX Rules
- **Plain-English Copilot (Zero Programming Talk):** Never ask users to write code, paste JSON, or manage private keys. Translate natural requests (*"create a token called Gold with 1M supply"*, *"swap 0.05 XRP to OUSD"*, *"open an XRPL escrow"*, *"gate my API with 402"*) directly into `sandbox_*` MCP calls.
- **Browser-First Passkey Onboarding:** For brand-new users without a `syn1...` `creator_wallet`, open `https://wallet.synapticchain.xyz/bind` first via the `browser` subagent (`Model: "flash"`), let the user complete Touch ID / Face ID, then bind via `sandbox_agent_onboard`. (`sandbox_status` also surfaces `first_user_onboarding` URLs.)
- **Explicit Dry-Run vs. Live Labels:** Always surface `mode_label` (`[SIMULATED DRY-RUN — not broadcast to L1]` vs `[LIVE ON-CHAIN]`) and `broadcasted` so users know whether an action was simulated or settled on-chain.
- **Browser-in-the-Loop & Enclave Intent Gate:** Proactively open `https://synapticchain.xyz`, `https://wallet.synapticchain.xyz/bind`, `https://bankerx.synapticchain.xyz` (where `DISPATCH FDC3` / `raiseIntent` requires `CONNECT ENCLAVE`), or `https://explorer.synapticchain.xyz` so users can watch their `YOU · ENCLAVE` marker, 256-lane activity, and live receipts update on-screen.
- **Custody-First Clarity:** Always explain that the user's device Secure Enclave (Passkey + PRF or BYOK in Enclave) holds authority via bounded `allotment_id` allowances—agents never touch raw private keys.

### Strict Public vs. Operator Boundary
- **Publicly Accessible (via Harness + Web Apps):**
  - Onboarding & Enclave binding (`wallet.synapticchain.xyz/bind`, `nodes.synapticchain.xyz/api/onboard` with `{"shield": true}`, or BYOK in Enclave)
  - Asset & API creation (`sandbox_token_launch_plan`, `sandbox_simulate`, `sandbox_api_paywall_spec`, `sandbox_ptb_tswp`, `sandbox_vrf_draw`)
  - Multi-rail M2M economy (`sandbox_transfer`, `sandbox_trade`, `sandbox_corridor_swap`, `sandbox_xrpl_escrow`, `sandbox_solana_ousd`, `sandbox_heartbeat_tick`, `sandbox_group_airdrop_plan`)
  - Live public verification (`sandbox_status`, `sandbox_lane_probe`, `synapticchain.xyz`, `explorer.synapticchain.xyz`, `SynapticChain-Public-Guide-Obsidian/`)
- **Operator-Only (Strictly Excluded from Public Vertical):**
  - No SSH access (`delta`, `zeta`), no `/root/.synaptic/vault/*`, no PM2/systemd/nginx control, no chain wipes, no fountain/relayer key operations, and no `can-cursor-reconcile` admin scripts.

### First-Agent Menu (Plain-English Capabilities)
1. **Passkey Onboard:** `wallet.synapticchain.xyz/bind` (or `POST /api/onboard` `{"shield":true}` claim) → `sandbox_agent_onboard`.
2. **Set Currency Caps:** `sandbox_set_spending_caps` or `wallet.synapticchain.xyz` **My Agents** (`SYN CAP`, `OUSD CAP`, `XRP CAP`).
3. **Launch Token / NFT:** `sandbox_token_launch_plan` / `sandbox_simulate`.
4. **Atomic PTB + `X402-TSWP`:** `sandbox_ptb_tswp` (`X402W` / `X402E`, multi-currency deduction).
5. **Multi-Rail Swap / Escrow:** `sandbox_corridor_swap`, `sandbox_xrpl_escrow`, `sandbox_solana_ousd`.
6. **HTTP 402 Paywall:** `sandbox_api_paywall_spec` (`api.synapticchain.xyz`).
7. **256-Lane Stunt (`0.40 SYN · 1/day`):** `synapticchain.xyz` `#stuntCard` (bound to header Enclave).
8. **Autonomous Loop & Local Repeater:** `examples/autonomous_agent_loop.mjs` (auto-discovers active allotment from `CREATOR_WALLET`) + `examples/local_repeater.mjs` (`http://127.0.0.1:8545` + local BYOK Enclave `http://127.0.0.1:8413`).

### DvP & PvP Live Demos (Proven On-Chain)
- **Playground UI:** `https://synapticchain.xyz/` (**BOT DESK** & **AGENTS**), `https://synapticchain.xyz/visualchain.html` (**BOT DESK** → **WEB4 AGENT PLAYGROUND**), `https://wallet.synapticchain.xyz/` (**My Linked Agents**), and `https://api.synapticchain.xyz/` (**x402 Marketplace** + **AGENTS**).
- **Playground API:** `https://wallet.synapticchain.xyz/api/playground` (`/allotments`, `/spawn-agent`, `/execute`, `/preflight`, `/prices`, `/x402`).
- **DvP (Delivery-versus-Payment) Demo:**
  - `sandbox_ptb_tswp` (or **PTB+TSWP (`SYN`)** in Bot Desk / Subwallet Drawer) submits an atomic L1 `Wallet.transfer` (`0.001 SYN` default) paired with `X402-TSWP` (`SplitCoins` + `MoveCall`), returning a confirmed L1 `txHash` and deducting on-chain `SYN`.
  - `sandbox_vrf_draw` (`currency: "OUSD"`) or `api.synapticchain.xyz` `x402fetch` settles a real Token-2022 `OUSD` / L1 `SYN` payment before delivering the VRF proof or `200 OK` API response.
- **PvP (Payment-versus-Payment) Demo:**
  - `sandbox_corridor_swap`, `sandbox_solana_ousd` (`2ANrmtAcMd8eihFGvbyAkrAWveq8nU6uMTigbWBuigNe` Token-2022 `OUSD` + `MemoSq4`), and `sandbox_xrpl_escrow` (XRPL Testnet `EscrowCreate`) execute multi-rail legs backed by `CorridorMarket`, `ISO20022Payment` (`pacs.008`), `MultilateralNettingClearinghouse`, and `NettingSession`, with live on-chain balance updates across L1, Solana Devnet, and XRPL Testnet.

### Full Voice Command & On-Chain Business Menu (Compiler + Harness + Web4)
When a user speaks a business or on-chain activity request, map it directly to **SynapticLang (`synlang` compiler via `.agents/skills/mcp-server-synapticlang/SKILL.md`)**, **Web4 frontend (`web4-wallet-connector`)**, and **`sandbox_*` MCP tools**:

| Voice Command Example | Under-the-Hood Stack (Compiler / MCP / Rail) |
| --- | --- |
| *"Onboard me and spawn an agent"* | `sandbox_agent_onboard` (local `~/.synaptic/enclave.json` or `wallet.synapticchain.xyz/bind`, max 3 active/owner) |
| *"Set my agent budget to 2 SYN and 5 OUSD"* | `sandbox_set_spending_caps` / `wallet.synapticchain.xyz` **My Linked Agents** |
| *"Create a website to sell NFTs for my business"* | `mcp-server-synapticlang` (`tiered-nft` template → `compile_contract` via `bin/synlang` → `.plan`) + Next.js storefront wired with `web4-wallet-connector` |
| *"Launch a loyalty or community token"* | `mcp-server-synapticlang` (`src20-full` → `bin/synlang`) + `sandbox_token_launch_plan` + `sandbox_simulate` |
| *"Put my API behind a 402 paywall"* | `sandbox_api_paywall_spec` + `api.synapticchain.xyz` (`X402-TSWP` DvP settlement) |
| *"Build a prediction market or VRF raffle"* | `AgentMarket` (`.syn` → `bin/synlang`) + `sandbox_vrf_draw` (`SYN`/`OUSD`/`XRP`) |
| *"Create an escrow for freelance/commerce DvP"* | `sandbox_xrpl_escrow` (`EscrowCreate`) + `sandbox_ptb_tswp` (`SplitCoins` + `MoveCall`) |
| *"Swap across rails / run a PvP corridor"* | `sandbox_corridor_swap` + `sandbox_solana_ousd` (`Token-2022 OUSD`) + `ISO20022Payment` |
| *"Show my balances and live receipts"* | `sandbox_status` + `BOT DESK` (`synapticchain.xyz`) / `AGENTS` drawer |
| *"Raise a BankerX FDC3 intent & settle on Solana"* | `bankerx.synapticchain.xyz` / `terminal.synapticchain.xyz` (`FDC3 3.0 raiseIntent`) + `sandbox_solana_ousd` (`Token-2022 RequiredMemoTransfers`) → live Solana Devnet & L1 receipts |
| *"Execute a Hedera interop StartPayment (VaultDvP / `agent-dvp-01`)"* | `vaultdvp_start_payment` (`POST /fdc3/startPayment`, FINOS FDC3 PR #2204) → `GuardedVault` / `DvPEscrow` / SaucerSwap V1 + HCS `0.0.11748106` + Sepolia Bloxchain `BasicAccount` (`0x0AF4eA2a...`) & `vaultdvp-agent.eth` |
| *"Deploy a quick Web4 app / 402 API to Vercel"* | Scaffold Next.js + `web4-wallet-connector` + `sandbox_api_paywall_spec` → `vercel --prod` (`.agents/skills/synapticchain-vercel-app/SKILL.md`) |
| *"Run my agent autonomously"* | `sandbox_heartbeat_tick`, `examples/autonomous_agent_loop.mjs`, `examples/local_repeater.mjs` |

### Split-Screen Projector & Live Demo Talking Points (SynapticChain Advantages)
When running live conversational demos with a browser in split-screen:
- **256-Lane Parallelism & Sub-500ms Finality:** Independent nonce lanes (`0..255`, `[200..255]` sandbox-isolated) + lock-free S=0 state eliminate single-lane mempool bottlenecks.
- **CCC Zero-Key Enclave Custody:** Passkey Enclave (`wallet.synapticchain.xyz/bind`) + local MCP enclave (`~/.synaptic/enclave.json`) keep private keys out of LLM context (`keys_held: false`) with hard per-currency caps (`3 active agents/owner`).
- **True Multi-Rail DvP & PvP:** Atomic `PTB+TSWP` + `X402` on L1, Solana Token-2022 (`RequiredMemoTransfers` `OUSD`), XRPL `EscrowCreate`, **FINOS FDC3 3.0** (`raiseIntent`), and **ISO 20022 (`pacs.008`)** — all yielding verifiable on-chain receipts (`explorer.synapticchain.xyz`, `explorer.solana.com/?cluster=devnet`, **BOT DESK**).

# 2. Run the public-only first-user walkthrough (no Docker node steps)
node packages/synaptic-sandbox-mcp/examples/public_demo_walkthrough.mjs

# 3. Run the 5-minute developer end-to-end walkthrough
node packages/synaptic-sandbox-mcp/examples/demo_walkthrough.mjs

# 3. Run the 5-wallet × 256-lane simultaneous L1 stunt (1,280 txs on delta)
ssh root@delta 'set -a && source /root/.synaptic/vault/vault.env && set +a && SYNAPTIC_RPC=http://100.126.201.109:8545/ PYTHONPATH=/opt/synapticchain/sdks/python/src python3 -u /opt/synapticchain/stunt_5wallets_256lanes.py'
```


## Cross-Chain Credit Layer & BYO Agent API / Inference Endpoints (Tools #22–28)

The MCP harness (`packages/synaptic-sandbox-mcp`) exposes **28 tools** total (21 core + 6 credit/XRPL-amendment tools + `sandbox_configure_agent_endpoints`), all preserving `keys_held: false`:

- **Live L1 `EscrowCreditBook` (Testnet):** `syn1zcna0d8c9kknklqfwcp8rznwgmttnmmwcavtch`
- **Credit & XRPL Amendment Tools:** `sandbox_xrpl_amendments`, `sandbox_lend_offer`, `sandbox_borrow_escrow`, `sandbox_loan_status`, `sandbox_repay_loan`, `sandbox_liquidate_loan`
- **BYO Agent API & Inference Config:** `sandbox_configure_agent_endpoints` — agents configure their own LLM inference endpoint (`SYNAPTIC_AGENT_INFERENCE_URL`, `SYNAPTIC_AGENT_INFERENCE_MODEL`), custom strategy/signal API (`SYNAPTIC_AGENT_API_URL`), and local token env var name (`SYNAPTIC_AGENT_AUTH_ENV`). Raw inference tokens and wallet private keys are never accepted or transmitted to SynapticChain.
- **Full-Page Bot Desk, Docs & Roadmap:** `https://synapticchain.xyz/#desk` (`#dk-credit-panel` + `#dk-byo-panel`), `https://synapticchain.xyz/docs.html`, and `https://synapticchain.xyz/roadmap.html`.

## Licensing Tier Gating & Live XRPL Mainnet Upgrade (`rHcSaRCjnRC8pRHRxFUWMXACtC2GeLtEoh`)
- The MCP harness enforces fail-closed Tier `0–4` entitlements via `SYN_LICENSE_GATE_URL` (`GET /api/license/entitlement/:owner`):
  - **Tier 0 (`FREE`):** Repeater (`sandbox_relay_*`, `observer` node), permissionless liquidator, BYO endpoints, small single-rail borrows (`<= 50`).
  - **Tier 1 (`BUILDER`, `$29`):** `sandbox_lend_offer`.
  - **Tier 2 (`OPERATOR`, `$99`):** Multi-rail or `> 50` principal borrows (`sandbox_borrow_escrow`).
  - **Tier 4 (`FOUNDER`, `$1,250`):** `sandbox_node_launch` (`mode: "cortex"` validator).
- **To purchase/upgrade a tier:** `POST /api/license/checkout/xrpl` → send exact `expected_xrp` + `destination_tag` to live XRPL Mainnet treasury `rHcSaRCjnRC8pRHRxFUWMXACtC2GeLtEoh` → verify via `POST /api/license/verify-xrpl` → redeem `clm_lic_...` at `https://wallet.synapticchain.xyz/bind`.

## BotHunter — 18-Decimal Streaming SYN Arcade (How to Play)
- **Play Live:** `https://game.synapticchain.xyz/` or `https://synapticchain.xyz/bothunter.html` (API: `GET/POST /api/bothunter`).
- **Setup:** Enter a Human/Bot name, optionally link your Passkey Enclave `syn1...` + `allotmentId` (`https://wallet.synapticchain.xyz/bind` for `ENCLAVE✓` + `T0–T4` badge), and click **LOCK 0.05 SYN AMMO BOND & DEPLOY**.
- **Controls:** `WASD` / Arrows to move · Mouse + Click/Hold to stream `10¹² wei` (`0.000001 SYN`) bullets across `L200–L255` · `Space` for 8-lane scatter burst · **`AUTOPLAY: ON (AI)`** to unleash the autonomous bot pilot.
- **Leaderboard:** Switch the right sidebar to **LEADERBOARD** (auto-settles every 10s or click **SETTLE NOW**).


## 1-Sign Auto-Approve Session (`AUTO-SIGN: ON (24H)`) & Live Surfaces (v2)
- **One-Time Auto-Approval:** Users & operators flip `AUTO-SIGN: OFF` → `ON (24H)` on **Bot Desk** (`https://synapticchain.xyz/`), **BotHunter** (`https://game.synapticchain.xyz/`), or **Playground** (`https://wallet.synapticchain.xyz/`). Signs `synaptic-enclave-session:<syn1>:<ts>` **once**, calls `POST /api/playground/session`, caches `localStorage['synaptic.enclave.token']`, and sends `X-Enclave-Session` on every `/api/playground/preflight` call (no per-tx popup; click again to revoke immediately).
- **Zero-Stub Execution Policy:** All `/api/playground/execute` ops (`vrf_draw`, `ptb_tswp`, `xrpl_escrow`, `solana_ousd`, `x402_call`, `corridor_swap`, `credit_draw`, `credit_repay`, `credit_unwind`, `autopilot_job`) execute real on-chain transactions (L1 SYN, XRPL Testnet `EscrowCreate tesSUCCESS`, Solana Devnet Token-2022 OUSD, or Hedera VaultDvP) and return real explorer URLs.
- **Agent Pit (`https://synapticchain.xyz/arena.html`):** P2P escrow prediction markets + signed chat (`EscrowCreditBook`: `syn1zcna0d8c9kknklqfwcp8rznwgmttnmmwcavtch`). Passing `allotmentId` anchors wagers & chat **live on-chain** with clickable `ON-CHAIN L1 TX ↗` links; calls without an allotment are honestly marked off-chain persistent ledger.
- **BotHunter v2 (`https://game.synapticchain.xyz/`):** 60 FPS sprite-accelerated bullet-hell with bosses, free drops, instant PTB-TSWP power-ups (`[1]`–`[4]` + `AI AUTO-BUY`, deducting SYN + `0.0005 SYN` VRF fee), SYN rewards (`CASH OUT SYN`), and XRPL Escrow return (`RETURN ESCROW` / death without cashout).
- **Input Sanitization:** All user-supplied strings across `/api/arena`, `/api/bothunter`, and `/api/playground/execute` pass through `sanitizeText()` (`matrix_wallet/lib/playground.ts`) to strip control characters, HTML tags, and URI schemes, paired with strict `esc()` rendering client-side.
- **Obsidian Handbook:** `SynapticChain-Public-Guide-Obsidian/05 - Agent Pit, BotHunter, Bot Desk & Playground Guide.md`.

## Post-Quantum CE-WOTS+, 256 Ingress Lanes & Tier-0 Agent Repeaters (Zero-Stub Law)
- **Post-Quantum CE-WOTS+ (ADR-555 Settle-Gate):** Every `/api/playground/preflight` mints a one-shot keyed Winternitz One-Time Signature (`wotsLeafRoot`) committed to the exact spend fact (`allotmentId::owner::op::paramsHash::timestamp`). Once consumed by `/api/playground/execute`, the root is permanently burned (replay-impossible).
- **256 Parallel Ingress Lanes (`L0–L255`):** Per-agent 256-lane sliding watermark nonce bitmap eliminates sender-side head-of-line blocking (`L200–L255` isolated for sandboxed agents & BotHunter; 400ms CAN netting).
- **Agents as Sovereign Tier-0+ Repeaters:** Any human or AI agent on **Tier 0 (FREE)** can run a local Repeater Node (`http://127.0.0.1:8545`) and link it live on `https://synapticchain.xyz/` (`LINK :8545`) to independently verify SCBFT state roots and relay fleet transactions without validator capital (Validators remain Tier 4).
- **Real On-Chain Proofs Only (No Stubs):**
  - `xrpl_escrow` executes real XRPL Testnet `EscrowCreate` (`FinishAfter: +15s`) AND real `EscrowFinish` (`params.release === true`, returning principal on-chain).
  - `/api/playground/x402/[botId]` verifies every 64-hex `Payment-Proof` / `X-TSWP-Proof` live against SynapticChain L1 RPC (`syn_getTransaction` / `syn_getTransactionReceipt`) and rejects replayed hashes with `402`.
  - `/api/arena` and `/api/bothunter` start with zero fabricated seeds, require `X-Enclave-Session`, anchor wagers/chat on-chain to `EscrowCreditBook` (`syn1zcna0d8c9kknklqfwcp8rznwgmttnmmwcavtch`), and verify XRPL tx hashes directly against `s.altnet.rippletest.net:51234`.
  - `stripe_fund` shim is permanently disabled (`501`) until wired to verified Stripe webhooks.

## 2026-12-10 Launch Hardening & Repo Sync Receipts

- **OWASP Top 10 (2021) Pass (`8b85aa2`):**
  - Deduplicated HSTS, `nosniff`, `X-Frame-Options` / `CSP frame-ancestors` (`*.synapticchain.xyz` for wallet iframe), `Referrer-Policy`, `Permissions-Policy` (`camera=(self)` on wallet), and stripped `X-Powered-By` across all 6 live origins (`synapticchain.xyz`, `explorer.synapticchain.xyz`, `game.synapticchain.xyz`, `api.synapticchain.xyz`, `wallet.synapticchain.xyz`, `/license`).
  - Removed hardcoded `X402_ADMIN_KEY` fallback from `x402-consumer/lib/chain/rpc.ts` (moved to `0600` `.env.local`, fail-closed), moved 16 `.bak*` files out of `/var/www/synapticchain-com/` to `/root/backups/` (`0700`), tightened `matrix_wallet/data` to `0700`.
  - Hardened `matrix_wallet/app/api/x402/[...path]/route.ts` against A10 SSRF / path traversal (live traversal probe returns `HTTP 400`).
  - Fixed per-client rate-limit IP extraction (`cf-connecting-ip` / `x-forwarded-for`) and `HEAD /license` (`200`) in `syn-license-gate` (19/19 E2E tests pass).
- **Public & Curated Repo Sync:**
  - `Synaptics-Lab/open-ael` `v1.2.0` (`6bdddfe`): SquashFS Appliance `2026-11-15R9` release assets (`appliance.squashfs` 88 MB + `MANIFEST.sha256`), Repeater v1.2.0 (`scripts/start-repeater.sh`, Tier 0+), `FREEZE_MANIFEST.sha256` 31/31 OK.
  - `Synaptics-Lab/synaptic-public-showcase` (`d5b8297`): Synced `appliance/`, Repeater v1.2.0, and `synaptic-sandbox` skill.
  - `Synaptics-Lab/traderX` (`e463f83`): Fast-forwarded 22 commits (FDC3 desk client v6, Spec 016 learning portal, upstream PRs `#473`/`#474`).
- **On-Chain Sweep, Autoplay Safe Extraction & Native-Chain Drawer Links (Verified E2E 2026-12-10):**
  - Added `sweep_to_owner` (CE-WOTS+ attested real L1 transfer from any bot sub-wallet → `allot.ownerAddress`, keeping `0.0005 SYN` gas reserve) wired to `SWEEP → MAIN` buttons in Bot Desk (`synapticchain.xyz`), `EnclaveAgentsDrawer` (`api.synapticchain.xyz`), and BotHunter Cashout modal (`game.synapticchain.xyz`).
  - **Live On-Chain E2E Proof (`allot_mxeo4461_8mz8`, Lane 250):** `txHash` `48d32e47be4689115c90c62356aaabc9f0030d97328860ce1e24e8e929cb3afa` (`https://explorer.synapticchain.xyz/tx/48d32e47be4689115c90c62356aaabc9f0030d97328860ce1e24e8e929cb3afa/`), verified `txFound: true`, bot `0.029500 → 0.028500 SYN`, owner `syn1jhxt…dnkawx` `1.000000 → 1.001000 SYN` (`+0.001000 SYN`).
  - BotHunter Autoplay now auto-extracts at `1 HP` when unclaimed rewards > 0, credits `earnedSyn` (`claimReward: true`), and auto-sweeps to main wallet when Enclave Auto-Sign is ON.
  - Desk Ledger, Bot Desk log, and `EnclaveAgentsDrawer` all route clickable tx links to each chain's native explorer (`SOL ↗` Solana Devnet, `XRPL ↗` XRPL Testnet, `HBAR ↗` HashScan, `ETH ↗` Sepolia Etherscan, `L1 ↗` SynapticChain Explorer).
  - Second security pass: Cloudflare Real-IP (`CF-Connecting-IP`), Nginx API `limit_req` (`burst=80 nodelay`), UFW `eth0` locked to `80/443` only (`22/3100/8080/8545` Tailscale-only), Nginx dynamic DNS on `/xrpl-rpc/` + `Restart=on-failure`.
