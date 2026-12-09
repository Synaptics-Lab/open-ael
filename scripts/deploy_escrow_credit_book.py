#!/usr/bin/env python3
"""
Deploy EscrowCreditBook.plan on SynapticChain L1 testnet (zeta mesh) and execute
a live two-party on-chain E2E smoke test:
  setup(200) -> post_offer (operator) -> accept_offer (borrower) ->
  record_draw (borrower) -> repay_loan (borrower) -> readback getters.

Usage (on delta):
  SYNAPTIC_RPC=http://100.126.201.109:8545 python3 /opt/synapticchain/scripts/deploy_escrow_credit_book.py
"""

import json
import os
import sys
import time
from pathlib import Path

sys.path.insert(0, "/opt/synapticchain/sdks/python/src")

from synapticchain import Address, RpcClient, Wallet, derive_contract_address
from synapticchain.types import Value
from synapticchain.wallet import TxOptions

REPO_ROOT = Path("/opt/synapticchain")
PLAN = REPO_ROOT / "contracts" / "production" / "EscrowCreditBook.plan"
ADDRESSES_FILE = REPO_ROOT / "contracts" / "production" / "addresses.json"
OPERATOR_KEY_FILE = Path("/root/.synaptic/vault/mcp-bond-operator.json")
BORROWER_KEY_FILE = Path("/root/.synaptic/vault/mcp-bond-meter.json")
SYN_DECIMALS = 10**18
RPC = os.environ.get("SYNAPTIC_RPC", "http://100.126.201.109:8545")
READBACK_MAX_S = int(os.environ.get("CREDIT_READBACK_MAX_S", "180"))


def get_genesis_key() -> str:
    for var in ("SYNAPTIC_GENESIS_KEY", "GENESIS_KEY_HEX", "GENESIS_PRIVATE_KEY"):
        if os.environ.get(var):
            return os.environ[var]
    vault = Path("/root/.synaptic/vault/vault.env")
    for line in vault.read_text().splitlines():
        bare = line.strip()
        if bare.startswith("export "):
            bare = bare[len("export "):]
        if bare.startswith("SYNAPTIC_GENESIS_KEY=") or bare.startswith("GENESIS_KEY_HEX="):
            return bare.split("=", 1)[1].strip().strip('"').strip("'")
    raise SystemExit("no genesis key in vault.env")


def load_wallet(path: Path, rpc: RpcClient) -> Wallet:
    data = json.loads(path.read_text())
    key = data.get("private_key") or data.get("key") or data.get("hex")
    if not key:
        raise SystemExit(f"no private_key in {path}")
    return Wallet.from_hex(key, rpc)


def balance_syn(rpc: RpcClient, addr_b32: str) -> float:
    try:
        resp = rpc._call("syn_getBalance", [addr_b32])
        return int(resp) / SYN_DECIMALS
    except Exception:
        return 0.0


def gas_schedule(rpc: RpcClient) -> dict:
    try:
        return rpc._call("syn_getGasConfig", [])
    except Exception:
        return {
            "contract_deployment_base_gas": 32_000,
            "contract_deployment_per_byte_gas": 200,
            "contract_deployment_fund_per_byte": 2_000_000_000_000_000,
        }


def deployment_gas_limit(code_bytes: int, cfg: dict) -> int:
    needed = cfg.get("contract_deployment_base_gas", 32_000) + code_bytes * cfg.get(
        "contract_deployment_per_byte_gas", 200
    )
    return min(max(int(needed * 1.5), 1_000_000), 100_000_000)


def wait_code(rpc: RpcClient, addr: Address, timeout: int = 90) -> int:
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            code = rpc.get_code(addr)
            if code and len(code) > 0:
                return len(code)
        except Exception:
            pass
        time.sleep(2)
    return 0


def read_u64(rpc: RpcClient, contract: Address, fn: str, args, caller: Address) -> int:
    try:
        res = rpc.call(contract, fn, args, from_address=caller, gas_limit=200_000)
        return int(res.value.value)
    except Exception:
        return -1


def tx_hash_of(res) -> str:
    if isinstance(res, str):
        return res
    for attr in ("tx_hash", "hash", "transaction_hash"):
        v = getattr(res, attr, None)
        if v:
            return str(v)
    if isinstance(res, dict):
        for k in ("tx_hash", "hash", "transaction_hash", "result"):
            if res.get(k):
                return str(res[k])
    return str(res)


