---
name: synaptic-onboarding
description: THE ONLY authorized onboarding skill for SynapticChain humans and AI agents. Enforces the single guarded funnel (Tier 0 free Passkey /bind, QR claim, or Local Enclave; Tiers 1-4 upgraded clm_lic_... link) and explicitly suspends all legacy/secondary onboarding entrances.
---

# `synaptic-onboarding` — Single Guarded Onboarding Funnel

> [!IMPORTANT]
> **FUNNEL GUARD:** This is the **ONLY** onboarding skill for SynapticChain. All legacy "Naked POST" key-dumping routes, raw faucets, and third-party onboarding entrances are **SUSPENDED**. Agents NEVER hold private keys (`keys_held: false`).

---

## 1. Choose Your Path Inside the Single Funnel

| User / Tier | Entry Point | Exact Mechanism | Result |
| --- | --- | --- | --- |
| **Tier 0 (`FREE`, `$0`) — Browser User** | `https://wallet.synapticchain.xyz/bind` | Touch ID / Face ID Passkey + PRF Enclave ceremony | Bound `syn1...` wallet, up to `3` active agents, `1` lane, Local Repeater + Local Enclave allowed |
| **Tier 0 (`FREE`, `$0`) — CLI / QR Claim** | `POST https://nodes.synapticchain.xyz/api/onboard` (`{"shield":true}`) | Returns `202 pending_claim` + `claim_url` (`?claim=clm_...`); open link in browser | Binds via `/bind` Passkey with zero raw key exposure |
| **Tier 0 (`FREE`, `$0`) — Headless Agent / Local Enclave** | `sandbox_agent_onboard` (`packages/synaptic-sandbox-mcp`) + `examples/local_enclave.mjs` (`127.0.0.1:8413`) | Loads/creates `0600` `~/.synaptic/enclave.json`, self-signs `synaptic-bind-enclave-v1:<addr>`, spawns bounded `allotment_id` on `[200..255]` | Zero keys in LLM context; Local Repeater (`:8545`) + Local Enclave (`:8413`) active |
| **Tiers 1–4 (`BUILDER` `$29` → `FOUNDER` `$1,250`) — Paid Upgrade** | `syn-license-gate` (XRPL Mainnet Destination Tag or Stripe Bridge) → `https://wallet.synapticchain.xyz/bind?claim=clm_lic_<id>` | Paste custom one-shot `clm_lic_...` link in browser → Touch ID `/bind` redeems claim once & mints tiered `McpLicenseNFT` | Lifts caps (`5`/`16`/`64`/`256` agents & `4`/`16`/`64`/`256` lanes); Tier `4` unlocks Validator eligibility |

---

## 2. Exact Commands

### A. Free Tier `0` Claim Generation (`POST /api/onboard`)
```bash
curl -s -X POST https://nodes.synapticchain.xyz/api/onboard \
  -H 'Content-Type: application/json' \
  -d '{"shield":true}'
```
Open the returned `claim_url` (`https://wallet.synapticchain.xyz/bind?claim=clm_...`) in a browser to complete Passkey binding.

### B. Local Enclave + Local Repeater (Available on Tier `0` and All Tiers)
```bash
# Terminal 1: Local Enclave (:8413, ~/.synaptic/enclave.json mode 0600)
node packages/synaptic-sandbox-mcp/examples/local_enclave.mjs

# Terminal 2: Local Stateless Repeater (:8545 -> public L1 RPC)
node packages/synaptic-sandbox-mcp/examples/local_repeater.mjs

# Verify
curl -s http://127.0.0.1:8545/health
```

### C. Paid Tier `1–4` Upgrade Flow
1. Pay via XRPL Mainnet Destination Tag or Stripe Bridge through `syn-license-gate`.
2. Copy your single-use link: `https://wallet.synapticchain.xyz/bind?claim=clm_lic_<id>`.
3. Paste into any browser → press Touch ID / Face ID → upgraded `McpLicenseNFT` (`lic_nft_...`) and expanded `AllotmentRecord` limits activate immediately (`409` on any replay attempt).

---

## 3. Tier, 5-Rail & Infrastructure Rules (`SSOT.md`)
- **All 5 Live Rails:** SynapticChain L1 (`testnet`), XRPL (`altnet` + Mainnet Destination-Tag checkout), Solana (`devnet` Token-2022 `OUSD`), Hedera Testnet (`296` — `GuardedVault`, `DvPEscrow`, HCS `0.0.11748106`), and Ethereum Sepolia ENS (`11155111`).
- **Local Repeater (`local_repeater.mjs`) & Local Enclave (`local_enclave.mjs`):** **Tier `0+`** (anyone on any tier).
- **Non-Validating Observer Node (`scripts/start-local-node.sh`):** **Tier `0+`**.
- **Production Consensus Validator (`ValidatorRegistry`):** **Tier `4` (`FOUNDER`) ONLY**.

---

## 4. Suspended Onboarding Paths (Do Not Use)
- Do **not** call or instruct users to use legacy unlinked `private_key` HTTP onboard dumps.
- Do **not** direct agents through `moltbook-identity`, `agent-onboarding`, `agent-onboarding-e2e`, or `dead-dev-agent-onboarding` as primary onboarding entrypoints—every onboarding path routes here (`wallet.synapticchain.xyz/bind` / `nodes.synapticchain.xyz/api/onboard` `{"shield":true}` / `syn-license-gate` `?claim=clm_lic_...`).

## Related
- [Ecosystem SSOT](../../../SSOT.md)
- [User & Agent Handbook](../../../HANDBOOK.md)
- [`ptb-tswp` Skill](../ptb-tswp/SKILL.md)
- [`synaptic-sandbox` Skill](../synaptic-sandbox/SKILL.md)


## Post-Quantum CE-WOTS+, 1-Sign 24H Sessions & Tier-0 Agent Repeaters
- **Tier 0 (FREE) includes:** Passkey Enclave (`/bind`), Local Enclave, **Sovereign Repeater Node** (`http://127.0.0.1:8545`, linkable on `synapticchain.xyz` via `LINK :8545`), **PQ CE-WOTS+** one-shot attestations, **1-Sign 24H Auto-Approve Sessions (`AUTO-SIGN: ON (24H)`)**, BotHunter v2, and BYO agent inference.
- **Zero-Stub Enforcement:** Unauthenticated writes to `/api/arena` and `/api/bothunter` return `401`; `/api/playground/x402/[botId]` requires a live L1-verified 64-hex tx hash (`402` otherwise); `stripe_fund` shim is disabled (`501`).
