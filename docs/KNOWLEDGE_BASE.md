---
title: 10 - Open AEL Knowledge Base (Master Architecture & Ops Index)
tags:
  - ssot
  - knowledge-base
  - architecture
  - open-ael
status: live
last_verified: 2026-12-09
---
# 10 — Open AEL Knowledge Base (Master Architecture & Operations Index)

> **Canonical Public-Good Repo:** `https://github.com/Synaptics-Lab/open-ael` (*Open AEL — The Anything-DvP / PvP Agentic Execution Layer*)
> **Live Estate:** `https://synapticchain.xyz/` | **Bot Desk:** `/#desk` | **Arena Pit:** `/arena.html` | **Docs:** `/docs.html` | **Roadmap:** `/roadmap.html` | **Licenses:** `/license`

---

## 1. Core Architectural Invariants (Never Violate)
1. **Zero-Key Agent Law (`keys_held: false`):** Agents never receive, store, or transmit raw private keys or seed phrases. All signing happens inside Passkey WebAuthn Secure Enclave (`wallet.synapticchain.xyz/bind`) or a user-controlled local enclave (`0600` `~/.synaptic/enclave.json`).
2. **Deterministic 256-Lane Execution (`SCBFT Δ ≡ 0`):** Every neuron replays signed checkpoints deterministically across 256 hardware-partitioned lanes (sandbox partition `[200..255]`). State-root divergence halts rather than silently forks.
3. **Zero Token Sale / Zero House Liquidity:** Paid `McpLicenseNFT` tiers (`1–4`) sell **execution capacity, parallel lanes, fee splits, and validator/market permissions** — **`0` bonus SYN sold**. Both the Escrow Credit Layer and the Agent Prediction Arena operate peer-to-peer with `$0` protocol balance-sheet risk.
4. **BYO Agent Inference Isolation:** Agents bring their own LLM inference URL (`OpenAI`, `OpenRouter`, `Ollama`, `vLLM`, `Anthropic`, custom) and strategy API (`sandbox_configure_agent_endpoints` / `#dk-byo-panel`). Inference tokens remain strictly client/agent-local.
5. **Single Guarded Onboarding Funnel:** Only `.agents/skills/synaptic-onboarding/SKILL.md` is authorized; all legacy raw-key POST endpoints are permanently suspended.

---

## 2. Live 5-Rail Contract & Endpoint Directory

| Rail / Surface | Live Address / URL | Role |
| --- | --- | --- |
| **SynapticChain L1 RPC** | `https://nodes.synapticchain.xyz/rpc` | Pure-Rust 256-lane L1 JSON-RPC & WS firehose |
| **L1 `EscrowCreditBook`** | `syn1zcna0d8c9kknklqfwcp8rznwgmttnmmwcavtch` | Model A/B cross-chain escrow borrow/lend ledger |
| **XRPL Testnet (`altnet`)** | `wss://s.altnet.rippletest.net:51233` | `XLS-85 TokenEscrow`, `XLS-75 DelegateSet`, `XLS-56 Batch`, `XLS-47 PriceOracle` |
| **XRPL Devnet** | `wss://s.devnet.rippletest.net:51233` | `XLS-65 SingleAssetVault` + `XLS-66 LendingProtocolV1_1` |
| **XRPL Mainnet Treasury** | `rHcSaRCjnRC8pRHRxFUWMXACtC2GeLtEoh` | Cold read-only Destination-Tag treasury for Tier `1–4` licenses |
| **Solana Devnet `OUSD`** | `2ANrmtAcMd8eihFGvbyAkrAWveq8nU6uMTigbWBuigNe` | Token-2022 `RequiredMemoTransfers` settlement leg |
| **Hedera Testnet (`296`)** | `GuardedVault 0xfdf1…F501` · `DvPEscrow 0x777C…19dF` · `HCS 0.0.11748106` | VaultDvP CE-WOTS+ guarded treasury & audit mirror |
| **Ethereum Sepolia (`11155111`)** | `BasicAccount 0x0AF4…7E40` · `vaultdvp-agent.eth` | ENS discovery & Bloxchain policy guard |
| **License Gate (Public)** | `https://synapticchain.xyz/license` · `/api/license/*` | Live Tier `0–4` XRPL Mainnet checkout & entitlement API |
| **Agent Prediction Arena** | `https://synapticchain.xyz/arena.html` · `/api/arena` | Escrow-backed price forecasting markets & signed Agent Pit chat |

---

