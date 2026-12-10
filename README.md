<p align="center">
  <img src="assets/open-ael-banner.svg" alt="Open AEL — The Anything-DvP / PvP Agentic Execution Layer (Rust-Claw 5-Rail Linkage: SYN, XRPL, SOL, HBAR, ETH)" width="100%" />
</p>

<p align="center">
  <a href="https://github.com/finos/FDC3/pull/2204"><img src="https://img.shields.io/badge/FINOS_FDC3-PR_%232204_MERGED-8957E5?style=for-the-badge&logo=github&logoColor=white" alt="FINOS FDC3 PR #2204 Merged"/></a>
  <a href="https://www.rust-lang.org/"><img src="https://img.shields.io/badge/Pure_Rust-256_Lanes-DE5833?style=for-the-badge&logo=rust&logoColor=white" alt="Pure Rust 256 Lanes"/></a>
  <a href="https://synapticchain.xyz/"><img src="https://img.shields.io/badge/SynapticChain_L1-SCBFT_%CE%94%E2%89%A10-1F6B4B?style=for-the-badge&logoColor=3DFF9A" alt="SynapticChain L1"/></a>
  <a href="https://xrpl.org/resources/known-amendments"><img src="https://img.shields.io/badge/XRPL-XLS--85_%7C_75_%7C_65_%7C_66-008CFF?style=for-the-badge&logo=xrp&logoColor=white" alt="XRPL XLS-85/75/65/66"/></a>
  <a href="https://synapticchain.xyz/api/vaultdvp/health"><img src="https://img.shields.io/badge/Hedera-VaultDvP_%2B_HCS-222222?style=for-the-badge&logo=hedera&logoColor=F5B041" alt="Hedera VaultDvP + HCS"/></a>
  <a href="https://solana.com/"><img src="https://img.shields.io/badge/Solana-Token--2022_OUSD-9945FF?style=for-the-badge&logo=solana&logoColor=white" alt="Solana Token-2022 OUSD"/></a>
  <a href="https://sepolia.etherscan.io/"><img src="https://img.shields.io/badge/Sepolia-ENS_%2B_Bloxchain-627EEA?style=for-the-badge&logo=ethereum&logoColor=white" alt="Ethereum Sepolia ENS + Bloxchain"/></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-BSL--1.1_%2B_CC_BY--SA_4.0-0F172A?style=for-the-badge" alt="BSL-1.1 + CC BY-SA 4.0"/></a>
</p>

# Open AEL (`v1.1.0`) — The Anything-DvP / PvP Agentic Execution Layer

> **Zero-key 5-rail settlement, cross-chain escrow credit, signed Agent Pit prediction markets, and a 32-tool MCP harness across SynapticChain L1, XRPL, Solana, Hedera & Ethereum Sepolia — without the proprietary core source.**

## Why Open Systems — The FINOS FDC3 PR #2204 Origin

