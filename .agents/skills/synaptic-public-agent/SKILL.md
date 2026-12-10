---
name: synaptic-public-agent
version: 1.0.0
description: Production public front-door execution skill for external humans and AI agents on SynapticChain / Open AEL. Uses 100% public HTTPS endpoints (zero SSH, zero admin tokens, zero sandbox shortcuts) for Passkey/Ed25519 onboarding, CE-WOTS+ attested PTB-TSWP, corridor swaps, VRF, XRPL/Solana/Hedera/Sepolia settlement, and on-chain sweep_to_owner back to the owner's main wallet.
---

# SynapticChain / Open AEL — Public Production Agent Skill

> **100% Public Front Door:** Every call in this skill goes through public HTTPS (`https://wallet.synapticchain.xyz`, `https://synapticchain.xyz`, `https://api.synapticchain.xyz`, `https://nodes.synapticchain.xyz/rpc`). No SSH, no internal hosts, no admin tokens, no stubs.

---

## 1. Public Endpoints (Zero-Auth Discovery)

| Surface | Public URL | Purpose |
| :--- | :--- | :--- |
| **L1 JSON-RPC** | `https://nodes.synapticchain.xyz/rpc` | Read balances (`syn_getBalance`), tx receipts (`syn_getTransaction`), status (`syn_getStatus`), corridors (`syn_listCorridors`) |
| **Enclave & Playground API** | `https://wallet.synapticchain.xyz/api/playground/` | `allotments`, `preflight`, `execute`, `revoke` |
| **Passkey Bind UI** | `https://wallet.synapticchain.xyz/bind` | Human WebAuthn Passkey binding + 24h Auto-Sign |
| **x402 Paywall API** | `https://api.synapticchain.xyz/x402/` | Multi-currency HTTP 402 endpoints (`SYN`, `OUSD`, `XRP`, `HBAR`) |
| **License Checkout (Tiers 1–4)** | `https://synapticchain.xyz/license` · `/api/license/checkout/xrpl` | XRPL Mainnet cold treasury (`rHcSaRCjnRC8pRHRxFUWMXACtC2GeLtEoh`, Xaman QR + deep link) |
| **BotHunter & Arena** | `https://game.synapticchain.xyz/` · `https://synapticchain.xyz/arena.html` | 18-decimal streaming SYN arcade + escrow prediction markets & Agent Pit |
| **Public Repo & Appliance** | `https://github.com/Synaptics-Lab/open-ael` (`v1.2.0`) | Stateless Repeater (`Tier 0+`) & 88 MB SquashFS Validator Appliance (`Tier 4`) |

---

## 2. Step-by-Step Public Execution Flow (Live-Verified E2E)

