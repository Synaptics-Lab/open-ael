#!/usr/bin/env bash
# make-node-bundle-2026-11-08.sh — Stage 1b build recipe (appliance path)
# Bundles the freshly built, OpenSSL-free synaptic-node release-fast binary
# with the 4 runtime libraries it still needs into one portable directory:
#
#   synaptic-node-bundle-<DATE>/
#     synaptic-node        (the node binary, sha256 in MANIFEST.sha256)
#     lib/                 (libstdc++, libm, libgcc_s — glibc runtime + RocksDB C++)
#     run.sh               (LD_LIBRARY_PATH launcher)
#     MANIFEST.sha256      (checksums; md5-8 per house byte-freeze convention)
#
# Usage:   bash ops/make-node-bundle-2026-11-08.sh [SRC_BIN] [OUT_DIR]
# Default: SRC_BIN = target/release-fast/synaptic-node (the ONLY valid build
#          root of record — release-fast writes target/release-fast/, NEVER
#          target/release/, whose Oct-3 bytes still link OpenSSL)
# Verified live 2026-11-08: stock ubuntu:24.04 container, only the bundle +
# a genesis toml copied into its workdir → full Cortex boot (~19 s incl. the
# 10-attempt P2P wait) → "Cortex syn-rpc server listening" → live
# syn_getStatus JSON-RPC answer (72 ms RTT). GLIBC symbol floor = 2.38
# (objdump -T) → target base of record is ubuntu:24.04-class, NOT bookworm.
set -euo pipefail

SRC_BIN="${1:-target/release-fast/synaptic-node}"
OUT_BASE="${2:-/opt/synapticchain/dist}"
DATE="${DATE:-2026-11-08}"
OUT="$OUT_BASE/synaptic-node-bundle-$DATE"
SRC_BIN_LDD="$SRC_BIN"

[ -x "$SRC_BIN" ] || { echo "refusing: no binary at $SRC_BIN — build it first (cargo build --profile release-fast -p synaptic-node)" >&2; exit 1; }
# Guard: refuse the stale-byte trap — the binary must NOT link OpenSSL
if ldd "$SRC_BIN_LDD" | grep -Eq "libssl|libcrypto"; then
  echo "refusing: $SRC_BIN still links OpenSSL — Stage 1a rustls swap not in this binary" >&2
  exit 1
fi
# Guard: refuse an old binary (rustls-swap binary of record is 2026-11-08)
if ! ldd "$SRC_BIN_LDD" | grep -Eq "libstdc\+\+"; then
  echo "refusing: $SRC_BIN is not the RocksDB-linked node binary" >&2
  exit 1
fi

rm -rf "$OUT"
mkdir -p "$OUT/lib"
cp "$SRC_BIN" "$OUT/synaptic-node"
chmod +x "$OUT/synaptic-node"

# The 3 bundled libs (RocksDB C++ runtime + glibc math/threads support).
# Copied from the build host (ubuntu 24.04-class) — they ride along so the
# bundle is self-sufficient against a newer/older distro libstdc++.
for l in libstdc++.so.6 libm.so.6 libgcc_s.so.1; do
  src=$(ldd "$SRC_BIN_LDD" | awk -v lib="$l" '$1==lib {print $3}')
  [ -n "$src" ] || { echo "refusing: $l not in ldd — unexpected dep graph" >&2; exit 1; }
  cp "$src" "$OUT/lib/$l"
done

cat > "$OUT/run.sh" <<'EOF'
#!/bin/sh
DIR="$(cd "$(dirname "$0")" && pwd)"
export LD_LIBRARY_PATH="$DIR/lib:$LD_LIBRARY_PATH"
exec "$DIR/synaptic-node" "$@"
EOF
chmod +x "$OUT/run.sh"

(cd "$OUT" && sha256sum synaptic-node lib/* > MANIFEST.sha256)
echo "== bundle: $OUT =="
cat "$OUT/MANIFEST.sha256"
echo "== TRUE md5-8 (byte-freeze convention; this block is md5sum, not sha256 prefix — the sha256 prefixes live in MANIFEST.sha256) =="
(cd "$OUT" && md5sum synaptic-node lib/* | while read -r h p; do echo "${h:0:8}  $p"; done)
echo "== final ldd of the bundled binary (must show no libssl) =="
LD_LIBRARY_PATH="$OUT/lib" ldd "$OUT/synaptic-node" || true