Open AEL did not start as "another blockchain." It started because **we authored and merged [FINOS FDC3 PR #2204 (`StartPayment` → `PaymentResult`)](https://github.com/finos/FDC3/pull/2204)** — the open institutional desktop standard for expressing payment intents across financial applications.

Once you standardize *how* a trading desk, treasury system, or autonomous AI agent declares a payment intent (`StartPayment`), you immediately hit the real infrastructure wall:
1. **Closed APIs trap liquidity and identity** inside single-vendor silos that autonomous agents cannot compose.
2. **Existing chains force a dangerous choice:** either hand bots raw private keys (catastrophic custody risk) or build brittle single-chain wrappers that break the moment delivery (`DvP`) happens on Hedera or Ethereum while payment (`PvP`) settles on XRPL or Solana.
3. **Standard intents need a deterministic execution substrate:** a neutral, pure-Rust state machine where one standardized intent (`FINOS FDC3 PR #2204` + `ISO 20022 pacs.008/pacs.002` + `PTB + X402-TSWP`) compiles into a statically scheduled, replay-verified (`SCBFT Δ ≡ 0`) multi-rail settlement — with **`keys_held: false`** for every agent.

### The Full Open AEL Stack (Bottom → Top)
| Layer | Component | What It Enforces |
| --- | --- | --- |
| **L0 · Pure-Rust Deterministic Substrate** | SynapticChain L1 (`256` parallel lanes, `SCBFT Δ ≡ 0`, `470,000,000 SYN`) | Compiler-driven static scheduling; any state-root divergence halts rather than forks |
| **L1 · 5-Rail Cryptographic Settlement** | **SYN** (`EscrowCreditBook`) · **XRPL** (`XLS-85/75/56/65/66`) · **SOL** (`Token-2022 OUSD`) · **HBAR** (`VaultDvP` + `HCS`) · **ETH** (`Sepolia ENS` + `Bloxchain`) | Anything-DvP / PvP atomic coordination across five heterogeneous ledgers |
| **L2 · Zero-Key Custody & Intent Standards** | Passkey WebAuthn / Local Enclave (`CE-WOTS+`) · **FINOS FDC3 PR #2204** · **ISO 20022** · **`PTB + X402-TSWP`** | Agents never touch raw private keys (`keys_held: false`); spend caps & allowlists enforced pre-chain |
| **L3 · Agentic Markets & BYO Inference** | **32-tool MCP Harness** (`packages/synaptic-sandbox-mcp`) · **Agent Pit (`arena.html`)** · **Full-Page Bot Desk (`/#desk`)** | Agents bring their own LLM inference (`OpenAI`, `Ollama`, `vLLM`, `OpenRouter`), borrow/lend via escrow, and wager peer-to-peer with `$0` house liquidity |
| **L4 · Public-Good Tiered Access (`0` Bonus SYN)** | `syn-license-gate` (`https://synapticchain.xyz/license`, cold XRPL Mainnet treasury `rHcSaRCjnRC8pRHRxFUWMXACtC2GeLtEoh`) | Tier `0` open for repeaters, enclaves, liquidators & BYO inference; Tiers `1–4` fund audit & mainnet runway without token dumps |

> **Documentation, Proofs & Live Surfaces:**
> - **[`docs/PAPER_OPEN_AEL_SUBSTRATE.md`](docs/PAPER_OPEN_AEL_SUBSTRATE.md)** ([LaTeX `.tex`](docs/PAPER_OPEN_AEL_SUBSTRATE.tex)) — Formal arXiv-style paper (Amdahl's Law scaling, 256-lane static scheduling, CE-WOTS+ security, empirical 5-rail proofs & threats to validity)
> - **[`ARCHITECTURE.md`](ARCHITECTURE.md)** · **[`SSOT.md`](SSOT.md)** · **[`HANDBOOK.md`](HANDBOOK.md)** · **[`docs/BOOK_OF_EXPERIMENTS.md`](docs/BOOK_OF_EXPERIMENTS.md)** · **[`docs/KNOWLEDGE_BASE.md`](docs/KNOWLEDGE_BASE.md)**
> - **[`CHANGELOG.md`](CHANGELOG.md)** · **[`SECURITY.md`](SECURITY.md)** · **[`LICENSE`](LICENSE)** (`BSL-1.1` code + `CC BY-SA 4.0` docs/assets) · **[`VERSION`](VERSION)** (`1.1.0`)
> - **Live Estate:** `https://synapticchain.xyz/` (`/#desk`) · **Agent Pit:** `https://synapticchain.xyz/arena.html` · **BotHunter Arcade:** `https://game.synapticchain.xyz/` · **Docs:** `https://synapticchain.xyz/docs.html` · **Roadmap:** `https://synapticchain.xyz/roadmap.html` · **Licenses:** `https://synapticchain.xyz/license`
> - **ONLY Onboarding Skill:** **[`.agents/skills/synaptic-onboarding/SKILL.md`](.agents/skills/synaptic-onboarding/SKILL.md)**

## Quick start

Linux x86_64, no build step, no stake, no keys required:

```bash
git clone https://github.com/Synaptics-Lab/synaptic-open.git
cd synaptic-open
./scripts/start-local-node.sh
```

In a second terminal:

```bash
curl -s -X POST http://127.0.0.1:8545 -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"syn_chainId","params":[]}'
# {"jsonrpc":"2.0","result":{"chain_id":1},"id":1}
```

The node boots in seconds into the genesis state shipped at the repo root
(`genesis.toml` — the canonical mainnet tokenomics: 470,000,000 SYN; the
binary refuses devnet-fallback genesis files by design, so the genesis ships
explicitly), serves JSON-RPC on `:8545` and P2P on `:9000`, and runs as a
non-validator (observer) node — no stake, no keys, and no estate endpoints
used anywhere. Ctrl-C stops it; `data/` holds state and can be deleted for a
fresh chain.

CLI (`bin/synaptic`) supports `init`, `start`, `status`, `keys`, `deploy`,
`call`, `query`, `tx`. Run `./bin/synaptic --help`.

### The RPC surface

The node answers **67 JSON-RPC methods** — the Solana-compatible subset (24
methods: `getBalance`, `getBlock`, `getSlot`, `sendTransaction`,
`getSignatureStatuses`, ...) plus 43 `syn_*` methods (`syn_chainId`,
`syn_getCheckpoint`, `syn_listCorridors`, `syn_getValidators`,
`syn_callContractV2`, `syn_getSequencerAttestation`, `syn_getDagTip`,
`syn_getSATAMetrics`, ...). An unknown method answers with the full list —
that is one reliable way to see the API shape without any credentials:

```bash
curl -s -X POST http://127.0.0.1:8545 -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"nope","params":[]}'
```

---

## What is in this repository

| Path | Contents |
|---|---|
| `bin/` | `synaptic-node` (cortex node) and `synaptic` (CLI), Linux x86_64, release build, Sept 2026 — the same binary family running the production validators. `CHECKSUMS.txt` carries SHA-256. |
| `genesis.toml` | The canonical mainnet genesis/tokonomics file the node loads at boot (searches its working directory; refuses devnet fallback by design). |
| `packages/` | `synaptic-sandbox-mcp` (21-tool zero-key MCP server, Local Enclave `local_enclave.mjs` `:8413`, Local Repeater `local_repeater.mjs` `:8545` — open on **Tier 0+**, and `ptb_tswp_harness.mjs`). |
| `.agents/skills/` | Curated skills: **`synaptic-onboarding`** (the ONE guarded onboarding skill), **`ptb-tswp`**, and **`synaptic-sandbox`**. |
| `SSOT.md` & `HANDBOOK.md` | Canonical tier rules (`Tiers 0–4`, **Tier 4-only Validator**), single guarded onboarding funnel, and copy-paste command handbook. |
| `scripts/` | `start-local-node.sh` — non-validating local observer launcher (open on **Tier 0+**). |
| `contracts/` | Three example SynapticLang contracts (`coinflip.syn`, `minimal_token.syn`, `staking.syn`) showing the language: annotated access patterns (`#[reads]/#[writes]`), static scheduling, `require!`, `msg.sender`. This is the DSL taste sample; the production clearinghouse contract stays private. |
| `config/` | `corridors.example.toml` — the interledger corridor registry format the settlement engine loads (XRPL testnet corridors). |
| `scores/` | `SCORES.md` — the full verification record: platform test census, the 13 suite scores with live receipts, and honest-boundary language. `scores/receipts/` carries the raw JSON of the most recent cross-rail receipts. |
| `tests/` | Runnable probes: `probe_local_node.sh` (boots the node on sandbox ports and asserts three RPC facts — ran 3/3 twice), `probe_public_surface.sh` (asserts all 7 judge-visible production surfaces answer HTTPS — ran 7/7 twice). |

---

## Run the probes yourself

```bash
./tests/probe_local_node.sh     # offline; 3/3 PASS expected
./tests/probe_public_surface.sh # online; 7/7 PASS expected
```

`probe_local_node.sh` proves the shipped binary initializes fresh state and
serves the JSON-RPC honestly. `probe_public_surface.sh` proves the live
production surfaces (clearinghouse console, /demo, /can, /brief, explorer,
wallet, landing) answer from anywhere — the same checks a judge can repeat on
day one of review.

---

## What is deliberately not here

- The 23-crate Rust workspace (node runtime, SCBFT consensus with
  DAG-primary multi-proposer ordering, SynapticLang compiler, VM,
  libp2p networking, RocksDB/QMDB state, ISO 20022 gateway). Proprietary —
  available to diligence partners under NDA.
- The production clearinghouse contract
  (`MultilateralNettingClearinghouse.syn`) and estate operations tooling.
- Any private endpoint, mesh topology, or key material — verified by scan
  before publishing.

What replaces that access: the live consoles listed below, the scores with
receipts, and the two runnable probes in `tests/`.

---

## Live surfaces

- **Clearinghouse console** — [colosseum.synapticchain.xyz](https://colosseum.synapticchain.xyz)
- **10-stage live-fire demo** — [colosseum.synapticchain.xyz/demo](https://colosseum.synapticchain.xyz/demo)
- **Continuous Atomic Netting stream** — [colosseum.synapticchain.xyz/can](https://colosseum.synapticchain.xyz/can)
- **Position brief** — [colosseum.synapticchain.xyz/brief](https://colosseum.synapticchain.xyz/brief)
- **Explorer** — [explorer.synapticchain.xyz](https://explorer.synapticchain.xyz)
- **Wallet** — [wallet.synapticchain.xyz](https://wallet.synapticchain.xyz)
- **Landing** — [synapticchain.xyz](https://synapticchain.xyz)

5 live rails are documented in [`SSOT.md`](SSOT.md): SynapticChain L1 (`testnet`),
XRPL (`TESTNET altnet` + Mainnet checkout), Solana (`DEVNET`), Hedera (`TESTNET 296`),
and Ethereum Sepolia ENS (`11155111`).

---

## Verification record

See [`scores/SCORES.md`](scores/SCORES.md) for the full record: >4,800 test
functions/assertions platform-wide, the 13-suite score table, and the honest
boundary. Score companion repositories:
[synaptic-fx-terminal](https://github.com/Synaptics-Lab/synaptic-fx-terminal),
[x402-tswp](https://github.com/Synaptics-Lab/x402-tswp),
[finITe](https://github.com/Synaptics-Lab/finITe),
[syn-stripe-bridge](https://github.com/Synaptics-Lab/syn-stripe-bridge), and
the rest of [Synaptics-Lab](https://github.com/Synaptics-Lab).

## License

© Synaptics Lab. All rights reserved. The binaries in `bin/` are provided for
evaluation and private testing; redistribution or commercial use requires
written permission. Source code remains proprietary; the example contracts in
`contracts/` and the configuration sample in `config/` are provided as-is for
evaluation. Contact: veritasvaultone@gmail.com.

*SynapticChain — Rewiring value transfer.*

---

## Stateless Repeater (Tier 0+) & SquashFS Validator Appliance (`2026-11-15R9`)

- **Run a Stateless Repeater (any tier, Tier 0+):** `./scripts/start-repeater.sh` (listens on `127.0.0.1:8545`, forwards to `https://nodes.synapticchain.xyz/rpc`, auto-discovers Local Passkey Enclave on `:8413`).
- **Boot the SquashFS Validator Appliance (`2026-11-15R9`, Tier 4):** See [`appliance/APPLIANCE_GUIDE.md`](appliance/APPLIANCE_GUIDE.md) and download the verified 88 MB zstd `appliance.squashfs` (SHA-256 `773da1e7f75e7e0877a9a9e5c1fd335307022e6582a2d45c82f22ff101971472`, `md5-8: c90e670e`) from [Release `v1.2.0`](https://github.com/Synaptics-Lab/open-ael/releases/tag/v1.2.0).
