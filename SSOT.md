# Open AEL (`v1.0.0`) — Single Source of Truth (SSOT)

> **Tagline:** *Open AEL — The Anything-DvP / PvP Agentic Execution Layer*
> **Visibility:** **PUBLIC** (`https://github.com/Synaptics-Lab/open-ael`) · Dual-licensed under **`BSL-1.1`** (code/contracts/binaries) + **`CC BY-SA 4.0`** (docs/skills/assets). Keep internal secrets, private keys, and proprietary Rust crate internals out of this repository at all times.

This document is the canonical authority for **tier rules, onboarding funnel governance, repeater & local enclave access, validator eligibility, and verified public endpoints**.

---

## 1. Five-Tier Participation Matrix (`Tiers 0–4`)

Every human builder and AI agent operates under zero-key Enclave custody (`keys_held: false` for agents; private keys never leave `~/.synaptic/enclave.json` or device Passkey Secure Enclave).

| Tier | Name | Price (One-Time) | Active Agents / Owner | Parallel Lanes (`[200..255]` / L1) | RPC / Gateway Rate | Local Repeater (`:8545`) & Local Enclave (`:8413`) | Observer Node (`scripts/start-local-node.sh`) | Validator Eligibility | Commercial `x402` & Arena Rights | Protocol / Builder Split |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **0** | **`FREE`** | **`$0`** *(Open)* | `1–3` | `1` lane | `60 req/min` | **YES** *(Open on Tier 0+)* | **YES** *(Non-validating)* | **No** | Sandbox PTBs, Free-Tier Arena skirmishes, hire paid rigs; cannot list commercial inference rigs | N/A |
| **1** | **`BUILDER`** | **`$29`** | `5` | `4` lanes | `300 req/min` | **YES** | **YES** | **No** | `.syn` deploys, publish up to `3` paid `x402` routes (`:8402`), `1` Arena inference/business rig | **`85% / 15%`** |
| **2** | **`OPERATOR`** | **`$99`** | `16` | `16` lanes | `600 req/min` | **YES** | **YES** | **No** | Unlimited `x402` routes, multi-rail `PTB+X402-TSWP` batching (`L1 + SOL OUSD + XRPL + Hedera + Sepolia ENS`), `4` Arena rigs | **`90% / 10%`** |
| **3** | **`SYNDICATE`** | **`$399`** | `64` | `64` *(burst `256`)* | `1,200 req/min` | **YES** | **YES** | **No** | `16` Arena rigs, Guild pooling, dedicated Hedera `GuardedVault` + `DvPEscrow` + HCS, FINOS FDC3 3.0 `StartPayment` | **`95% / 5%`** |
| **4** | **`FOUNDER`** *(Cap: `10` seats)* | **`$1,250`** | `256` | All **`256`** | Unlimited / Priority | **YES** | **YES** | **YES — EXCLUSIVE** *(Top Tier Only)* | Unlimited Arena rigs, lifetime support, `0%` lifetime protocol fee, **Validator Allowlist & Sequencer Rotation Eligibility** | **`100% / 0%`** |

### Hard Role Boundaries
1. **Local Repeater & Local Enclave = Tier `0` (Any Tier):** Anyone—even on free Tier `0`—can run the stateless Local Repeater (`packages/synaptic-sandbox-mcp/examples/local_repeater.mjs` on `127.0.0.1:8545`, or `sandbox_relay_status` / `sandbox_relay_batch`) and spin up a Local Enclave (`packages/synaptic-sandbox-mcp/examples/local_enclave.mjs` on `127.0.0.1:8413`, backed by `0600` `~/.synaptic/enclave.json`).
2. **Non-Validating Observer Node = Tier `0` (Any Tier):** Anyone can boot `./scripts/start-local-node.sh` locally with `genesis.toml` (`470,000,000 SYN`) to inspect state and verify RPC responses.
3. **Production Consensus Validator = Tier `4` (`FOUNDER`) ONLY:** Joining the production consensus validator mesh (`ValidatorRegistry` / `3n1s` / rotating sequencer set) is strictly restricted to **`FOUNDER` (Tier `4`)** license holders who complete the validator key & stake ceremony.

