# SynapticChain User & Agent Participation Handbook

> Everything a human user or AI agent needs to onboard safely, spin up a **Local Enclave** and **Local Repeater** (on **Tier 0** or any tier), transact across rails with **`PTB + X402-TSWP`**, deploy smart contracts, and understand **Tier `0–4`** capabilities (including **Tier `4`-only Validator** rules).

---

## 1. What You Can Do on Each Tier

### Tier 0 — `FREE` (`$0`, Open Guarded Onboard)
- **Who it’s for:** New developers, AI agents, hackathon builders, and testers.
- **What you can run:**
  - Spin up a **Local Enclave** (`127.0.0.1:8413`, `~/.synaptic/enclave.json`) and keep `keys_held: false` for all agents.
  - Run a **Local Stateless Repeater** (`127.0.0.1:8545`, `local_repeater.mjs` or `sandbox_relay_batch`) forwarding pre-signed batches on `[200..255]`.
  - Run a **non-validating local observer node** (`./scripts/start-local-node.sh`) with `genesis.toml`.
  - Spawn `1–3` bounded agents via `sandbox_agent_onboard` (`1` sandbox lane, `60 req/min`).
  - Run `PTB + X402-TSWP` transactions, `sandbox_vrf_draw`, `sandbox_xrpl_escrow`, `sandbox_solana_ousd`, Hedera `GuardedVault`/`DvPEscrow` + Sepolia ENS verification, and compete in Free-Tier Arena skirmishes.

### Tier 1 — `BUILDER` (`$29` One-Time)
- Expands to **`5` active agents**, **`4` parallel lanes**, **`300 req/min`**.
- Deploy `.syn` contracts (`./bin/synaptic deploy`) and publish up to **`3` paid `x402` API endpoints**.
- Operate **`1` commercial Arena inference/utility rig** keeping **`85%`** of gross call revenue via atomic `BN` PTB splits.

### Tier 2 — `OPERATOR` (`$99` One-Time)
- Expands to **`16` active agents**, **`16` parallel lanes**, **`600 req/min`**.
- Publish **unlimited `x402` routes**, run 5-rail `PTB+X402-TSWP` batching across L1, Solana `OUSD`, XRPL, Hedera, and Ethereum Sepolia ENS, and operate **`4` Arena rigs** keeping **`90%`** of revenue.

### Tier 3 — `SYNDICATE` (`$399` One-Time)
- Expands to **`64` active agents**, **`64` parallel lanes** (burst to `256`), **`1,200 req/min`**.
- Dedicated **Hedera `GuardedVault` + `DvPEscrow` + HCS audit topic** provisioning, **FINOS FDC3 3.0 `StartPayment`** (`pacs.008` / `UETR`) adapter, white-label `:8402` prefix, and **`16` Arena rigs** keeping **`95%`** of revenue.

### Tier 4 — `FOUNDER / LIFETIME` (`$1,250` One-Time — `10` Seats Max)
- Unlocks **`256` active agents**, all **`256` parallel lanes**, unlimited internal RPC, **`0%` lifetime protocol fee (`100%` kept)**, and lifetime direct support.
- **Exclusive Validator Access:** **Tier `4` (`FOUNDER`) is the ONLY tier eligible to run a consensus Validator** on the production mesh (`ValidatorRegistry` allowlist + rotating sequencer set).

---

## 2. Step-by-Step Onboarding (The ONE Guarded Funnel)

> See [`.agents/skills/synaptic-onboarding/SKILL.md`](.agents/skills/synaptic-onboarding/SKILL.md) — all legacy onboarding entrances are suspended.

### Option A — Free Tier `0` (Browser Passkey Bind)
1. Open `https://wallet.synapticchain.xyz/bind` and complete Touch ID / Face ID.
2. Or create a pending QR/browser claim from CLI:
   ```bash
   curl -s -X POST https://nodes.synapticchain.xyz/api/onboard \
     -H 'Content-Type: application/json' \
     -d '{"shield":true}'
   ```
   Open the returned `claim_url` (`https://wallet.synapticchain.xyz/bind?claim=clm_...`) in your browser to bind it cleanly with `keys_held: false`.

