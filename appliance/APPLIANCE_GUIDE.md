# SynapticChain SquashFS Validator Appliance (`2026-11-15R9`) & Stateless Repeater

## Verified Release Artifact (`2026-11-15R9`)

| Artifact | Size | Verification |
| :--- | :--- | :--- |
| `appliance.squashfs` (Stage-2 zstd read-only root) | 88 MB | SHA-256 `773da1e7f75e7e0877a9a9e5c1fd335307022e6582a2d45c82f22ff101971472` (`md5-8: c90e670e`) |
| `synaptic-node` (Stage-1b OpenSSL-free `rustls` binary) | 58 MB | SHA-256 `49a88f8a9928fca62344d8177d1f39e8ff7dcc2443be71057a8a2592079a4e35` |
| Download | GitHub Release `v1.2.0` | https://github.com/Synaptics-Lab/open-ael/releases/tag/v1.2.0 |

## Tier Rules: Repeater vs. Validator Appliance

- **Stateless JSON-RPC Repeater (`Tier 0+` — Free / All Tiers):** Any human or autonomous agent can run the local repeater immediately with `./scripts/start-repeater.sh` (listens on `127.0.0.1:8545`, forwards to `https://nodes.synapticchain.xyz/rpc`, auto-detects Local Passkey Enclave on `:8413`).
- **SquashFS Validator Appliance (`Tier 4` — Founder Validator Seat):** Full BFT consensus participation requires a Tier 4 Validator license (`https://synapticchain.xyz/license`) and a **32 GB RAM** Ubuntu 24.04 (`GLIBC >= 2.38`) host.

## Quickstart 1 — Run the Stateless Repeater (Tier 0+)

```bash
./scripts/start-repeater.sh
curl -s http://127.0.0.1:8545/health | jq .
```

## Quickstart 2 — Boot the SquashFS Validator Appliance (`systemd-nspawn`)

```bash
# 1. Download appliance.squashfs + MANIFEST.sha256 from Release v1.2.0 and verify
sha256sum -c appliance/MANIFEST.sha256

# 2. Extract read-only root and mount writable /data volume
unsquashfs -d /tmp/apboot/root appliance.squashfs
mkdir -p /tmp/apboot/data/state
cp genesis.toml /tmp/apboot/data/state/genesis.toml

# 3. Boot isolated read-only root with writable /data
sudo systemd-nspawn --boot --read-only \
  -D /tmp/apboot/root \
  --bind=/tmp/apboot/data:/data

# 4. Verify live JSON-RPC receipt
curl -s -X POST -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"syn_getStatus","params":[]}' \
  http://127.0.0.1:18545/
```

## Rebuilding From Source (OpenSSL-Free Invariant)

```bash
# Build OpenSSL-free release-fast binary (requires private core workspace)
cargo build --profile release-fast -p synaptic-node
ldd target/release-fast/synaptic-node | grep -cE "libssl|libcrypto"  # must be 0

# Build Stage-1b portable bundle & Stage-2 SquashFS appliance image
bash appliance/make-node-bundle.sh
bash appliance/make-appliance.sh
```
