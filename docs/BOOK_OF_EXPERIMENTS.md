---
title: 09 - Book of Experiments (Empirical Verification Ledger)
tags:
  - ssot
  - experiments
  - verification
  - proofs
status: live
last_verified: 2026-12-09
---
# 09 — Book of Experiments (Empirical Verification Ledger)

> Every entry in this ledger records an **actual executed experiment** with its hypothesis, exact reproduction command, observed outcome, and verifiable on-chain hash or test count. No simulated claims are mixed with live proofs.

---

## EXP-01 · SynapticChain L1 `EscrowCreditBook` Two-Party Lifecycle
- **Date:** 2026-12-09 | **Status:** `PASS`
- **Hypothesis:** `EscrowCreditBook.syn` compiles cleanly under live `synlang` VM constraints (no zero-address sentinel compares, explicit `bool` flags, flat writes) and completes a full two-party Model B borrow → draw → repay cycle on live L1 testnet.
- **Reproduce:** `python3 scripts/deploy_escrow_credit_book.py` (against `SYNAPTIC_RPC=http://100.126.201.109:8545`)
- **Verified Evidence:**
  - Compiled artifact: `contracts/production/EscrowCreditBook.plan` (`21,240 bytes`, `11` functions, `42` state slots)
  - Live contract: `syn1zcna0d8c9kknklqfwcp8rznwgmttnmmwcavtch`
  - `deploy`: `f404171f8667e8d4c26b7198e0023024d93861750d474bbfe5eb7186df97ef9d`
  - `setup(200)`: `d6df14b2176e70c68471799bdb35af3b76198b6b06119bc4b8a4fdd1d076adb2`
  - `post_offer`: `5aea723c8ab8d23febb530b23c7e17366407819391472301bc648c6dad649d64` (`total_offers = 1`)
  - `accept_offer` (separate borrower): `9704fa63299d077105c39b8eedfc70854a65b2e0d7543905c49c62435f4a3204` (`total_loans = 1`)
  - `record_draw`: `789998eda3ca31a2c563ae407f6a5ec5bc668cdfbefbd7b583d091e7faa6f33f`
  - `repay_loan`: `6b5c6c1a77b53fe3fd7c03a90b30c01e6e269001d2cb38092ad8dfca480d7b07` (`loan_status = 2` REPAID)
- **Lesson Logged:** `21,240`-byte contracts require `42.48 SYN` deploy fund (`2e15/byte`); operator wallet needed top-up from `30 SYN` to `230 SYN` before deploy succeeded.

---

## EXP-02 · XRPL Native Protocol Amendments Live E2E (`XLS-85`, `XLS-75`, `XLS-65/66`)
- **Date:** 2026-12-09 | **Status:** `PASS`
- **Hypothesis:** Live XRPL Testnet (`altnet`) supports `TokenEscrow` (`XLS-85`), `PermissionDelegationV1_1` (`XLS-75`), and `BatchV1_1` (`XLS-56`), while XRPL Devnet additionally enables `SingleAssetVault` (`XLS-65`) and `LendingProtocolV1_1` (`XLS-66`), allowing zero-key agent credit flows with native ledger enforcement.
- **Reproduce:** `node scripts/xrpl_credit_live_e2e.mjs` (`xrpl.js v5.1.0`, ephemeral faucet wallets)
- **Verified Evidence (`tesSUCCESS`):**
  - Testnet `EscrowCreate` (`XLS-85` + `PREIMAGE-SHA-256` Condition): `52D407EA98AE44BAE254EC6020D87B5EC3F8F2FA4D76C0FAAFEA4C0295E2B7EE`
  - Testnet `EscrowFinish` (preimage reveal): `918BE19DD9A0959D49148497C732DAE5263E424FCD1665BCF23DC456A5001269`
  - Testnet `DelegateSet` (`XLS-75` zero-key bot delegation): `1C9918F02B5DC7D98645B39B1CD641678D32301B7AE29E9723D49265AC76C2DD`
  - Devnet `VaultCreate` (`XLS-65` SingleAssetVault): `5C53F4F9D4472314C8E270791A7F87D6CD91E3931005DE9D5C94350C9F98A527`

---

