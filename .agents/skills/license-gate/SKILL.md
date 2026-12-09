---
name: license-gate
description: Operate, configure, and extend `apps/syn-license-gate` — the standalone license checkout, XRPL Mainnet Destination-Tag deposit verifier, `apps/syn-stripe-bridge` webhook receiver, one-shot `clm_lic_...` custom onboard link gate, and Tier 0-4 entitlement engine.
---

# `license-gate` — Multi-Rail License Checkout & Custom Onboard Link Skill

Use this skill when configuring, running, or integrating `apps/syn-license-gate` with `apps/syn-stripe-bridge`, XRPL Mainnet treasury deposits, and `matrix_wallet` (`/bind` + `/api/playground/*`).

---

## 1. Architecture Decision: Stripe Bridge SDK vs. `syn-license-gate`

- **Keep `apps/syn-stripe-bridge` focused on Stripe-v1 → Solana `Token-2022` `OUSD`:** `syn-stripe-bridge` (`v0.2`) is a schema-compatible Stripe `/v1/payment_intents` emulator that enforces Solana `OUSD` (`2ANrmtAcMd8eihFGvbyAkrAWveq8nU6uMTigbWBuigNe`) delivered-delta checks and ISO 20022 `pacs.002` receipts. **Do not** bloat it with non-Stripe XRPL wallet logic.
- **Run XRPL Mainnet deposits directly inside `apps/syn-license-gate`:** `syn-license-gate` is a multi-rail checkout & entitlement gate. Adding a read-only **XRPL Mainnet Destination-Tag deposit verifier** (`POST /api/license/checkout/xrpl` + `POST /api/license/verify-xrpl`) lets buyers pay real XRP on Mainnet to a cold/public treasury address (**zero server-side XRPL private keys required**) while minting the exact same one-shot `clm_lic_...` claim link.

---

## 2. Complete E2E Flow (XRPL Mainnet Deposit → Testnet + Mainnet Genesis Upgrade)

**Yes — buyers pay on XRPL Mainnet (real XRP) and immediately receive their upgrade on SynapticChain Testnet today**, while their `owner_address` + `license_token_id` entitlement carries forward into Mainnet genesis.

1. **Tier Selection:** Buyer selects Tier `1–4` (`BUILDER $29`, `OPERATOR $99`, `SYNDICATE $399`, `FOUNDER $1,250` capped at `10` seats). Tier `0` (`FREE`) stays 100% open at `POST https://nodes.synapticchain.xyz/api/onboard` (`{"shield":true}`).
2. **Quote & Destination Tag Lock:** Gate locks a 15-minute `XRP/USD` spot quote (`expectedDrops`), generates a unique 32-bit `DestinationTag`, creates an order with `order_secret` (`sha256`-hashed in ledger), and displays the public `XRPL_MAINNET_TREASURY_ADDR`, exact XRP amount, Destination Tag, and Xaman/QR URI.
3. **Wallet Deposit (Zero-Key Server):** Buyer sends XRP from Xaman, Ledger, Coinbase, or Kraken on **XRPL Mainnet** (`https://xrplcluster.com` / `https://s1.ripple.com:51234`) to `XRPL_MAINNET_TREASURY_ADDR` with that exact `DestinationTag`.
4. **Fail-Closed XRPL Verification:** Gate queries XRPL Mainnet `tx` / `account_tx` and requires ALL of:
   - `validated === true` and `meta.TransactionResult === "tesSUCCESS"`,
   - `Destination === XRPL_MAINNET_TREASURY_ADDR`,
   - `DestinationTag === order.destinationTag`,
   - **`meta.delivered_amount >= order.expectedDrops`** *(NEVER read `tx.Amount` — blocks XRPL partial-payment exploits)*,
   - `tx.hash` not previously consumed (one-shot replay guard).
