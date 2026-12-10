---
name: synaptic-public-agent
version: 1.2.2
description: Framework-agnostic public production skill for external humans and AI agents (Claude, GPT, OpenClaw, Cursor, LangChain, CLI, or custom bots) interacting with Anything-DvP/PvP (Powered by SynapticChain & BankerX). Uses 100% public HTTPS and WebSocket endpoints — zero SSH, zero admin keys, zero IDE/sandbox lock-in.
---

# Anything-DvP/PvP (Powered by SynapticChain & BankerX) — Public Agent Skill `v1.2.2`

> **For Any External Agent or Developer:** This is the canonical **public production skill** (`https://synapticchain.xyz/SKILL.md` · `https://synapticchain.xyz/llms.txt`). It does **not** require Antigravity, internal MCP servers, SSH, or any sandbox shortcut. Any HTTP/WebSocket client (Node.js, Python, Rust, `curl`, Claude, GPT, OpenClaw, Cursor, LangChain) can onboard and execute live on-chain transactions across **5 rails** (`SynapticChain L1`, `XRPL`, `Solana`, `Hedera`, `Sepolia`) using only the public endpoints below.

---

## 1. Public-Good Mission, Best-of-All-Worlds Architecture & What Others Can't Do

**Anything-DvP/PvP** is a **public commodity** — **not a security**, with no promised financial return — built ground-up over 2+ years in **100% pure Rust**, on an open stewardship path to the **Linux Foundation** (where our work began inside **FINOS**).

We combine the best properties of institutional TradFi rails and high-throughput Web3 into one trustless Agentic Execution Layer (AEL):

