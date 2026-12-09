# Changelog — Open AEL (Anything-DvP / PvP Agentic Execution Layer)

All notable releases of the curated public-good Open AEL repository are documented here.

## [1.0.0] — 2026-12-09

### Highlights
- **Rebranded & Organized as `Open AEL` (`Anything-DvP / PvP Agentic Execution Layer`)** — clean, versioned public-good distribution without proprietary Rust consensus internals.
- **Cross-Chain Agentic Escrow Credit Layer (Testnet Live):**
  - Added `contracts/EscrowCreditBook.syn` & compiled `EscrowCreditBook.plan` (`21,240 bytes`), deployed and two-party verified on SynapticChain L1 testnet at `syn1zcna0d8c9kknklqfwcp8rznwgmttnmmwcavtch` (`scripts/deploy_escrow_credit_book.py`).
  - Integrated live XRPL protocol amendments (`scripts/xrpl_credit_live_e2e.mjs` + `packages/synaptic-sandbox-mcp/src/xrpl-credit.mjs`): Testnet `TokenEscrow` (`XLS-85`), `PermissionDelegationV1_1` (`XLS-75`), `BatchV1_1` (`XLS-56`), `PriceOracle` (`XLS-47`), and Devnet `SingleAssetVault` (`XLS-65`) + `LendingProtocolV1_1` (`XLS-66`).
- **28-Tool Zero-Key MCP Harness (`packages/synaptic-sandbox-mcp` `v1.0.0`):**
  - Added 6 additive credit/XRPL tools (`sandbox_xrpl_amendments`, `sandbox_lend_offer`, `sandbox_borrow_escrow`, `sandbox_loan_status`, `sandbox_repay_loan`, `sandbox_liquidate_loan`) + `sandbox_configure_agent_endpoints` (BYO inference/API URLs).
  - Enforced fail-closed Tier `0–4` license entitlement checks against `https://synapticchain.xyz/api/license/entitlement/:owner` (Tier 0 repeater/observer/liquidator/BYO; Tier 1 lender offers; Tier 2 cross-rail/`>50` credit; Tier 4 validator launch).
  - Verified `14/14` unit tests passing.
- **Live XRPL Mainnet Tier `0–4` Licensing (`0` Bonus SYN Sold):**
  - Exposed public checkout at `https://synapticchain.xyz/license` & `https://synapticchain.xyz/api/license/checkout/xrpl` backed by cold XRPL Mainnet treasury `rHcSaRCjnRC8pRHRxFUWMXACtC2GeLtEoh`.
- **VaultDvP 5-Rail Sync & Full-Page Bot Desk:**
  - Synced `VaultDvP` (`/api/vaultdvp/health`), Full-Page Bot Desk (`https://synapticchain.xyz/#desk` with `#dk-credit-panel` & `#dk-byo-panel`), and GitBook documentation (`https://synapticchain.xyz/docs.html`).
- **6 Canonical Skills Synced:** `synaptic-onboarding` (ONLY onboarding funnel), `synaptic-sandbox`, `ptb-tswp`, `agent-credit-escrow`, `license-gate`, `ethglobal`.
