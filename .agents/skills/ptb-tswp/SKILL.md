---
name: ptb-tswp
description: Author, validate, and execute atomic Programmable Transaction Blocks (PTB) paired with X402-TSWP wire payloads across SynapticChain L1, Solana OUSD, XRPL, and escrows from plain-English agent intents.
---

# PTB + X402-TSWP Agent Wire Skill

Use this skill whenever an AI agent or bot needs to translate a **plain-English transaction intent** (transfer, swap, escrow lock/settle, split payout, `x402` API payment, or FDC3 `StartPayment` UETR) into an **atomic, fail-closed `PTB + X402-TSWP` payload** and execute it inside the zero-key Passkey Enclave (`sandbox_ptb_tswp`) or the Solana PTB controller (`:8416`).

---

## 1. Why Agents Use `PTB + X402-TSWP` Instead of Raw Transactions

1. **Atomic Multi-Step Execution:** Pack up to **32 instructions** (`SplitCoins`, `MoveCall`, `TransferObjects`, `MergeCoins`) into a single transaction—no half-finished swaps or stranded escrows.
2. **Typed Wire Metadata (`X402<TYPE>:<PAYLOAD>`):** Every transaction carries a compact, deterministic 7-bit ASCII tag (`1..128` chars, no spaces) that binds **UETR / session IDs / escrow IDs / `x402` invoices** directly to the settlement.
3. **Fail-Closed Guardrails:** Both `packages/synaptic-sandbox-mcp/src/policy.mjs` (`assertPtbTswpPayload`) and `matrix_wallet/app/api/playground/execute/route.ts` reject unapproved instructions, malformed TSWP tags, out-of-range lanes (`[200..255]`), and cap breaches before anything hits the wire.
4. **Zero-Key Custody:** Agents never hold private keys. Spend caps are enforced by the Enclave (`allotment_id`).

---

## 2. Wire Grammar & Allowlists (Exact SSOT)

- **Wire format:** `X402<tswp_type>:<tswp_payload>`
- **Allowed `tswp_type` codes:**
  - `G` — General / Cross-rail settlement (e.g., `OUSD` memo transfer, generic `x402` call)
  - `B` — Buy / Swap leg (e.g., `SYN/sUSD` or corridor swap)
  - `BN` — Batch / Netting / Multi-recipient split (e.g., `x402` revenue split: provider + treasury + referrer)
  - `BR` — Bridge / Corridor relay
  - `W` — Wire / FDC3 `StartPayment` UETR (`uetr-<id>:<recipient>`)
  - `E` — Escrow lock / DvP settlement (`dvp-<deal_id>:<counterparty>`)
  - `L` — License / Subscription / Registry mint
- **`tswp_payload` regex:** `/^[\x21-\x7E]{1,128}$/` (printable 7-bit ASCII, **no spaces**).
- **Allowed PTB `instructions` (`1..32` items):**
  - `SplitCoins`: `{ kind: "SplitCoins", amounts: [number, ...] }`
  - `MoveCall`: `{ kind: "MoveCall", contract?: string, fn: string, args: [...] }`
  - `TransferObjects`: `{ kind: "TransferObjects", to: string }`
  - `MergeCoins`: `{ kind: "MergeCoins" }`
- **Allowed `currency`:** `SYN`, `SOL`, `OUSD`, `XRP`, `cTZS`, `cKES`, `cNGN`, `cZAR` (backend `execute/route.ts` settles `SYN`, `OUSD`, `XRP` live).
- **Lanes:** `200..255` (default `205`).

---

## 3. Plain-English → PTB+TSWP Translation Table

| Plain-English Intent | `tswp_type` | `tswp_payload` Pattern | PTB Instructions |
| --- | --- | --- | --- |
| *"Send 1.5 SYN to Alice with FDC3 UETR 2204"* | `W` | `uetr-2204:<recipient>` | `SplitCoins([1.5])` → `TransferObjects(to)` |
| *"Swap 5 SYN for sUSD and send to treasury"* | `B` | `swap-syn-susd:<recipient>` | `SplitCoins([5])` → `MoveCall(fn:"swap", args:["SYN/sUSD",5])` → `TransferObjects(to)` |
| *"Lock 10 SYN into DvP deal #42"* | `E` | `dvp-42:<counterparty>` | `SplitCoins([10])` → `MoveCall(contract:"DvPEscrow", fn:"openDeal", args:[...])` |
| *"Pay 0.05 SYN for x402 API, split 80/20 provider/treasury"* | `BN` | `x402-inv-901:api-quote` | `SplitCoins([0.04, 0.01])` → `TransferObjects(provider)` → `TransferObjects(treasury)` |
| *"Settle 2 OUSD on Solana with memo"* | `G` | `sol-ousd:<memo_ref>` | `SplitCoins([2])` → `TransferObjects(to)` |
| *"Mint McpLicenseNFT and pay fee"* | `L` | `lic-v3:<agent_id>` | `SplitCoins([1])` → `MoveCall(contract:"McpLicenseNFT", fn:"mint", args:[...])` |

---

## 3b. Programmatic Bot Layer: Tokens, Prediction Markets, NFTs & Trading

Bots compose `PTB + X402-TSWP` with `CE-WOTS+` preflight attestations and `ADR-062` lane isolation (`[200..255]`) to run autonomous on-chain economies without holding private keys:

| Bot Use Case | `tswp_type` | `tswp_payload` | Atomic PTB Sequence |
| --- | --- | --- | --- |
| **Token Launch (`SRC-20`)** | `L` | `tok-launch:<symbol>:<id>` | `SplitCoins([fee])` → `MoveCall(contract:"TokenFactory", fn:"deploy", args:[name,symbol,supply])` → `TransferObjects(treasury)` |
| **Prediction Market + Escrow (`AgentMarket`)** | `E` | `mkt-<id>:side-<yes\|no>` | `SplitCoins([stake])` → `MoveCall(contract:"AgentMarket", fn:"openPosition", args:[marketId,side,stake])` → `MoveCall(contract:"Escrow", fn:"lock", args:[...])` |
| **Prediction Market Resolution & Payout** | `BN` | `mkt-<id>:settle` | `MoveCall(contract:"AgentMarket", fn:"resolve", args:[marketId,outcome])` → `SplitCoins([winnerPayout,fee])` → `TransferObjects(winners)` |
| **NFT Mint & Royalty Split** | `L` | `nft-mint:<collection>:<id>` | `SplitCoins([mintFee,royalty])` → `MoveCall(contract:"NFT", fn:"mint", args:[to,uri])` → `TransferObjects(creator)` |
| **Autonomous Trading / ODL Swap (`SwapEngineV3b`)** | `B` | `swap-<pair>:<round>` | `SplitCoins([inAmt])` → `MoveCall(contract:"SwapEngineV3b", fn:"swap", args:[pair,minOut])` → `TransferObjects(bot)` |
| **Multi-Recipient Airdrop / Revenue Distribution** | `BN` | `dist-<campaign>:<batch>` | `SplitCoins([a1,a2,a3,...])` → `TransferObjects(r1)` → `TransferObjects(r2)` → `TransferObjects(r3)` |

> **Zero-Key Guardrail:** Every `PTB` call requires a one-shot `CE-WOTS+` `/api/playground/preflight` attestation (`wotsLeafRoot` consumed fail-closed before dispatch) and stays bounded by the allotment's `maxSyn` / `maxOusd` / `maxXrp` caps and assigned lane.

---

## 4. Running the Harness (`ptb_tswp_harness.mjs`)

The repository includes an executable exploration & verification harness at `packages/synaptic-sandbox-mcp/examples/ptb_tswp_harness.mjs`.

```bash
# Dry-run all 6 transaction patterns (regular tx, swap, escrow, x402 split, OUSD memo, negative guardrail)
node packages/synaptic-sandbox-mcp/examples/ptb_tswp_harness.mjs

# Compile & test a plain-English intent directly
node packages/synaptic-sandbox-mcp/examples/ptb_tswp_harness.mjs --intent "pay 0.05 SYN for x402 quote split 80/20"

# Execute live against an Enclave allotment (auto-onboards via ~/.synaptic/enclave.json if ALLOTMENT_ID is omitted;
# executeViaEnclave signs /preflight with the local owner enclave key automatically when needed)
SANDBOX_EXEC_MODE=live node packages/synaptic-sandbox-mcp/examples/ptb_tswp_harness.mjs
```

**Live-Proven (`2026-12-08`):** `6/6` scenarios passed live against `allot_mxenca87_uieg` across SynapticChain L1 lanes `205`–`208` (`W`, `B`, `E`, `BN`), Solana Devnet `OUSD` (`G`, lane `209`), and negative instruction rejection.

### Live Autonomous 2-Agent 60s Run (`2026-12-08`)
- **Agents:** `mm-alpha` (`allot_mx9ffob6_8p3x`, **Lane 252**, `tswpType: "G"`) and `mm-beta` (`allot_mx9fft4l_77r3`, **Lane 206**, `tswpType: "BN"`) running concurrently in parallel for **`61.68s`**.
- **Flow per round:** `vrf_draw` (live bid `0.001–0.005 SYN`) → `CE-WOTS+` `/preflight` → atomic 3-instruction `PTB` (`SplitCoins` → `MoveCall(settle_barter)` → `TransferObjects`) via `/execute`.
- **Result:** `20` atomic PTB rounds (`10` Alpha + `10` Beta) + `20` VRF draws = **`40` live on-chain Zeta L1 transactions**, `0` failures, `0` nonce collisions.
- **Verified Receipts:**
  - `mm-alpha` R1: `4e41abdf922b9fc0e279d70619efd99b7fa634072ef844bbb1d52cd01979405d` · R10: `2d6e3f619a7910fba3d8676c833578429a20464f1960bfbe0aeb4e63762f7cb4`
  - `mm-beta` R1: `3ebb144711e126bb4f774dd09ea0230e8ba39701a851dedbc46a9d83ff6f3792` · R10: `5a01dddc4314f1596ce2a0038213e7057588a464c1d30ac3f8bbbf501051a470`

---

## 5. Related Skills
- `.agents/skills/x402-ptb-controller/SKILL.md` — Solana Devnet `:8416` PTB gateway (`syn-ptb-gateway`).
- `.agents/skills/synaptic-sandbox/SKILL.md` — Enclave `/bind`, allotment caps, and `sandbox_*` MCP tools.
- `.agents/skills/zero-liquidity-revenue/SKILL.md` — Zero-liquidity B2B, `x402`, and agent-game monetization playbook.