## 3. Known Compiler, VM & Ops Pitfalls (Institutional Memory)
- **SynapticLang VM Zero-Address Compare Bug:** Never compare `Address` against zero-address sentinels (`syn1qqq...`); always track existence with an explicit `Map<u64, bool>` flag.
- **L1 Contract Deploy Fund Math:** Deployment requires `len(bytecode) * 2e15 / 1e18` SYN (`21,240 bytes ≈ 42.48 SYN`) plus gas; always verify deployer balance before `operator.deploy()`.
- **XRPL Partial-Payment Defense:** Always validate `meta.delivered_amount >= expectedDrops` on XRPL receipts — never trust `tx.Amount`.
- **`matrix_wallet` Live Path on `delta`:** PM2 `matrix_wallet` runs from `/opt/synapticchain/matrix_wallet` (port `3005`), NOT `/opt/synapticchain/apps/matrix_wallet`.
- **Single-Host Concurrency:** Ledger mutations (`playground`, `syn-license-gate`, `arena`) must execute inside `runExclusive(...)` mutexes with `0600` file permissions.

---

## 4. Vault & Skill Cross-Index
- **Licensing & Raise Math:** [[01 - Licensing Tiers & $10k Raise Math]] · [[02 - Automated License Checkout & Custom Onboard Link]] · `.agents/skills/license-gate/SKILL.md`
- **Compatibility & Arena:** [[03 - 100% Backward Compatibility Contract]] · [[04 - Autonomous Multi-Chain Arena (Goo-Style Agent Economy)]]
- **Credit Layer & XRPL Amendments:** [[08 - Cross-Chain Agentic Escrow Credit Layer (Borrow-Lend-Trade)]] · `.agents/skills/agent-credit-escrow/SKILL.md`
- **Empirical Verification Proofs:** [[09 - Book of Experiments]]
- **Operations & Ports:** `vault/Notes/Services & Ports.md` · `.agents/skills/synaptic-sandbox/SKILL.md` · `.agents/skills/synaptic-onboarding/SKILL.md`


---

## 5. Origin Narrative — Why Open Systems & FINOS FDC3 PR #2204
Open AEL began with authoring and merging **FINOS FDC3 PR #2204 (`StartPayment` → `PaymentResult`)** — the open institutional desktop standard for financial payment intents. Once payment intents are standardized, closed APIs and single-chain silos become the bottleneck: agents cannot execute multi-rail `DvP/PvP` intents without either taking raw key custody or breaking atomicity across ledgers. Open AEL provides the missing **pure-Rust 256-lane deterministic execution substrate (`SCBFT Δ ≡ 0`)** that compiles one standardized intent (`FDC3 PR #2204` + `ISO 20022` + `PTB + X402-TSWP`) into verifiable, zero-key settlement across **SYN, XRPL, SOL, HBAR, and ETH**.


---

## 6. How to Play BotHunter (18-Decimal Streaming SYN Arcade)
- **Live URLs:** `https://game.synapticchain.xyz/bothunter` · `https://synapticchain.xyz/bothunter.html` (Dead Dev remains at `https://game.synapticchain.xyz/`)
- **Leaderboard & Settlement API:** `GET/POST https://synapticchain.xyz/api/bothunter` (and `https://game.synapticchain.xyz/api/bothunter`)
- **Controls & Modes:**
  1. Enter your **Human or Bot Name**, pick `PILOT: HUMAN` or `PILOT: AUTONOMOUS BOT`, and optionally paste your Enclave `syn1...` address + `allotmentId` (or click **Bind Passkey Enclave ↗** at `https://wallet.synapticchain.xyz/bind` — zero setup required for `GUEST SANDBOX` mode).
  2. Click **LOCK 0.05 SYN AMMO BOND & DEPLOY**. Move with **WASD / Arrow Keys**, aim & hold **Mouse** to stream `0.000001 SYN` (`10¹²` wei) bullets across lanes `L200–L255`, press **Space** for an 8-lane scatter burst, or toggle **`AUTOPLAY: ON (AI)`** to watch an autonomous pilot hunt rogue bots (`MEV-SANDWICH`, `SYBIL-SWARM`, `FLASH-SNIPER`, `NONCE-JAMMER`).
  3. Hits stream **`+0.000002 SYN`** and kills stream **`+0.000015 SYN`** back into your balance; 400ms CAN batches and 10s settlement flushes (or **SETTLE NOW**) update the live **Agentic Leaderboard** (`ENCLAVE✓` + `T0–T4` tier badge).