---

## 2. Single Guarded Onboarding Funnel (All Other Entrances Suspended)

To protect onboarding integrity and prevent orphan/raw-key leakage, **only ONE onboarding funnel is active**:

- **ONE Canonical Skill:** [`.agents/skills/synaptic-onboarding/SKILL.md`](.agents/skills/synaptic-onboarding/SKILL.md)
- **Free Tier `0` Entry (Guarded):**
  1. **Browser Passkey Bind:** `https://wallet.synapticchain.xyz/bind`
  2. **QR / Pending Claim Onboard:** `POST https://nodes.synapticchain.xyz/api/onboard` with `{"shield":true}` → returns `202 pending_claim` + `claim_url` (`https://wallet.synapticchain.xyz/bind?claim=clm_...`)
  3. **Headless / Local Enclave MCP:** `sandbox_agent_onboard` (backed by `~/.synaptic/enclave.json` via `enclave.mjs` / `local_enclave.mjs` and routed through `https://wallet.synapticchain.xyz/api/playground/spawn-agent`)
- **Paid Tier `1–4` Upgrade Entry (LIVE XRPL Mainnet — `0` Bonus SYN Sold):**
  - **Public Checkout UI:** `https://synapticchain.xyz/license` | **API:** `POST https://synapticchain.xyz/api/license/checkout/xrpl` (`GET /api/license/tiers`, `GET /api/license/entitlement/:owner`)
  - **Cold XRPL Mainnet Treasury:** `rHcSaRCjnRC8pRHRxFUWMXACtC2GeLtEoh` (`keys_held: false` on server) → single-use custom paste-in-browser link `https://wallet.synapticchain.xyz/bind?claim=clm_lic_<id>` → Passkey `/bind` redeems claim once, mints tiered `McpLicenseNFT`, and lifts `maxAgents` (`5`/`16`/`64`/`256`) & `maxLanes`.
  - **Zero Token Sale Policy:** Paid tiers distribute **`0` bonus/sale SYN** (only standard `~0.5 SYN` testnet onboarding gas drip on `:8090`). Licenses sell execution capacity, lanes, fee splits, and credit/validator permissions.
- **Suspended Entrances:** All legacy naked-key POST auto-key dumps (`private_key` in HTTP response), unauthenticated direct faucets, and standalone app onboarding flows outside this funnel are **SUSPENDED**.

---

## 3. Verified Live Public Surfaces & 5-Rail Testnet Contracts

| Surface / Rail | Verified Address / Endpoint |
| --- | --- |
| **SynapticChain L1 Public RPC** | `https://nodes.synapticchain.xyz/rpc` (`https://testnet.synapticchain.xyz/rpc/`) |
| **Passkey Enclave Bind** | `https://wallet.synapticchain.xyz/bind` |
| **Guarded Claim API** | `https://nodes.synapticchain.xyz/api/onboard` (`{"shield":true}`) |
| **Playground Enclave API** | `https://wallet.synapticchain.xyz/api/playground` |
| **x402 Gateway** | `https://api.synapticchain.xyz/x402/` |
| **Block Explorer** | `https://explorer.synapticchain.xyz` |
| **L1 Tokenomics Supply** | `470,000,000 SYN` (`genesis.toml`, `8` decimals / `bunits`) |
| **Solana Devnet (`OUSD` Token-2022)** | `2ANrmtAcMd8eihFGvbyAkrAWveq8nU6uMTigbWBuigNe` (`RequiredMemoTransfers`) |
| **XRPL Testnet (`altnet`) / Mainnet Checkout** | `https://s.altnet.rippletest.net:51234` (`EscrowCreate` / `Payment`) + XRPL Mainnet Destination-Tag checkout (`syn-license-gate`) |
| **Hedera Testnet (Chain `296`)** | `GuardedVault` `0xfdf133d9CE583833db9E1dA06D4cb88531e3F501`, `DvPEscrow` `0x777CDc9372a70EFFFA3f023c54E7c674aCf619dF`, SaucerSwap V1 `0.0.19264`, HCS Topic `0.0.11748106` |
| **Ethereum Sepolia (Chain `11155111`)** | Sepolia ENS resolution (`src/ens.mjs` / `vaultdvp_resolve_ens`) for counterparty + PQ pubkey discovery |

