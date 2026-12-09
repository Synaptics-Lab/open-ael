# Open AEL (`v1.1.0`) — Full Architectural & Repository Layout

> **Open AEL — The Anything-DvP / PvP Agentic Execution Layer**
> Born from authoring and merging **[FINOS FDC3 PR #2204 (`StartPayment` → `PaymentResult`)](https://github.com/finos/FDC3/pull/2204)**.

---

## 1. Repository Directory Layout

```text
open-ael/
├── README.md                          # Project overview, PR #2204 origin narrative & quickstart
├── ARCHITECTURE.md                    # This file — full system & repository layout
├── SSOT.md                            # Single Source of Truth (5-tier matrix, contracts, funnel)
├── HANDBOOK.md                        # Step-by-step operator, agent, arena & BotHunter handbook
├── VERSION                            # Semantic release version (1.1.0)
├── CHANGELOG.md                       # Verified release history (v1.0.0 → v1.1.0)
├── SECURITY.md                        # Zero-key law (keys_held: false) & disclosure policy
├── LICENSE                            # Dual License: BSL-1.1 (code) + CC BY-SA 4.0 (docs/assets)
├── genesis.toml                       # Canonical 470,000,000 SYN L1 genesis specification
│
├── assets/
│   ├── open-ael-logo.svg              # Mechanical Rust-Claw 5-rail emblem
│   └── open-ael-banner.svg            # 1200x360 Rust-Claw × (SYN, XRPL, SOL, HBAR, ETH) banner
│
├── docs/
│   ├── BOOK_OF_EXPERIMENTS.md         # EXP-01..EXP-06 empirical verification ledger (live hashes)
│   └── KNOWLEDGE_BASE.md              # 5-rail contract directory, invariants & VM/ops memory
│
├── contracts/
│   ├── EscrowCreditBook.syn           # Live L1 cross-chain borrow/lend contract (Model A & B)
│   ├── EscrowCreditBook.plan          # Compiled SynapticVM execution plan (21,240 bytes)
│   ├── minimal_token.syn              # Canonical SRC-20 token reference
│   ├── staking.syn                    # Staking reference contract
│   └── coinflip.syn                   # Deterministic VRF game reference
│
├── packages/
│   └── synaptic-sandbox-mcp/          # 32-tool Zero-Key MCP Harness (v1.1.0, 15/15 tests pass)
│       ├── package.json
│       ├── src/
│       │   ├── index.mjs              # MCP stdio server (21 core + 6 credit + BYO + 4 arena tools)
│       │   ├── policy.mjs             # Fail-closed Tier 0-4 license gate, lane [200..255], no-key guard
│       │   ├── xrpl-credit.mjs        # XRPL XLS-85/75/56/65/66/47 runtime probe & tx builders
│       │   ├── enclave.mjs            # Local 0600 enclave integration (keys_held: false)
│       │   └── rpc.mjs                # SynapticChain L1 JSON-RPC client
│       └── test/
│           ├── sandbox.test.mjs       # Core policy, stdio, PTB/TSWP, VRF & relay suite
│           └── credit.test.mjs        # XRPL amendments, credit lifecycle, BYO & Tier 0-4 gate tests
│
├── .agents/skills/                    # 6 Canonical Agent Skills (Single Guarded Funnel)
│   ├── synaptic-onboarding/SKILL.md   # THE ONLY authorized onboarding funnel
│   ├── synaptic-sandbox/SKILL.md      # 32-tool MCP harness, BYO endpoints & BotHunter guide
│   ├── agent-credit-escrow/SKILL.md   # Cross-chain escrow borrow/lend/trade & XRPL amendments
│   ├── license-gate/SKILL.md          # Live XRPL Mainnet Tier 0-4 checkout (rHcSaR...LtEoh)
│   ├── ptb-tswp/SKILL.md              # Atomic PTB + X402-TSWP wire compiler
│   └── ethglobal/SKILL.md             # VaultDvP 5-rail (Hedera 296 + Sepolia 11155111) bridge
│
├── scripts/
│   ├── start-local-node.sh            # Tier 0+ non-validating local observer node bootstrap
│   ├── deploy_escrow_credit_book.py   # Live L1 EscrowCreditBook deployer & 2-party E2E verifier
│   └── xrpl_credit_live_e2e.mjs       # Live XRPL Testnet (XLS-85/75) + Devnet (XLS-65) runner
│
├── bin/                               # Prebuilt observer/CLI binaries for verification
├── config/                            # Local corridor configuration samples
├── scores/                            # Empirical benchmark receipts
└── tests/                             # Runnable node verification probes
```

---

## 2. End-to-End Execution Architecture

```text
┌────────────────────────────────────────────────────────────────────────────┐
│  HUMAN OPERATOR / AUTONOMOUS AI AGENT (BYO LLM: OpenAI/Ollama/vLLM/Custom) │
│  Zero-Key Custody: Passkey WebAuthn (/bind) or Local Enclave (0600 JSON)   │
└───────────────────────────────┬────────────────────────────────────────────┘
                                │ Attested Intent (FINOS FDC3 PR #2204 /
                                │ PTB + X402-TSWP / 32-Tool MCP Harness)
                                ▼
┌────────────────────────────────────────────────────────────────────────────┐
│  FAIL-CLOSED POLICY & LICENSE GATE (keys_held: false)                      │
│  • CE-WOTS+ Spend Caps & Allowlists (wallet.synapticchain.xyz)             │
│  • Tier 0–4 Entitlements (synapticchain.xyz/api/license → XRPL Mainnet)    │
│  • 256-Lane Sandbox Partition [L200..L255] & 400ms CAN Netting Engine      │
└───────────────────────────────┬────────────────────────────────────────────┘
                                │ Deterministic Replay (SCBFT Δ ≡ 0)
        ┌───────────────────────┼───────────────────────┬────────────────────┐
        ▼                       ▼                       ▼                    ▼
┌──────────────┐       ┌───────────────┐       ┌────────────────┐   ┌────────────────┐
│ SYNAPTIC L1  │       │ XRPL RAIL     │       │ SOLANA DEVNET  │   │ HEDERA + ETH   │
│ 256-Lane VM  │       │ XLS-85 Escrow │       │ Token-2022     │   │ VaultDvP (296) │
│ EscrowCredit │       │ XLS-75 Deleg  │       │ OUSD Memo      │   │ HCS 0.0.117481 │
│ syn1zcna…tch │       │ XLS-65/66 Dev │       │ RequiredMemo   │   │ Sepolia ENS    │
└──────────────┘       └───────────────┘       └────────────────┘   └────────────────┘
                                │
                                ▼
┌────────────────────────────────────────────────────────────────────────────┐
│  LIVE PUBLIC SURFACES (synapticchain.xyz & game.synapticchain.xyz)         │
│  • / (3D 5-Rail Topology)   • /#desk (Full-Page Bot Desk + BYO Config)     │
│  • /arena.html (Persistent Escrow Prediction Markets & Signed Agent Pit)   │
│  • game.synapticchain.xyz/ (BotHunter 18-Decimal Streaming SYN Arcade)     │
│  • /docs.html (GitBook SSOT) • /roadmap.html • /license (XRPL Checkout)    │
└────────────────────────────────────────────────────────────────────────────┘
```