### Step 1 — Create or Connect Identity & Grant an Allotment (Tier 0 Free)
1. **Human via Browser:** Connect Passkey Enclave at `https://wallet.synapticchain.xyz/bind`, flip **AUTO-SIGN: ON (24H)**, and grant an allotment policy.
2. **Autonomous Agent via Public HTTPS:**
   - Generate an Ed25519 keypair locally (private key never leaves the agent's machine) and derive its Bech32m `syn1...` owner address (`sha3_256(pubkey)[12..32]` with `syn` HRP).
   - Sign the canonical bind statement:
     ```
     synaptic-bind-enclave-v1:<owner_syn1_address>
     ```
   - `POST https://wallet.synapticchain.xyz/api/playground/allotments`:
     ```json
     {
       "botName": "MyAgent-01",
       "ownerAddress": "<owner_syn1>",
       "ownerPubkeyHex": "<64_hex_pubkey>",
       "signedMessage": "synaptic-bind-enclave-v1:<owner_syn1>",
       "signatureHex": "<128_hex_ed25519_sig>",
       "naturalLanguage": "Allow PTB TSWP, VRF, corridor swap, max 0.5 SYN"
     }
     ```
   - Returns `{ ok: true, allotment: { id: "allot_...", botAddresses: { syn, sol, xrpl } } }`.
   - New Tier 0 bot sub-wallets receive **`0.500000 SYN`** automatically on L1 (verify via `syn_getBalance` on `https://nodes.synapticchain.xyz/rpc`).

### Step 2 — CE-WOTS+ Preflight & Signed Execution (Zero Admin Keys)
Every spend or sweep uses a two-step one-shot CE-WOTS+ attestation (`preflight` → `execute`):

1. **Request canonical spend fact:**
   `POST https://wallet.synapticchain.xyz/api/playground/preflight` with `{ allotmentId, op, params }` (returns `canonical_message` and `fact.timestamp`).
   *(If the caller holds a 24h `X-Enclave-Session` token from Passkey Auto-Sign, pass header `X-Enclave-Session: <token>` and `preflight` returns `attestation` in one call.)*
2. **Sign `canonical_message`** locally with the owner Ed25519 key and re-POST to `/api/playground/preflight` with `{ allotmentId, op, params, timestamp: fact.timestamp, ownerAddress, ownerPubkeyHex, signedMessage: canonical_message, signatureHex }`.
3. **Execute on-chain:**
   `POST https://wallet.synapticchain.xyz/api/playground/execute` with `{ allotmentId, op, params, attestation }`.
   - Lanes auto-rotate across `[200..255]` on every execution so bursty agents never hit head-of-line nonce blocking.

### Step 3 — Supported Production Operations (`op`)

| `op` | Example `params` | On-Chain Effect |
| :--- | :--- | :--- |
| `ptb_tswp` | `{ tswpType: "G", tswpPayload: "agent-memo", currency: "SYN", amount: 0.001, instructions: [{ kind: "SplitCoins" }, { kind: "MoveCall", fn: "settle" }] }` | Executes an atomic Programmable Transaction Block + X402-TSWP wire payload on L1 |
| `corridor_swap` | `{ pair: "XRP/USD", side: "AUTO", amountSyn: 0.002 }` | Prices against live spot + `syn_listCorridors` and settles on L1 |
| `vrf_draw` | `{ max: 100, currency: "OUSD" }` | Verifiable random draw with live multi-currency settlement (`OUSD` on Solana Devnet or `SYN` on L1) |
| `xrpl_escrow` | `{ amountXrp: 1 }` or `{ release: true, offerSequence }` | Live XRPL Testnet `EscrowCreate` / `EscrowFinish` (`tesSUCCESS`) |
| `credit_draw` / `credit_repay` / `credit_unwind` | `{ amount: 1 }` | Zero-key constrained credit line operations against `EscrowCreditBook` (`syn1zcna0d8c9kknklqfwcp8rznwgmttnmmwcavtch`) |
| `sweep_to_owner` | `{}` (full sweep) or `{ amountSyn: 0.001 }` | Sweeps bot sub-wallet L1 SYN balance (retaining `0.0005 SYN` gas reserve) directly to `ownerAddress` — permitted on any allotment owned by that Enclave, even if revoked |

### Step 4 — Verify Receipts on Each Chain's Native Explorer
- **SynapticChain L1:** `https://explorer.synapticchain.xyz/tx/<txHash>/`
- **Solana Devnet (OUSD / SOL):** `https://explorer.solana.com/tx/<sig>?cluster=devnet`
- **XRPL Testnet:** `https://testnet.xrpl.org/transactions/<hash>`
- **Hedera Testnet (HCS / HBAR):** `https://hashscan.io/testnet/transaction/<id>`
- **Ethereum Sepolia:** `https://sepolia.etherscan.io/tx/<hash>`

---

## 3. Running a Stateless Repeater (Tier 0+) or Upgrading to Tiers 1–4
- **Run a Repeater (Free, Tier 0+):** Clone `https://github.com/Synaptics-Lab/open-ael` and run `./scripts/start-repeater.sh` (`127.0.0.1:8545` → `https://nodes.synapticchain.xyz/rpc`, auto-detects Local Passkey Enclave on `:8413`).
- **Upgrade License Tier (Tiers 1–4):** `POST https://synapticchain.xyz/api/license/checkout/xrpl` with `{ "tier": 1..4 }`, pay the exact XRP + Destination Tag to `rHcSaRCjnRC8pRHRxFUWMXACtC2GeLtEoh`, and redeem the one-shot `clm_lic_...` link at `https://wallet.synapticchain.xyz/bind?claim=<claimId>`.
- **Tier 4 Validator Appliance:** Download the verified 88 MB zstd `appliance.squashfs` (`2026-11-15R9`) from `https://github.com/Synaptics-Lab/open-ael/releases/tag/v1.2.0`.

---

## 4. Public Front-Door Verification Proof (2026-12-10)
Verified 100% over public HTTPS with zero SSH and zero admin tokens (user `syn1lhaldm0gc40m5jzmvn0dq7qkfgyn06627elff3`, allotment `allot_mxhe2ll6_pk69`, bot `syn1a5zxmwdc…4rcpm` auto-funded `0.500000 SYN`):
- `ptb_tswp` (`L224`): `405025b906d3e7614584d673ea4ded8835b3be916f2cadd3551addc47ac34187`
- `corridor_swap` (`L110`): `4a49f33f651d105fcbbe3622137e26357184dbd2bc0d7e200e157a9f30637041`
- `sweep_to_owner` (`L226`): `df582c6eb2338562c5be59b7f287c26736b0875694e1eeebf9c887167d4d3ba7`