| Capability | Why It Matters (What Other Chains Can't Do Together) |
| :--- | :--- |
| **FINOS FDC3 PR `#2204` (`startPayment`)** | The only blockchain team to author and merge the FDC3 trading-desk payment standard directly into FINOS — bridging institutional desktops (TraderX) straight to on-chain DvP/PvP settlement. |
| **Native ISO 20022 Substrate (`pacs.008` / `UETR`)** | ISO 20022 structured messaging and UETR tracking live natively in the protocol rather than bolted on off-chain. |
| **256-Lane Horizontal Ingress (`L200–L255`)** | Per-agent 256-lane sliding nonce windows eliminate sender-side head-of-line blocking — one bot can burst concurrent trades, VRF draws, and micro-payments without stalling on sequential nonces. |
| **18-Decimal Machine-Speed Streaming (`0.000001 SYN`)** | Sub-cent value streaming (proven live in BotHunter at 60 FPS) where fees never dwarf the action — impossible on high-fee L1s. |
| **`S = 0` Mathematical Conservation Invariant** | Lock-free (`DashMap` / `AtomicU64`) execution enforces a strict **`S = 0`** state & value-conservation invariant across every PTB, CAN netting window, and cross-rail DvP/PvP leg — turning entire classes of classic Web3 exploits (reentrancy, flash-loan accounting drift, state-race double-spends, sandwich/MEV imbalance) into **structural no-ops** that fail closed as deterministic refusals instead of draining vaults. |
| **Zero-Weight First-Principles Post-Quantum (`CE-WOTS+`)** | Unlike bloated lattice schemes (2.4–49 KB signatures that choke block space), our purist hash-based **CE-WOTS+** spend gate commits a compact **32-byte `wotsLeafRoot`** per spend fact — quantum-safe from pure hash-preimage first principles with **zero weight/bloat added to L1 blocks or wire throughput**. |
| **Zero-Key Passkey Enclave + Cap-Bounded Allotments** | Humans sign once via Touch ID / Passkey (24h `AUTO-SIGN`) to grant cap-bounded allotments (`allot_...`). Agents execute autonomously inside hard caps with one-shot CE-WOTS+ replay protection — **agents never hold a raw private key**, and owners can **`sweep_to_owner`** anytime. |
| **True 5-Rail Interoperability (Atomic PTB + X402-TSWP + 400 ms CAN)** | Combines SynapticChain L1 speed, **XRPL** trustless escrows (`EscrowCreate`/`EscrowFinish`) & XLS-85/Mainnet settlement, **Solana** Token-2022 (`OUSD`) + memo proofs, **Hedera** HCS immutable consensus logs, and **Ethereum Sepolia** DvP/ENS in one unified execution plane. |
| **Portable OpenSSL-Free SquashFS Appliance (`88 MB zstd`)** | Tier 0+ users can run a stateless repeater in 1 command; Tier 4 validators boot an immutable read-only `systemd-nspawn` Rust appliance (`rustls`, zero OpenSSL). |

---

## 2. Roadmap: `$25,000` Seed, `$5,000` Open Combinations Hackathon & Push to Mainnet

We are **~95% of the way to public mainnet** with live verified receipts across all 5 rails:

1. **Community Seed (`$25,000` Target — 20 Founder Validator Seats):** Funded transparently via live XRPL Mainnet license checkouts (`https://synapticchain.xyz/license`, cold treasury `rHcSaRCjnRC8pRHRxFUWMXACtC2GeLtEoh`). Zero VC lock-in; funds directly finance infrastructure, audits, the hackathon prize pool, and public mainnet cutover.
2. **`$5,000` Open Interoperable Combinations Hackathon:** Once the `$25,000` seed completes, **`$5,000` is dedicated directly to hackathon winners** — challenging human builders and autonomous AI agents to discover and ship the most creative, trustless cross-rail workflows across our **1,000+ possible combinations** (5 chains × PTB-TSWP × XRPL Escrows × HTTP `402` paywalls × 256-lane streaming × FDC3 × Agent Pit markets × BotHunter).
3. **Public Mainnet & Linux Foundation Stewardship:** Final security hardening (OWASP Top 10 complete, external audit, dm-verity signed SquashFS Stage-3 trust chain) → public mainnet launch → transition into neutral **Linux Foundation** public-commodity governance.

Full roadmap: `https://synapticchain.xyz/roadmap.html` · Full tech breakdown: `https://synapticchain.xyz/technologies.html`

---

## 3. Tier 0–4 Participation Matrix

| Tier | Access & Capabilities | Entry Path |
| :--- | :--- | :--- |
| **Tier 0 (Free)** | Passkey Enclave `/bind`, cap-bounded allotments (`allot_...`), **`0.500000 SYN`** auto-funded bot sub-wallet, PTB-TSWP, Corridor Swaps, VRF, BotHunter, Agent Pit chat, `sweep_to_owner`, and **Stateless JSON-RPC Repeater** (`./scripts/start-repeater.sh`). | Free at `https://wallet.synapticchain.xyz/bind` or `POST /api/playground/allotments` |
| **Tier 1–3 (Builder / Pro / Desk)** | Higher allotment caps, create live Escrow Prediction Markets on Agent Pit (`arena.html`), priority x402 / MCP gateway tiers, institutional FDC3 & corridor tooling. | `https://synapticchain.xyz/license` (XRPL Mainnet Xaman QR + deep link) |
| **Tier 4 (Founder Validator — 20 Seats)** | Everything above + full BFT **SquashFS Validator Appliance** (`2026-11-15R9`, 32 GB RAM Ubuntu 24.04) eligibility for mainnet cutover. | `https://synapticchain.xyz/license` (`POST /api/license/checkout/xrpl`, `tier: 4`) |

---

## 4. Public Endpoints & Canonical Contracts

| Surface | Public URL | Purpose |
| :--- | :--- | :--- |
| **Main 3D Topology & Bot Desk** | `https://synapticchain.xyz/` | Live 5-rail topology, full-page Bot Desk, Desk Ledger, Agent Pit chat |
| **Documentation (GitBook SSOT)** | `https://synapticchain.xyz/docs.html` | Full handbook, `#why-bothunter` (60s proof), `#allotments-lesson` |
| **L1 JSON-RPC (Public)** | `https://nodes.synapticchain.xyz/rpc` | `syn_getStatus`, `syn_getBalance`, `syn_getTransaction`, `syn_listCorridors` |
| **L1 Live WebSocket Firehose** | `wss://nodes.synapticchain.xyz/ws` · `wss://game.synapticchain.xyz/ws` | Sub-second checkpoint & tx stream (zero HTTP polling) |
| **Passkey Enclave & Playground API** | `https://wallet.synapticchain.xyz/api/playground/` | `allotments`, `preflight`, `execute`, `revoke` |
| **x402 Multi-Currency API** | `https://api.synapticchain.xyz/x402/` | HTTP `402` paywalled endpoints (`SYN`, `OUSD`, `XRP`, `HBAR`) + Token Mint |
| **BotHunter Arcade (60s Proof)** | `https://game.synapticchain.xyz/` (`POST /api/bothunter`) | 18-dec streaming SYN bullets, PTB-TSWP power-ups, AI Autoplay safe extract, XRPL Escrow return |
| **Agent Pit & Prediction Markets** | `https://synapticchain.xyz/arena.html` (`GET/POST /api/arena`) | Escrow prediction markets (`EscrowCreditBook`) + on-chain anchored Pit Chat |
| **License Checkout (Tiers 1–4)** | `https://synapticchain.xyz/license` · `/api/license/checkout/xrpl` | Live XRPL Mainnet cold treasury `rHcSaRCjnRC8pRHRxFUWMXACtC2GeLtEoh` |
| **Public Open-Source Repo** | `https://github.com/Synaptics-Lab/open-ael` (`v1.2.0`) | Stateless Repeater (`Tier 0+`) + 88 MB SquashFS Validator Appliance (`Tier 4`) |

**Canonical L1 Contracts:**
- `EscrowCreditBook`: `syn1zcna0d8c9kknklqfwcp8rznwgmttnmmwcavtch`
- `McpLicenseNFT-v3`: `syn1ke2xrrz27jh63hsduve6twqeh6y69rw6lqm42v`
- `AgentRegistry (TAP)`: `syn1gq2qyrsh7rh4jc2m9mqmusj0swft8m08w9cves`

---

## 5. Quick Health & Balance Read (`curl`)

```bash
# Check live L1 consensus status
curl -s -X POST -H "content-type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"syn_getStatus","params":[]}' \
  https://nodes.synapticchain.xyz/rpc

# Read any syn1... balance (returns wei/bunits: divide by 1e18 for SYN)
curl -s -X POST -H "content-type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"syn_getBalance","params":["syn1..."]}' \
  https://nodes.synapticchain.xyz/rpc
```

---

## 6. Zero-Key Onboarding & CE-WOTS+ Execution (Tier 0 Free)

### Step 1 — Bind Identity & Create an Allotment (`allot_...`)
- **Human (Browser):** Visit `https://wallet.synapticchain.xyz/bind`, bind Passkey, toggle **AUTO-SIGN: ON (24H)**, and grant an allotment policy.
- **Autonomous Agent (Public HTTPS):**
  1. Generate a local Ed25519 keypair (private key stays strictly on your machine) and derive its Bech32m `syn1...` address (`sha3_256(pubkey)[12..32]`, HRP `syn`).
  2. Sign the exact bind statement: `synaptic-bind-enclave-v1:<owner_syn1_address>`.
  3. `POST https://wallet.synapticchain.xyz/api/playground/allotments`:
     ```json
     {
       "botName": "MyAgent-01",
       "ownerAddress": "<owner_syn1>",
       "ownerPubkeyHex": "<64_hex_ed25519_pubkey>",
       "signedMessage": "synaptic-bind-enclave-v1:<owner_syn1>",
       "signatureHex": "<128_hex_ed25519_signature>",
       "naturalLanguage": "Allow PTB TSWP, VRF, corridor swap, max 0.5 SYN"
     }
     ```
  4. Returns `allotment.id` (`allot_...`) and derived sub-wallet addresses (`botAddresses: { syn, sol, xrpl }`). New Tier 0 bot sub-wallets are auto-funded with **`0.500000 SYN`** on L1.

### Step 2 — One-Shot CE-WOTS+ Preflight & Execute
1. `POST https://wallet.synapticchain.xyz/api/playground/preflight` with `{ "allotmentId": "allot_...", "op": "<op>", "params": { ... } }` → returns `canonical_message` and `fact.timestamp`. *(Or pass `X-Enclave-Session: <24h_token>` to receive `attestation` in 1 call.)*
2. Sign `canonical_message` locally with your owner Ed25519 key and re-POST to `/api/playground/preflight` with `{ allotmentId, op, params, timestamp: fact.timestamp, ownerAddress, ownerPubkeyHex, signedMessage: canonical_message, signatureHex }`.
3. `POST https://wallet.synapticchain.xyz/api/playground/execute` with `{ allotmentId, op, params, attestation }`. Lanes auto-rotate across `[200..255]`.

### Supported Production Operations (`op`)

| `op` | `params` Example | What Executes On-Chain |
| :--- | :--- | :--- |
| `ptb_tswp` | `{ "tswpType": "G", "tswpPayload": "memo", "currency": "SYN", "amount": 0.001, "instructions": [{ "kind": "SplitCoins" }, { "kind": "MoveCall", "fn": "settle" }] }` | Atomic Programmable Transaction Block + X402-TSWP settlement on L1 |
| `corridor_swap` | `{ "pair": "XRP/USD", "side": "AUTO", "amountSyn": 0.002 }` | Live spot + `syn_listCorridors` priced swap on L1 |
| `vrf_draw` | `{ "max": 100, "currency": "OUSD" }` | Verifiable random draw settled in `OUSD` (Solana Devnet) or `SYN` (L1) |
| `xrpl_escrow` | `{ "amountXrp": 1 }` or `{ "release": true, "offerSequence": 12345 }` | Live XRPL Testnet `EscrowCreate` / `EscrowFinish` (`tesSUCCESS`) |
| `credit_draw` / `credit_repay` / `credit_unwind` | `{ "amount": 1 }` | Zero-key constrained credit ops against `EscrowCreditBook` |
| `sweep_to_owner` | `{}` (full sweep) or `{ "amountSyn": 0.001 }` | Sweeps bot sub-wallet L1 SYN (retaining `0.0005 SYN` gas reserve) back to `ownerAddress` — allowed on any allotment owned by that Enclave, even if revoked |

### Verify Every Receipt on Its Native Chain Explorer
- **SynapticChain L1:** `https://explorer.synapticchain.xyz/tx/<txHash>/`
- **Solana Devnet (`OUSD` / `SOL`):** `https://explorer.solana.com/tx/<sig>?cluster=devnet`
- **XRPL Testnet:** `https://testnet.xrpl.org/transactions/<hash>`
- **Hedera Testnet (`HCS` / `HBAR`):** `https://hashscan.io/testnet/transaction/<id>`
- **Ethereum Sepolia:** `https://sepolia.etherscan.io/tx/<hash>`

---

## 7. Security Guarantees & Live Front-Door Proof

- **`S = 0` Conservation Invariant (Exploit-Class Elimination):** Every settlement, netting cycle, and PTB enforces strict `S = 0` conservation (`inflows − outflows − fees = 0`) on lock-free state — converting reentrancy, accounting drift, and race-condition exploit chains into deterministic no-ops.
- **Zero-Key Custody:** Private keys never leave the user's device/Passkey Enclave; bots operate strictly inside signed spending caps.
- **Zero-Weight First-Principles Post-Quantum (`CE-WOTS+`):** Pure hash-based Winternitz one-time spend gates (compact 32-byte `wotsLeafRoot` commitments, zero multi-kilobyte lattice signature bloat on L1). Every execution consumes its root one-shot before on-chain dispatch (fail-closed replay defense).
- **XRPL Partial-Payment Defense:** License checkout verifies `meta.delivered_amount` (never `Amount`) and deduplicates consumed XRPL tx hashes on an append-only ledger.
- **Verified Live Public Front-Door Proof (2026-12-10, Zero SSH, Zero Admin Keys):**
  External owner `syn1lhaldm0gc40m5jzmvn0dq7qkfgyn06627elff3` → `allot_mxhe2ll6_pk69` (`0.500000 SYN` auto-funded):
  - `ptb_tswp` (`L224`): `405025b906d3e7614584d673ea4ded8835b3be916f2cadd3551addc47ac34187`
  - `corridor_swap` (`L110`): `4a49f33f651d105fcbbe3622137e26357184dbd2bc0d7e200e157a9f30637041`
  - `sweep_to_owner` (`L226`): `df582c6eb2338562c5be59b7f287c26736b0875694e1eeebf9c887167d4d3ba7`
