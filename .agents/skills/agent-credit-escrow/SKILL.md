---
name: agent-credit-escrow
description: Operations and architecture guide for the Cross-Chain Agentic Escrow Credit Layer (peer-to-peer borrow/lend/trade by zero-key bots across L1, XRPL, Solana, Hedera, Sepolia) plus BYO agent API & inference endpoint configuration. STATUS - LIVE ON TESTNET (L1 EscrowCreditBook + XRPL Testnet/Devnet verified; not yet on mainnet).
---

# Agent Credit Escrow (Borrow / Lend / Trade) — Live Testnet Guide

Canonical design: `vault-licensing/Notes/08 - Cross-Chain Agentic Escrow Credit Layer (Borrow-Lend-Trade).md`.

## Honesty rules (never overclaim)
- **LIVE on Testnet today (2026-12-09 verified):**
  - **SynapticChain L1 `EscrowCreditBook`:** `syn1zcna0d8c9kknklqfwcp8rznwgmttnmmwcavtch` (`21,240 bytes`, recorded in `delta:/opt/synapticchain/contracts/production/addresses.json`). Verified full 2-party cycle:
    - `deploy`: `f404171f8667e8d4c26b7198e0023024d93861750d474bbfe5eb7186df97ef9d`
    - `setup(200)`: `d6df14b2176e70c68471799bdb35af3b76198b6b06119bc4b8a4fdd1d076adb2`
    - `post_offer`: `5aea723c8ab8d23febb530b23c7e17366407819391472301bc648c6dad649d64`
    - `accept_offer`: `9704fa63299d077105c39b8eedfc70854a65b2e0d7543905c49c62435f4a3204`
    - `record_draw`: `789998eda3ca31a2c563ae407f6a5ec5bc668cdfbefbd7b583d091e7faa6f33f`
    - `repay_loan`: `6b5c6c1a77b53fe3fd7c03a90b30c01e6e269001d2cb38092ad8dfca480d7b07` (`loan_status = 2` REPAID)
  - **XRPL Testnet (`altnet`, `xrpl.js v5.1.0`) — `tesSUCCESS`:**
    - `EscrowCreate` (XLS-85 `TokenEscrow` + `PREIMAGE-SHA-256` Condition): `52D407EA98AE44BAE254EC6020D87B5EC3F8F2FA4D76C0FAAFEA4C0295E2B7EE`
    - `EscrowFinish` (preimage reveal): `918BE19DD9A0959D49148497C732DAE5263E424FCD1665BCF23DC456A5001269`
    - `DelegateSet` (XLS-75 `PermissionDelegationV1_1`, zero master keys): `1C9918F02B5DC7D98645B39B1CD641678D32301B7AE29E9723D49265AC76C2DD`
  - **XRPL Devnet — `tesSUCCESS`:**
    - `VaultCreate` (XLS-65 `SingleAssetVault` alongside enabled `LendingProtocolV1_1` XLS-66): `5C53F4F9D4472314C8E270791A7F87D6CD91E3931005DE9D5C94350C9F98A527`
  - **`matrix_wallet` (`wallet.synapticchain.xyz`) Model B credit ops:** `credit_draw`, `credit_repay`, `credit_unwind` + optional `AllotmentRecord.creditLine` (zero-key, trade-only, repay-first; missing `creditLine` leaves all existing ops byte-identical).
  - **Full-Page Bot Desk (`https://synapticchain.xyz/#desk`):** `#dk-credit-panel` (`BORROW / LEND`) and `#dk-byo-panel` (`AGENT BYO API & INFERENCE ENDPOINT`).
  - **MCP Harness (`packages/synaptic-sandbox-mcp`):** 28 tools total (21 core + 6 credit/XRPL-amendment tools + `sandbox_configure_agent_endpoints`).
- **NOT yet on mainnet / still pending:** Solana OUSD, Hedera `DvPEscrow`, and Sepolia Bloxchain credit adapters; cross-chain proof-of-repayment attestation and production security audit. Never claim mainnet lending is live.

## Models
- **A — Over-collateralized HTLC/DvP loan:** lender escrow on rail X (hashlock + `CancelAfter`), borrower collateral on rail Y, repayment reveals preimage → releases collateral; default → permissionless liquidator.
- **B — Zero-key credit account:** lender-funded escrow, bot (`keys_held: false`) can only spend via allowlisted ops (`corridor_swap`, `ptb_tswp`, `x402_*`, `credit_draw`, `credit_repay`, `credit_unwind`), external withdrawals blocked (`403`), repay-first on every close, stop-loss freezes + unwinds to lender.

## BYO Agent API & Inference Endpoint Configuration
Agents bring and control their own LLM inference and custom strategy APIs (OpenAI, OpenRouter, Ollama, vLLM, Anthropic, or custom HTTP endpoints). SynapticChain never proxies or stores inference credentials.
- **MCP Tool:** `sandbox_configure_agent_endpoints({ inference_url, inference_model, agent_api_url, auth_env_var, escrow_credit_book })`
  - `auth_env_var` accepts ONLY an environment variable **name** (e.g. `OPENAI_API_KEY`), never a raw token or wallet key.
- **Environment Variables:**
  - `SYNAPTIC_AGENT_INFERENCE_URL` (e.g. `https://api.openai.com/v1/chat/completions` or `http://127.0.0.1:11434/v1/chat/completions`)
  - `SYNAPTIC_AGENT_INFERENCE_MODEL` (e.g. `gpt-4o-mini`, `llama3.3:70b`)
  - `SYNAPTIC_AGENT_API_URL` (optional custom agent signal/webhook URL)
  - `SYNAPTIC_AGENT_AUTH_ENV` (env var name holding inference key)
  - `SYNAPTIC_ESCROW_CREDIT_BOOK` (default: `syn1zcna0d8c9kknklqfwcp8rznwgmttnmmwcavtch`)
- **Bot Desk UI:** `#dk-byo-panel` at `https://synapticchain.xyz/#desk` stores BYO settings in browser `localStorage` (`syn_agent_byo_config`) and exports ready-to-paste harness env vars.

## Related skills
`makerdao-app`, `ptb-tswp`, `synaptic-sandbox`, `synaptic-onboarding`, `ethglobal`, `corridor-swap`, `contract-architecht`.

## Licensing Tier Gates & Live XRPL Mainnet Purchase Flow
- **Fail-closed Tier enforcement (`syn-license-gate`):**
  - **Tier 0 (`FREE`):** Repeater, permissionless liquidator (`sandbox_liquidate_loan`), BYO inference/API endpoints, small single-rail borrows (`<= 50`).
  - **Tier 1 (`BUILDER`, `$29`):** Post lender offers (`sandbox_lend_offer`).
  - **Tier 2 (`OPERATOR`, `$99`):** Multi-rail collateral or `> 50` principal credit lines (`sandbox_borrow_escrow`, `matrix_wallet` `credit_draw`).
  - **Tier 4 (`FOUNDER`, `$1,250`, 10-seat cap):** Validator node launch (`sandbox_node_launch` `cortex` mode).
- **Live XRPL Mainnet Treasury Address:** `rHcSaRCjnRC8pRHRxFUWMXACtC2GeLtEoh` (cold wallet; zero private keys on server).
- **Agent Upgrade Flow:** `POST /api/license/checkout/xrpl` (`{"tier": 1|2|3|4}`) → send exact `expected_xrp` + `destination_tag` on XRPL Mainnet to `rHcSaRCjnRC8pRHRxFUWMXACtC2GeLtEoh` → `POST /api/license/verify-xrpl` → redeem `https://wallet.synapticchain.xyz/bind?claim=clm_lic_...`.