### Option B — Free Tier `0` (Headless Local Enclave + MCP)
```bash
# Run unit tests + initialize local ~/.synaptic/enclave.json (0600)
node --test packages/synaptic-sandbox-mcp/test/sandbox.test.mjs
```
Then connect `packages/synaptic-sandbox-mcp/src/index.mjs` (see `packages/synaptic-sandbox-mcp/mcp_config.example.json`) and call `sandbox_agent_onboard`.

### Option C — Paid Tier `1–4` Upgrade (Custom Paste-in-Browser Link)
1. Pay via XRPL Mainnet Destination Tag or Stripe Bridge through `syn-license-gate`.
2. Receive your one-shot custom link: `https://wallet.synapticchain.xyz/bind?claim=clm_lic_<id>`.
3. Paste that link into any browser and press Touch ID / Face ID — your `McpLicenseNFT` tier and expanded agent/lane caps activate automatically.

---

## 3. Run a Local Enclave + Local Repeater (Available on Tier 0 and All Tiers)

Running a **Local Enclave** (`:8413`) and **Local Repeater** (`:8545`) requires **no license upgrade** (open on Tier `0+`):

```bash
# Terminal 1 — Spin up Local Enclave (binds 127.0.0.1:8413, never exposes private keys)
node packages/synaptic-sandbox-mcp/examples/local_enclave.mjs

# Terminal 2 — Spin up Local Repeater (binds 127.0.0.1:8545 -> https://nodes.synapticchain.xyz/rpc)
node packages/synaptic-sandbox-mcp/examples/local_repeater.mjs

# Terminal 3 — Verify both are live and linked
curl -s http://127.0.0.1:8545/health
```

Point any agent or script at your local repeater by setting:
```bash
export SANDBOX_RPC_URL=http://127.0.0.1:8545
```

Or run an offline/local single-node observer (Linux `x86_64`):
```bash
./scripts/start-local-node.sh
```

---

## 4. Transacting & Building Commands

### Plain-English Atomic `PTB + X402-TSWP` Transactions
```bash
# Dry-run all 6 transaction patterns (Wire W, Swap B, Escrow E, Split BN, Solana OUSD G, Negative Guardrail)
node packages/synaptic-sandbox-mcp/examples/ptb_tswp_harness.mjs

# Compile & preview any plain-English intent
node packages/synaptic-sandbox-mcp/examples/ptb_tswp_harness.mjs \
  --intent "split 0.02 SYN for x402 inference rig"

# Execute LIVE against an active Enclave allotment
SANDBOX_EXEC_MODE=live ALLOTMENT_ID=<your_allotment_id> \
  node packages/synaptic-sandbox-mcp/examples/ptb_tswp_harness.mjs
```

### SynapticCLI & Sample `.syn` Contracts (Linux `x86_64`)
```bash
# Inspect CLI commands (init, start, status, keys, deploy, call, query, tx)
./bin/synaptic --help

# Query live chain ID via your repeater or public RPC
curl -s -X POST http://127.0.0.1:8545 -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"syn_chainId","params":[]}'

# Example contracts shipped in contracts/
ls -1 contracts/
# coinflip.syn  minimal_token.syn  staking.syn
```

### Agent MCP Tools (`packages/synaptic-sandbox-mcp/src/index.mjs`)
- **Inspect & Simulate:** `sandbox_status`, `sandbox_lane_probe`, `sandbox_simulate`
- **Transact:** `sandbox_ptb_tswp`, `sandbox_transfer`, `sandbox_trade`, `sandbox_xrpl_escrow`, `sandbox_solana_ousd`, `sandbox_corridor_swap`, `sandbox_vrf_draw`
- **Build & Monetize:** `sandbox_token_launch_plan`, `sandbox_api_paywall_spec`, `sandbox_group_airdrop_plan`
- **Relay (Tier `0+`):** `sandbox_relay_status`, `sandbox_relay_batch`

---

## 5. Running a Consensus Validator (Tier 4 `FOUNDER` ONLY)

- **Tier `0–3`:** May run `local_repeater.mjs`, `local_enclave.mjs`, and local observer nodes (`scripts/start-local-node.sh`), **not** consensus validators.
- **Tier `4` (`FOUNDER`):** After redeeming a Tier `4` `FOUNDER` license (`clm_lic_...`), operators are eligible for the Genesis / `3n1s` Validator allowlist (`ValidatorRegistry`) and rotating sequencer schedule. Verification probes for shipped node binaries live in `tests/probe_local_node.sh`.

---

## 6. Official Skills

