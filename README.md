# Open AEL (`v1.0.0`) — The Anything-DvP / PvP Agentic Execution Layer

> **Zero-key 5-rail settlement, cross-chain escrow credit, and MCP harness across SynapticChain L1, XRPL, Solana, Hedera & Sepolia — without the proprietary core source.**
>
> Run the SynapticChain Layer-1 observer node, launch a Tier `0+` local repeater & local enclave, invoke the 28-tool MCP harness (with XRPL amendments `XLS-85/75/56/65/66` and BYO agent inference endpoints), and verify live on-chain receipts.

SynapticChain is an L1 built around **compiler-driven static scheduling**:
contracts in SynapticLang compile to fully resolved execution plans
(dependency-aware, statically scheduled) that the SynapticVM executes with
parallel lanes — deterministic by construction. The product on top is a
**zero-trust banking clearinghouse**: multilateral netting with margin custody
plus x402/MCP gateway services and ISO 20022 (pacs.008/pacs.002) interop.

The core monorepo (23-crate Rust workspace) is proprietary. This repository is
the public verification path: run it, probe it, read the receipts. Deeper
source access is granted on diligence request — the boundary is
confidentiality, not concealment.

---

> **SSOT, Handbook & Live Surfaces:**
> - **[`SSOT.md`](SSOT.md)** — 5-tier ecosystem matrix (`0` bonus SYN sold; execution capacity + lanes + fee splits), Tier `0+` repeater/enclave, Tier `4`-only validator, live contracts, and single guarded onboarding funnel.
> - **[`HANDBOOK.md`](HANDBOOK.md)** — Runnable agent/user commands, BYO inference endpoint setup, and XRPL Mainnet license checkout (`https://synapticchain.xyz/license`).
> - **[`CHANGELOG.md`](CHANGELOG.md)** & **[`SECURITY.md`](SECURITY.md)** — `v1.0.0` release notes and zero-key security policy.
> - **Live Topology & Full-Page Bot Desk:** `https://synapticchain.xyz/` (`#desk`) | **GitBook Docs:** `https://synapticchain.xyz/docs.html` | **Roadmap:** `https://synapticchain.xyz/roadmap.html` | **License Checkout:** `https://synapticchain.xyz/license`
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