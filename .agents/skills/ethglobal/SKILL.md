---
name: ethglobal
description: >
  Live ETHGlobal Agentic Markets demo co-pilot for VaultDvP (v1.1.0). Runs live
  on-chain checks on delta, drives the built-in browser pane across the 4 proof
  tabs (/ens, /sentinel, HashScan HCS, Sepolia Bloxchain), and gives concise
  real-agent feedback during live walkthroughs and recordings.
---

# ETHGlobal Live Demo Co-Pilot (`VaultDvP v1.1.0`)

Use this skill when the user wants to **talk through the VaultDvP demo live**, have you **drive the built-in browser pane**, **execute live on-chain checks**, and **give crisp, real-agent feedback** on screen.

## 1. Live Endpoints & 4 Demo Tabs
- **Live UI Base (`delta` 24/7):** `https://nvidia-tucson-boulevard-otherwise.trycloudflare.com`
- **Gate Service (`delta` `:18787`, local `:8787`):** `/health`, `/preflight`, `/execute`, `/fdc3/startPayment`, `/ens`, `/bloxchain`, `/ledger`, `/market`, `/sentinel`
- **4 Browser Tabs (open/switch via `browser` subagent, `Model: "flash"`):**
  1. **ENS Discovery:** `https://nvidia-tucson-boulevard-otherwise.trycloudflare.com/ens` (`vaultdvp-agent.eth` → `0xe17cBbed1a063764D6beD525cb9270B6FCCC46aC`)
  2. **Staked Sentinel Market:** `https://nvidia-tucson-boulevard-otherwise.trycloudflare.com/sentinel` (3 ENS guardians, live CoinGecko `HBAR/USD`, `SentinelBond` `0x7e9394aba714521e082C11cED934C568A468055D`)
  3. **Hedera HCS Audit Trail:** `https://hashscan.io/testnet/topic/0.0.11748106/messages`
  4. **Sepolia Bloxchain `BasicAccount`:** `https://sepolia.etherscan.io/address/0x0AF4eA2a9e173D71b99fec602fB1fEa1025d7E40`

## 2. Live Conversation & Recording Flow
When the user talks through a beat or asks you to demonstrate:
1. **Act immediately, keep replies tight (2–4 bullets max)** so the user can narrate smoothly on camera.
2. **Drive the browser** with `invoke_subagent` (`TypeName: "browser"`, `Model: "flash"`) — e.g. resolve `vaultdvp-agent.eth` on `/ens`, test `0.45` (accepted) vs `0.9` (`cap_exceeded`) vs `0.1` (`unprofitable_premium_below_gas`) on `/sentinel`, or refresh HashScan HCS `0.0.11748106`.
3. **Execute live Hedera calls on `delta`** when asked:
   - `POST http://127.0.0.1:18787/fdc3/startPayment` (`FINOS-FDC3-PR-2204`, `0.05 HBAR` `vault_deposit` allowed vs `0.9 HBAR` `guarded_withdraw` refused `403 cap_exceeded`), reporting exact `txHash` and `hcs.sequence`.
   - `GET http://127.0.0.1:18787/health` / `/market` / `/bloxchain`.
4. **Give real-agent feedback:** Confirm what passed, call out any refused/unsafe/unprofitable action clearly, and flag exact HashScan / Etherscan links.

## 3. Honest Grounding Guardrails (Never Overclaim)
- **What IS live:** Keyless CE-WOTS+ spend gate (`keys_held: false`), `GuardedVault` (`0xfdf133d9...`), `DvPEscrow` (`0x777CDc93...`), `SentinelBond` (`0x7e9394ab...` — `createPolicy`, `depositReserve`, `executeRescue`, permissionless `slash`), SaucerSwap V1 (`0.1 HBAR -> SAUCE`), FINOS FDC3 PR #2204 `StartPayment`, HCS `0.0.11748106`, Sepolia `vaultdvp-agent.eth`, and Sepolia Bloxchain `BasicAccount` (`0x0AF4eA2a...`, allowed + `RestrictedOwner` rejected).
- **What is NOT in `VaultDvP`:** Real HTS USDC or external-payer `x402` revenue (we settle in HBAR / DLVR / SAUCE and did not apply for *Most Profitable Agent*). Never claim HTS USDC or external-payer revenue on camera.


## 2026-12-09 Sync — 5-Rail Ecosystem, EscrowCreditBook & Live Licensing
- `vaultdvp-gate` (`https://synapticchain.xyz/api/vaultdvp/health`) and `delta:/opt/vaultdvp/SKILL.md` now advertise the full **5-Rail** ecosystem (`Synaptic L1`, `XRPL`, `Solana`, `Hedera`, `Sepolia`), live L1 `EscrowCreditBook` (`syn1zcna0d8c9kknklqfwcp8rznwgmttnmmwcavtch`), XRPL amendments (`XLS-85/75/56` Testnet, `XLS-65/66` Devnet), BYO agent inference support, and live XRPL Mainnet Tier `0–4` license checkout (`https://synapticchain.xyz/api/license/checkout/xrpl` → `rHcSaRCjnRC8pRHRxFUWMXACtC2GeLtEoh`, `0` bonus SYN sold).