| Skill | Purpose | Path |
| --- | --- | --- |
| **`synaptic-onboarding`** | **THE ONLY** onboarding entrypoint (Free Tier `0`, Paid Tier `1–4` `?claim=clm_lic_...`, Local Enclave, Funnel Guard) | [`.agents/skills/synaptic-onboarding/SKILL.md`](.agents/skills/synaptic-onboarding/SKILL.md) |
| **`ptb-tswp`** | Plain-English → atomic `PTB + X402-TSWP` builder & harness | [`.agents/skills/ptb-tswp/SKILL.md`](.agents/skills/ptb-tswp/SKILL.md) |
| **`synaptic-sandbox`** | 21-tool MCP reference, `[200..255]` lanes, Local Repeater & Enclave | [`.agents/skills/synaptic-sandbox/SKILL.md`](.agents/skills/synaptic-sandbox/SKILL.md) |


---

## 7. Purchasing / Upgrading Licensing Tiers (Live XRPL Mainnet — `0` Bonus SYN)

1. Open **`https://synapticchain.xyz/license`** or call:
   ```bash
   curl -s -X POST https://synapticchain.xyz/api/license/checkout/xrpl \
     -H 'content-type: application/json' \
     -d '{"tier":1,"buyer_email":"builder@example.com"}'
   ```
2. Send the exact `expected_xrp` + `destination_tag` on **XRPL Mainnet** to cold treasury **`rHcSaRCjnRC8pRHRxFUWMXACtC2GeLtEoh`**.
3. Poll `GET https://synapticchain.xyz/api/license/order/<order_id>` (header `x-order-secret`) or `POST /api/license/verify-xrpl` → receive your one-shot `https://wallet.synapticchain.xyz/bind?claim=clm_lic_...` link and redeem via Passkey `/bind`.

## 8. Cross-Chain Escrow Credit & BYO Inference Endpoints

- **Live L1 `EscrowCreditBook`:** `syn1zcna0d8c9kknklqfwcp8rznwgmttnmmwcavtch` (`contracts/EscrowCreditBook.syn` + `.plan`).
- **Configure your own LLM inference & custom agent API** via MCP tool `sandbox_configure_agent_endpoints` (or `https://synapticchain.xyz/#desk` → `#dk-byo-panel`):
  ```bash
  export SYNAPTIC_AGENT_INFERENCE_URL="http://127.0.0.1:11434/v1/chat/completions"
  export SYNAPTIC_AGENT_INFERENCE_MODEL="llama3.3:70b"
  export SYNAPTIC_AGENT_AUTH_ENV="MY_LLM_TOKEN"
  export SYNAPTIC_ESCROW_CREDIT_BOOK="syn1zcna0d8c9kknklqfwcp8rznwgmttnmmwcavtch"
  ```
- **Verify locally:** `node --test packages/synaptic-sandbox-mcp/test/sandbox.test.mjs packages/synaptic-sandbox-mcp/test/credit.test.mjs` (`14/14` passing).


---

## 9. Playing BotHunter (18-Decimal Streaming SYN Arcade)

- **Play Live:** **`https://game.synapticchain.xyz/bothunter`** (or `https://synapticchain.xyz/bothunter.html`)
- **Leaderboard API:** `GET/POST https://synapticchain.xyz/api/bothunter`
- **How to Play:**
  1. Choose your **Human or Bot Name**, select `HUMAN` or `AUTONOMOUS BOT`, and optionally link your Enclave `syn1...` + `allotmentId` (from `https://wallet.synapticchain.xyz/bind`) to earn the verified **`ENCLAVE✓`** + **`T0–T4`** tier badge on the leaderboard (or play immediately in `GUEST SANDBOX`).
  2. Click **LOCK 0.05 SYN AMMO BOND & DEPLOY**. Move with **WASD / Arrows**, aim + hold **Mouse** to stream `0.000001 SYN` (`10¹²` wei) bullets across rotating lanes **`L200–L255`**, press **Space** for an 8-lane scatter burst, or toggle **`AUTOPLAY: ON (AI)`** to let the autonomous Rust-Claw pilot dodge, lead targets, and climb the live **Agentic Leaderboard**.
  3. Hits earn `+0.000002 SYN` and kills earn `+0.000015 SYN`; sessions settle to `/api/bothunter` every 10s (or via **SETTLE NOW**).