5. **Instant Claim Link Delivery (~4–8s):** Gate mints one-shot `clm_lic_<24hex>` inside `runExclusive` and reveals `https://wallet.synapticchain.xyz/bind?claim=clm_lic_<24hex>` to the authenticated `x-order-secret` poller.
6. **Paste-in-Browser Passkey `/bind`:** Buyer pastes the link into any browser, runs Touch ID / WebAuthn PRF (`keys_held: false`), and `/bind` redeems `clm_lic_...` via `POST /api/license/redeem` (Ed25519 + Bech32m verified), upgrading their `syn1...` owner tier (`maxAgents`: `3 → 5/16/64/256`, `maxLanes`: `1 → 4/16/64/256`) and unlocking Arena rigs.

*(Alternate rail: **Stripe Bridge** — buyer pays USD/OUSD via `POST /api/license/checkout` → `syn-stripe-bridge` → `POST /api/license/webhook` with `HMAC-SHA256` `Stripe-Signature` → mints the identical `clm_lic_...` link in `~2–5s`.)*

---

## 3. Exact `.env` Contract (Mode `0600`, Never Committed)

Node `>=20` loads `.env` natively via `node --env-file=.env src/server.mjs` (zero `dotenv` dependency).

### `apps/syn-license-gate/.env`
```bash
LICENSE_PORT=8428
LICENSE_HOST=127.0.0.1
LICENSE_WEBHOOK_SECRET=<replace_with_32byte_hex_secret>
LICENSE_DATA_DIR=./data
WALLET_BIND_URL=https://wallet.synapticchain.xyz/bind

# XRPL Mainnet Deposit Rail (PUBLIC treasury address only — ZERO private keys on server; LIVE on delta)
XRPL_MAINNET_RPC=https://xrplcluster.com
XRPL_MAINNET_TREASURY_ADDR=rHcSaRCjnRC8pRHRxFUWMXACtC2GeLtEoh
XRPL_QUOTE_TTL_SEC=900

# Optional Stripe Bridge Rail (apps/syn-stripe-bridge or https://api.stripe.com)
STRIPE_BRIDGE_URL=http://127.0.0.1:8092
STRIPE_BRIDGE_API_KEY=sk_live_replace_me
STRIPE_RECIPIENT_SOL=BXCcToEYFtTv22281MSmjZnBHZnypYGDfnwQNAgHm4Bj
STRIPE_CREDITOR_BIC=SYNAPTIXXX
STRIPE_CREDITOR_NAME="SynapticChain Treasury"
```

### `matrix_wallet/.env` (on `delta`)
```bash
LICENSE_GATE_URL=http://127.0.0.1:8428
LICENSE_ENTITLEMENT_SECRET=<same_value_as_LICENSE_WEBHOOK_SECRET>
```

---

## 4. Completeness Status — All Gaps Closed

### Built & Verified (`apps/syn-license-gate` + `matrix_wallet`)
- **5-tier `McpLicenseNFT` catalog (`0..4`) + hard `10`-seat `FOUNDER` cap** (`src/tiers.mjs`).
- **`0600` append-only `license-ledger.jsonl` + exclusive mutex (`runExclusive`)** (`src/ledger.mjs`).
- **XRPL Mainnet Destination-Tag verifier (`src/xrpl.mjs`):** `POST /api/license/checkout/xrpl`, `POST /api/license/verify-xrpl`, and auto-discovery inside `GET /api/license/order/:order_id` — checks `validated`, `tesSUCCESS`, `Destination`, `DestinationTag`, `meta.delivered_amount >= expectedDrops` (partial-payment defense), quote expiration (`410`), and tx-hash replay block (`409`).
- **Dual-NFT Receipt Metadata (`GET /api/license/receipt/:license_token_id`):** Emits verified `synaptic-dual-license-receipt-v1` JSON binding `owner_syn1`, `license_token_id`, `xrpl_sender`, `xrpl_tx_hash`, `self_custody_receipt_opt_in`, and HMAC `proof_sig`:
  - **Primary NFT:** `McpLicenseNFT` on SynapticChain L1 (functional capability & tier gate).
  - **Optional Commemorative XLS-20 Receipt:** Only for self-custody senders (`self_custody_receipt_opt_in: true`, never CEX omnibus addresses), minted from a separate isolated low-balance minter key so the cold XRPL treasury key never touches the server.