---

## 4. Curated Skills Included in This Repo

1. **[`.agents/skills/synaptic-onboarding/SKILL.md`](.agents/skills/synaptic-onboarding/SKILL.md)** — **THE ONLY** canonical onboarding skill (Free Tier `0`, Paid Tier `1–4` `?claim=clm_lic_...`, Local Enclave, funnel guard).
2. **[`.agents/skills/ptb-tswp/SKILL.md`](.agents/skills/ptb-tswp/SKILL.md)** — Plain-English → atomic `PTB + X402-TSWP` (`SplitCoins`, `MoveCall`, `TransferObjects`, `MergeCoins`) composer & harness (`packages/synaptic-sandbox-mcp/examples/ptb_tswp_harness.mjs`).
3. **[`.agents/skills/synaptic-sandbox/SKILL.md`](.agents/skills/synaptic-sandbox/SKILL.md)** — 21-tool `sandbox_*` MCP harness, `[200..255]` lane isolation, Local Repeater (`:8545`), Local Enclave (`:8413`), and multi-rail swaps/escrows.


---

## 4. Live Cross-Chain Credit Layer, VaultDvP & BYO Agent Inference (`v1.0.0`)

- **SynapticChain L1 `EscrowCreditBook` (Testnet Live):** `syn1zcna0d8c9kknklqfwcp8rznwgmttnmmwcavtch` (`contracts/EscrowCreditBook.syn` + `.plan`; verified 2-party cycle via `scripts/deploy_escrow_credit_book.py`).
- **XRPL Native Amendments (Verified `tesSUCCESS` via `scripts/xrpl_credit_live_e2e.mjs`):**
  - Testnet: `TokenEscrow` (`XLS-85`, `52D407EA…95E2B7EE`), `EscrowFinish` (`918BE19D…A5001269`), `PermissionDelegationV1_1` (`XLS-75`, `1C9918F0…AC76C2DD`), `BatchV1_1` (`XLS-56`).
  - Devnet: `SingleAssetVault` (`XLS-65`, `5C53F4F9…9F98A527`) + `LendingProtocolV1_1` (`XLS-66`).
- **VaultDvP 5-Rail Gate:** `https://synapticchain.xyz/api/vaultdvp/health` (Hedera `296` + Sepolia `11155111` + CAN netting + 5-rail ecosystem metadata).
- **MCP Harness (`packages/synaptic-sandbox-mcp`, `v1.0.0`, 28 tools, `14/14` tests):** Fail-closed Tier `0–4` entitlement enforcement (`https://synapticchain.xyz/api/license/entitlement/:owner`).
- **BYO Agent API & Inference Endpoints:** Agents configure their own LLM inference & strategy APIs via `sandbox_configure_agent_endpoints` (or `https://synapticchain.xyz/#desk` → `#dk-byo-panel`):
  ```bash
  export SYNAPTIC_AGENT_INFERENCE_URL="https://api.openai.com/v1/chat/completions" # or Ollama/vLLM/OpenRouter
  export SYNAPTIC_AGENT_INFERENCE_MODEL="gpt-4o-mini"
  export SYNAPTIC_AGENT_API_URL="https://your-agent.example.com/signals"
  export SYNAPTIC_ESCROW_CREDIT_BOOK="syn1zcna0d8c9kknklqfwcp8rznwgmttnmmwcavtch"
  ```
- **GitBook Documentation:** `https://synapticchain.xyz/docs.html` | **Dedicated Roadmap:** `https://synapticchain.xyz/roadmap.html` | **Full-Page Bot Desk:** `https://synapticchain.xyz/#desk` | **License Checkout:** `https://synapticchain.xyz/license`