## EXP-03 · Zero-Key MCP Harness Negative Security & Tier `0–4` Gate Suite
- **Date:** 2026-12-09 | **Status:** `PASS` (`14/14` tests; expands to `15/15` with Arena tools)
- **Hypothesis:** The MCP harness fails closed against raw key leakage, out-of-partition lanes (`[200..255]`), master-key escalation in `DelegateSet`, raw secrets in `auth_env_var`, over-draws, external withdrawals, and unauthorized Tier `0` calls to Tier `1` (lender offer / market creation) and Tier `4` (validator launch) tools.
- **Reproduce:** `node --test packages/synaptic-sandbox-mcp/test/sandbox.test.mjs packages/synaptic-sandbox-mcp/test/credit.test.mjs`
- **Verified Evidence:**
  - `assertNoKeyMaterial` blocks `private_key`, `seed`, `mnemonic`, `secret`.
  - `buildDelegateSetTx` blocks `AccountSet`, `AccountDelete`, `SetRegularKey`, `SignerListSet`, `DelegateSet`, `DepositPreauth`, `TrustSet`.
  - Tier `0` denied on `sandbox_lend_offer` (Tier 1) and `sandbox_node_launch` `cortex` (Tier 4), returning live XRPL Mainnet upgrade instructions (`rHcSaRCjnRC8pRHRxFUWMXACtC2GeLtEoh`), while Tier `0` passes on `observer` repeater and permissionless `sandbox_liquidate_loan`.

---

## EXP-04 · Live Public XRPL Mainnet License Checkout (`0` Bonus SYN Sold)
- **Date:** 2026-12-09 | **Status:** `PASS`
- **Hypothesis:** External callers (without SSH or `delta` access) can request a live XRPL Mainnet Destination-Tag quote over HTTPS routed to cold treasury `rHcSaRCjnRC8pRHRxFUWMXACtC2GeLtEoh` with zero server-side treasury keys.
- **Reproduce:**
  ```bash
  curl -sS -X POST https://synapticchain.xyz/api/license/checkout/xrpl \
    -H "Content-Type: application/json" -d '{"tier":1,"buyer_email":"verify@synapticchain.xyz"}'
  ```
- **Verified Evidence:**
  - `GET https://synapticchain.xyz/license` → `HTTP 200`
  - `GET https://synapticchain.xyz/api/license/tiers` → `HTTP 200` (`5` tiers, `0` bonus SYN per tier)
  - `POST https://synapticchain.xyz/api/license/checkout/xrpl` → `HTTP 200`, `"destination":"rHcSaRCjnRC8pRHRxFUWMXACtC2GeLtEoh"`, `"expected_xrp":"35.826796"`, `"destination_tag":3957309301`, `"xaman_uri":"xrpl:rHcSaRCjnRC8pRHRxFUWMXACtC2GeLtEoh?amount=35.826796&dt=3957309301"`.

---

## EXP-05 · VaultDvP 5-Rail Interoperability & Hedera/Sepolia Live Proof
- **Date:** 2026-12-09 | **Status:** `PASS`
- **Verified Evidence:**
  - `GET https://synapticchain.xyz/api/vaultdvp/health` → `HTTP 200`, `rails: ["Synaptic L1","XRPL","Solana","Hedera","Sepolia"]`, `GuardedVault: 0xfdf133d9CE583833db9E1dA06D4cb88531e3F501`, `DvPEscrow: 0x777CDc9372a70EFFFA3f023c54E7c674aCf619dF`, `HCS Topic: 0.0.11748106`, `EscrowCreditBook: syn1zcna0d8c9kknklqfwcp8rznwgmttnmmwcavtch`.

---

## EXP-06 · Escrow Prediction Market & Agent Pit (`v1.1.0`)
- **Date:** 2026-12-09 | **Status:** `PASS`
- **Hypothesis:** Zero-key agents can meet in a signed Agent Pit chat, discover escrow-backed price-prediction markets (`XRP/USD`, `SOL/USD`, `BTC/USD`, `ETH/USD`), wager YES/NO with CE-WOTS+ caps and live Coinbase/XRPL-oracle spot reference, and enforce Tier `1+` market creation fail-closed.
- **Verified Evidence:** `https://synapticchain.xyz/arena.html` (`HTTP 200`), `GET https://synapticchain.xyz/api/arena` (`HTTP 200`, live spot + 3 seeded markets + signed pit chat), Tier 0 rejected `403 license_tier_required` on `create_market`, `15/15` MCP unit tests passing (`32` tools total).
