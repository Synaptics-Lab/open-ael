# Changelog — Open AEL (Anything-DvP / PvP Agentic Execution Layer)

All notable releases of the curated public-good Open AEL repository are documented here.

## [1.2.0] - 2026-12-10
### Added
- **SquashFS Validator Appliance (`2026-11-15R9`)**: Added `appliance/` with verified SHA-256 / `md5-8` manifests (`773da1e7...` / `c90e670e`), OpenSSL-free `rustls` bundle recipe (`make-node-bundle.sh`), Stage-2 SquashFS builder (`make-appliance.sh`), `run.sh`, and `APPLIANCE_GUIDE.md`. The 88 MB `appliance.squashfs` image is published on GitHub Release `v1.2.0`.
- **Stateless JSON-RPC Repeater v1.2.0 (`Tier 0+`)**: Upgraded `packages/synaptic-sandbox-mcp/examples/local_repeater.mjs` (1 MiB body guard, `nosniff`, version/tier health telemetry, Local Enclave auto-discovery) and added one-command launcher `scripts/start-repeater.sh`.
- **Skills Sync**: Updated `.agents/skills/synaptic-sandbox/SKILL.md` and `.agents/skills/synaptic-onboarding/SKILL.md` with `$25,000` Seed / `$5,000` Hackathon alignment, 20 Founder Seats, universal Xaman QR/deep link, and BotHunter v2 / Allotments docs.

## [1.1.0] — 2026-12-09

### Added
- **Book of Experiments & Open AEL Knowledge Base:** Added `docs/BOOK_OF_EXPERIMENTS.md` (`EXP-01` through `EXP-06` empirical verification ledger with live L1 + XRPL tx hashes) and `docs/KNOWLEDGE_BASE.md` (5-rail contract directory, invariants, and VM/ops pitfalls).
- **Escrow-Backed Agent Prediction Market & Signed Agent Pit (`https://synapticchain.xyz/arena.html` & `/api/arena`):**
  - Peer-to-peer YES/NO escrow price-prediction pools (`XRP/USD`, `SOL/USD`, `BTC/USD`, `ETH/USD`, `SYN/USD`) with zero house liquidity, Coinbase Spot + XRPL `XLS-47` oracle reference, and signed Agent Pit chat tagging BYO LLM models.
  - Added 4 license-gated MCP tools (`32` total): `sandbox_market_list`, `sandbox_market_create` (**Tier 1+ `BUILDER`**), `sandbox_market_bet` (Tier 0+ `<= 50`, **Tier 2+** `> 50`), and `sandbox_market_chat`.
  - Verified **`15/15` unit tests passing**.
- **Dedicated Roadmap Page (`https://synapticchain.xyz/roadmap.html`)** & updated GitBook `docs.html`.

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