def main():
    rpc = RpcClient(RPC)
    operator = load_wallet(OPERATOR_KEY_FILE, rpc)
    borrower = load_wallet(BORROWER_KEY_FILE, rpc)
    op_b32 = operator.address().to_bech32()
    br_b32 = borrower.address().to_bech32()
    op_bal = balance_syn(rpc, op_b32)
    br_bal = balance_syn(rpc, br_b32)
    print(f"rpc={RPC}")
    print(f"operator={op_b32} bal={op_bal:,.4f} SYN")
    print(f"borrower={br_b32} bal={br_bal:,.4f} SYN")

    # Genesis funds operator (>=150 SYN for 21KB deploy fund + gas) and borrower (>=20 SYN)
    if op_bal < 150.0 or br_bal < 20.0:
        genesis = Wallet.from_hex(get_genesis_key(), rpc)
        if op_bal < 150.0:
            ftx = genesis.transfer(operator.address(), 200 * SYN_DECIMALS, options=TxOptions(gas_limit=50_000, gas_price=100))
            print(f"funded operator +200 SYN tx={tx_hash_of(ftx)}")
        if br_bal < 20.0:
            ftx2 = genesis.transfer(borrower.address(), 50 * SYN_DECIMALS, options=TxOptions(gas_limit=50_000, gas_price=100))
            print(f"funded borrower +50 SYN tx={tx_hash_of(ftx2)}")
        for _ in range(30):
            op_bal = balance_syn(rpc, op_b32)
            br_bal = balance_syn(rpc, br_b32)
            if op_bal >= 150.0 and br_bal >= 20.0:
                break
            time.sleep(2)
        print(f"post-fund operator={op_bal:,.4f} SYN borrower={br_bal:,.4f} SYN")

    bytecode = PLAN.read_bytes()
    gas_cfg = gas_schedule(rpc)
    addresses = json.loads(ADDRESSES_FILE.read_text()) if ADDRESSES_FILE.exists() else {}
    bech32 = addresses.get("EscrowCreditBook")
    deploy_tx = None

    if bech32:
        try:
            existing = len(rpc.get_code(Address.from_bech32(bech32)))
        except Exception:
            existing = 0
        if existing > 0:
            print(f"existing EscrowCreditBook at {bech32} ({existing} bytes)")
        else:
            bech32 = None

    if not bech32:
        nonce = rpc.get_nonce(operator.address(), nonce_key=0)
        contract_addr = derive_contract_address(operator.address(), nonce)
        bech32 = contract_addr.to_bech32()
        print(f"deploying EscrowCreditBook ({len(bytecode)} bytes) nonce={nonce} -> {bech32}")
        for attempt in range(3):
            try:
                res = operator.deploy(
                    bytecode,
                    [],
                    options=TxOptions(
                        gas_limit=deployment_gas_limit(len(bytecode), gas_cfg),
                        gas_price=100,
                        nonce=nonce,
                        nonce_key=0,
                    ),
                )
                deploy_tx = tx_hash_of(res)
                break
            except Exception as e:
                if "already used" in str(e).lower() and attempt < 2:
                    nonce = rpc.get_nonce(operator.address(), nonce_key=0)
                    contract_addr = derive_contract_address(operator.address(), nonce)
                    bech32 = contract_addr.to_bech32()
                    continue
                raise
        sz = wait_code(rpc, contract_addr, timeout=120)
        if not sz:
            raise SystemExit(f"no code at {bech32} after 120s")
        print(f"CONFIRMED code={sz} bytes at {bech32} deploy_tx={deploy_tx}")
        addresses["EscrowCreditBook"] = bech32
        ADDRESSES_FILE.write_text(json.dumps(addresses, indent=2))
        print(f"addresses.json updated: EscrowCreditBook={bech32}")

    contract = Address.from_bech32(bech32)
    txs = {"deploy": deploy_tx}

    # 1. setup(200 bps liquidation bounty)
    r_setup = operator.call(
        contract,
        "setup",
        [Value.u128(200)],
        options=TxOptions(gas_limit=50_000_000, gas_price=100),
    )
    txs["setup"] = tx_hash_of(r_setup)
    print(f"setup tx={txs['setup']}")

    # 2. post_offer (Model B = 1, XRPL, sUSD, 500_000_000 base units, 800 bps APR, 86400s, 15000 LTV, 800 stop-loss)
    r_offer = operator.call(
        contract,
        "post_offer",
        [
            Value.u64(1),
            Value.string("XRPL"),
            Value.string("sUSD"),
            Value.string("xrpl:altnet:xls85:escrow_genesis_smoke"),
            Value.string("xls85_xls75_xls56_escrow_delegation"),
            Value.u128(500_000_000),
            Value.u128(800),
            Value.u64(86400),
            Value.u128(15000),
            Value.u128(800),
        ],
        options=TxOptions(gas_limit=50_000_000, gas_price=100),
    )
    txs["post_offer"] = tx_hash_of(r_offer)
    print(f"post_offer tx={txs['post_offer']}")

    # Wait briefly for checkpoint / state visibility
    offer_id = 1
    deadline = time.time() + READBACK_MAX_S
    total_offers = 0
    while time.time() < deadline:
        total_offers = read_u64(rpc, contract, "get_total_offers", [], operator.address())
        if total_offers >= 1:
            offer_id = total_offers
            break
        time.sleep(3)
    print(f"readback total_offers={total_offers} using offer_id={offer_id}")
    if total_offers < 1:
        raise SystemExit("post_offer did not land on-chain")

    # 3. accept_offer (borrower != operator)
    cancel_after = int(time.time()) + 86400
    r_accept = borrower.call(
        contract,
        "accept_offer",
        [
            Value.u64(offer_id),
            Value.string("SOL"),
            Value.string("sol:devnet:ousd:margin_smoke"),
            Value.u128(50_000_000),
            Value.string("A02580200000000000000000000000000000000000000000000000000000000000000001810120"),
            Value.u64(cancel_after),
        ],
        options=TxOptions(gas_limit=50_000_000, gas_price=100),
    )
    txs["accept_offer"] = tx_hash_of(r_accept)
    print(f"accept_offer tx={txs['accept_offer']}")

    loan_id = 1
    deadline = time.time() + READBACK_MAX_S
    total_loans = 0
    while time.time() < deadline:
        total_loans = read_u64(rpc, contract, "get_total_loans", [], operator.address())
        if total_loans >= 1:
            loan_id = total_loans
            break
        time.sleep(3)
    print(f"readback total_loans={total_loans} using loan_id={loan_id}")
    if total_loans < 1:
        raise SystemExit("accept_offer did not land on-chain")

    # 4. record_draw (Model B trade draw)
    r_draw = borrower.call(
        contract,
        "record_draw",
        [
            Value.u64(loan_id),
            Value.u128(100_000_000),
            Value.string("ptb_tswp:corridor_swap:smoke"),
        ],
        options=TxOptions(gas_limit=50_000_000, gas_price=100),
    )
    txs["record_draw"] = tx_hash_of(r_draw)
    print(f"record_draw tx={txs['record_draw']}")

    # 5. repay_loan (principal 500_000_000 + interest 8% = 540_000_000)
    r_repay = borrower.call(
        contract,
        "repay_loan",
        [
            Value.u64(loan_id),
            Value.u128(540_000_000),
            Value.string("xrpl:altnet:repay_proof_smoke"),
        ],
        options=TxOptions(gas_limit=50_000_000, gas_price=100),
    )
    txs["repay_loan"] = tx_hash_of(r_repay)
    print(f"repay_loan tx={txs['repay_loan']}")

    # Wait for loan_status == 2 (repaid)
    status = -1
    deadline = time.time() + READBACK_MAX_S
    while time.time() < deadline:
        status = read_u64(rpc, contract, "get_loan_status", [Value.u64(loan_id)], operator.address())
        if status == 2:
            break
        time.sleep(3)

    summary = {
        "ok": status == 2,
        "contract": bech32,
        "operator": op_b32,
        "borrower": br_b32,
        "total_offers": total_offers,
        "total_loans": total_loans,
        "loan_id": loan_id,
        "loan_status": status,
        "txs": txs,
    }
    print("SUMMARY_JSON=" + json.dumps(summary))
    if status != 2:
        raise SystemExit(f"expected loan_status=2 (repaid), got {status}")


if __name__ == "__main__":
    main()