- **`syn-stripe-bridge` webhook receiver (`src/server.mjs`):** `POST /api/license/checkout` + `POST /api/license/webhook` (`Stripe-Signature` `±300s`, `amount_cents` tamper guard, `order_secret` poll gate).
- **`matrix_wallet` Wiring (`100%` Tier `0` compatible):** `lib/playground.ts` (`resolveTierLimits`, `resolveOwnerLicenseTier`, `redeemLicenseClaimWithGate`), `app/api/playground/allotments/route.ts`, `app/api/playground/spawn-agent/route.ts`, and `app/bind/page.tsx`. Free Tier `0` users keep `3` active agents and unchanged `/api/onboard` behavior.

---

## 5. Verification

```bash
cd apps/syn-license-gate
npm test
node --env-file=.env src/server.mjs
```


## 6. Agent Tier-Purchase & Upgrade Flow (LIVE XRPL Mainnet)

Agents and operators can purchase/upgrade Tier `1–4` licenses (`BUILDER $29`, `OPERATOR $99`, `SYNDICATE $399`, `FOUNDER $1,250` capped at `10` seats) on **XRPL Mainnet** with zero server-side private keys:

- **Live XRPL Mainnet Treasury Address:** `rHcSaRCjnRC8pRHRxFUWMXACtC2GeLtEoh`
- **Live Public Gate Endpoint:** `https://synapticchain.xyz/api/license` (checkout UI: `https://synapticchain.xyz/license`, local upstream on `delta`: `http://127.0.0.1:8428`)
- **SYN Distributed Per Tier:** **`0` bonus/sale SYN** (execution capacity, lanes, and fee splits only; standard `~0.5 SYN` testnet onboarding gas drip on `:8090`).
- **Step-by-Step Purchase Flow:**
  1. `POST /api/license/checkout/xrpl` with `{"tier": 1|2|3|4, "buyer_email": "..."}` → returns `order_id`, `order_secret`, `destination` (`rHcSaRCjnRC8pRHRxFUWMXACtC2GeLtEoh`), `expected_xrp`, `expected_drops`, `destination_tag`, and `xaman_uri`.
  2. Send exact `expected_xrp` with exact `destination_tag` to `rHcSaRCjnRC8pRHRxFUWMXACtC2GeLtEoh` on **XRPL Mainnet**.
  3. Poll `GET /api/license/order/:order_id` (header `x-order-secret: <order_secret>`) or call `POST /api/license/verify-xrpl` with `{"order_id", "tx_hash"}` → returns one-shot `https://wallet.synapticchain.xyz/bind?claim=clm_lic_<24hex>`.
  4. Redeem at `/bind` (or `POST /api/license/redeem`) to immediately upgrade the `syn1...` owner's `McpLicenseNFT` tier across `matrix_wallet` and `synaptic-sandbox-mcp`.

### Tier Capability Enforcement Matrix (Fail-Closed)
| Tier | Price | Unlocked Capabilities |
| --- | --- | --- |
| **0 (`FREE`)** | `$0` | Repeater (`sandbox_relay_*`, `observer` node), permissionless liquidator (`sandbox_liquidate_loan`), BYO inference/API endpoints, small single-rail borrows (`<= 50`), up to 3 agents / 1 lane |
| **1 (`BUILDER`)** | `$29` | Post lender offers (`sandbox_lend_offer`), up to 5 agents / 4 lanes |
| **2 (`OPERATOR`)** | `$99` | Cross-rail collateral & high-principal (`> 50`) credit lines (`sandbox_borrow_escrow`, `credit_draw`), up to 16 agents / 16 lanes |
| **3 (`SYNDICATE`)** | `$399` | Institutional fleet scale: up to 64 agents / 64 lanes |
| **4 (`FOUNDER`)** | `$1,250` (10-seat cap) | Validator node launch (`sandbox_node_launch` in `cortex` mode), full 256-lane / 256-agent capacity |
