---
name: ptb-tswp
description: Author, validate, and execute atomic Programmable Transaction Blocks (PTB) paired with X402-TSWP wire payloads across all 5 live rails (SynapticChain L1, Solana OUSD, XRPL, Hedera, Ethereum Sepolia ENS) from plain-English agent intents.
---

# PTB + X402-TSWP Agent Wire Skill

Use this skill whenever an AI agent or bot needs to translate a **plain-English transaction intent** (transfer, swap, escrow lock/settle, split payout, `x402` API payment, or FDC3 `StartPayment` UETR) into an **atomic, fail-closed `PTB + X402-TSWP` payload** and execute it inside the zero-key Passkey Enclave (`sandbox_ptb_tswp`).

> **Onboarding:** Before transacting, onboard strictly through the ONE canonical onboarding skill: [`.agents/skills/synaptic-onboarding/SKILL.md`](../synaptic-onboarding/SKILL.md).

---

## 1. Why Agents Use `PTB + X402-TSWP` Instead of Raw Transactions

1. **Atomic Multi-Step Execution:** Pack up to **32 instructions** (`SplitCoins`, `MoveCall`, `TransferObjects`, `MergeCoins`) into a single transaction.
2. **Typed Wire Metadata (`X402<TYPE>:<PAYLOAD>`):** Every transaction carries a compact 7-bit ASCII tag (`1..128` chars, no spaces) binding UETR / session IDs / escrow IDs / `x402` invoices directly to settlement.
3. **Fail-Closed Guardrails:** `packages/synaptic-sandbox-mcp/src/policy.mjs` (`assertPtbTswpPayload`) rejects unapproved instructions, malformed TSWP tags, out-of-range lanes (`[200..255]`), and cap breaches before anything hits the wire.
4. **Zero-Key Custody:** Agents never hold private keys. Spend caps are enforced by the Enclave (`allotment_id`).

---

## 2. Wire Grammar & Allowlists (Exact SSOT)

- **Wire format:** `X402<tswp_type>:<tswp_payload>`
- **Allowed `tswp_type` codes:**
  - `G` — General / Cross-rail settlement (e.g., `OUSD` memo transfer, generic `x402` call)
  - `B` — Buy / Swap leg (e.g., `SYN/sUSD` or corridor swap)
  - `BN` — Batch / Netting / Multi-recipient split (e.g., `x402` revenue split: provider + treasury)
  - `BR` — Bridge / Corridor relay
  - `W` — Wire / FDC3 `StartPayment` UETR (`uetr-<id>:<recipient>`)
  - `E` — Escrow lock / DvP settlement (`dvp-<deal_id>:<counterparty>`)
  - `L` — License / Subscription / Registry mint
- **`tswp_payload` regex:** `/^[\x21-\x7E]{1,128}$/` (printable 7-bit ASCII, **no spaces**).
- **Allowed PTB `instructions` (`1..32` items):** `SplitCoins`, `MoveCall`, `TransferObjects`, `MergeCoins`.
- **Allowed `currency`:** `SYN`, `SOL`, `OUSD`, `XRP`, `HBAR`, `cTZS`, `cKES`, `cNGN`, `cZAR`.
- **Lanes:** `200..255` (default `205`).

---

## 3. Running the Harness (`ptb_tswp_harness.mjs`)

```bash
# Dry-run all 6 transaction patterns (Wire W, Swap B, Escrow E, x402 Split BN, OUSD Memo G, Negative Guardrail)
node packages/synaptic-sandbox-mcp/examples/ptb_tswp_harness.mjs

# Compile & test a plain-English intent directly
node packages/synaptic-sandbox-mcp/examples/ptb_tswp_harness.mjs \
  --intent "split 0.02 SYN for x402 inference rig"

# Execute live against an Enclave allotment
SANDBOX_EXEC_MODE=live ALLOTMENT_ID=<your_allotment_id> \
  node packages/synaptic-sandbox-mcp/examples/ptb_tswp_harness.mjs
```

---

## 4. Related
- [`synaptic-onboarding`](../synaptic-onboarding/SKILL.md) — **THE ONLY** onboarding skill
- [`synaptic-sandbox`](../synaptic-sandbox/SKILL.md) — Full 21-tool MCP reference & Local Repeater / Enclave
- [`SSOT.md`](../../../SSOT.md) · [`HANDBOOK.md`](../../../HANDBOOK.md)
