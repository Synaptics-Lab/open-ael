#!/usr/bin/env bash
# make-appliance-2026-11-09.sh — Stage 2 appliance builder (pilot edition)
#
# Builds the distributable validator appliance rootfs of record:
#
#   dist/synaptic-appliance-2026-11-09/
#     appliance.squashfs     read-only root (rustls node + systemd + units)
#     MANIFEST.sha256        sha256 (md5-8 echoed below it, byte-freeze convention)
#
# Derived from deploy-validator.sh (unit shape, synaptic service user,
# keystore law) with the appliance corrections:
#   * SATA pinned OFF, explicit SYNAPTIC_SATA_ENABLED=0 — deploy-validator.sh
#     ships =1, which the node parses as opt-IN ON (orchestrator.rs ~L513);
#     that is the 2026-10-14 regression class.
#   * first-boot identity mint: /data/provisioning/passphrase (operator-
#     supplied, 0600) → encrypted keystore + /etc/synaptic/.synaptic-env;
#     without it → explicit --no-encrypt + console WARNING. Only the syn1
#     ADDRESS is ever printed (NOKEYS law).
#   * appliance split: read-only root + writable /data. Boot proof (README):
#     unpack the squashfs, systemd-nspawn --read-only with /data bind.
set -euo pipefail

REPO_ROOT="/opt/synapticchain"
SRC="$REPO_ROOT/Synaptic-Source"
BUNDLE="${BUNDLE:-$REPO_ROOT/dist/synaptic-node-bundle-2026-11-09}"
OUT="${OUT:-$REPO_ROOT/dist/synaptic-appliance-2026-11-09}"
SCRATCH="${CLAUDE_JOB_DIR:-/root/.claude/jobs/a2af5910}/tmp/appliance-build"

[ -d "$BUNDLE" ] || { echo "refusing: run ops/make-node-bundle-2026-11-08.sh first" >&2; exit 1; }
ldd "$BUNDLE/synaptic-node" | grep -Eq "libssl|libcrypto" && { echo "refusing: bundle links OpenSSL" >&2; exit 1; }
command -v docker >/dev/null     || { echo "refusing: docker required" >&2; exit 1; }
command -v mksquashfs >/dev/null || { echo "refusing: squashfs-tools required" >&2; exit 1; }
[ -f "$SRC/target/release-fast/generate-validator-key" ] \
  || { echo "refusing: generate-validator-key not built" >&2; exit 1; }

rm -rf "$SCRATCH" "$OUT"
mkdir -p "$SCRATCH/rootfs" "$OUT"

echo "[1/5] base rootfs from ubuntu:24.04 (GLIBC 2.39 covers binary floor 2.38)"
# stock ubuntu:24.04 docker ships WITHOUT systemd — provision it (plus curl)
# inside a scratch container, then export that filesystem.
CID=$(docker run -d ubuntu:24.04 sleep 300)
docker exec "$CID" bash -c '
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq
  apt-get install -y -qq --no-install-recommends systemd systemd-sysv curl iproute2
  apt-get clean' >/dev/null
docker exec "$CID" test -x /usr/lib/systemd/systemd \
  || { echo "refusing: systemd provisioning failed" >&2; docker rm -f "$CID" >/dev/null; exit 1; }
docker export "$CID" | tar -C "$SCRATCH/rootfs" --numeric-owner -xf -
docker rm -f "$CID" >/dev/null
R="$SCRATCH/rootfs"

echo "[2/5] appliance payload (bundle + keygen + genesis + service user)"
mkdir -p "$R/usr/local/synaptic" "$R/etc/synaptic" \
         "$R/data/keys" "$R/data/state" "$R/data/provisioning" \
         "$R/etc/systemd/system" "$R/etc/systemd/system/multi-user.target.wants" \
         "$R/var/lib/synaptic"
cp -a "$BUNDLE/." "$R/usr/local/synaptic/"
cp "$SRC/target/release-fast/generate-validator-key" "$R/usr/local/synaptic/bin-generate-validator-key"
cp "$SRC/config/genesis-testnet.toml" "$R/etc/synaptic/genesis.toml" 2>/dev/null \
  || cp /opt/synapticchain/config/genesis-testnet.toml "$R/etc/synaptic/genesis.toml"
# Service uid collision fix (boot proof #2, 2026-11-08): ubuntu:24.04 already
# assigns uid 990 to fwupd-refresh, so a hardcoded synaptic:x:990 collides and
# runtime chowns land on another daemon's name. Compute a genuinely free uid
# from the CONTAINER's passwd before appending the service user.
PIDS=$(awk -F: '{print $3}' "$R/etc/passwd" | sort -nu)
GIDS=$(awk -F: '{print $3"\n"$4}' "$R/etc/group" | sort -nu)
# Mesh-cutover law (2026-11-08): the appliance service user PREFERS the host
# mesh's synaptic uid/gid (997/987 — zeta host getent passwd synaptic) so the
# container daemon is the SAME DAC identity as today: data dirs, log files,
# and key files keep working with zero chowns, and rollback (unit revert)
# returns to byte-identical ownership. Refuses if 997/987 collide with
# anything in the base image; otherwise computes a collision-free pair.
AUID=997; if printf '%s\n' "$PIDS" | grep -qx "$AUID"; then
  AUID=900; while printf '%s\n' "$PIDS" | grep -qx "$AUID"; do AUID=$((AUID+1)); done
fi
AGID=987; if printf '%s\n' "$GIDS" | grep -qx "$AGID"; then
  AGID=900; while printf '%s\n' "$GIDS" | grep -qx "$AGID"; do AGID=$((AGID+1)); done
fi
echo "       synaptic service uid/gid: $AUID/$AGID (collision-free)"
grep -q "^synaptic:" "$R/etc/group"  || echo "synaptic:x:$AGID:" >> "$R/etc/group"
grep -q "^synaptic:" "$R/etc/passwd" || echo "synaptic:x:$AUID:$AGID::/var/lib/synaptic:/usr/sbin/nologin" >> "$R/etc/passwd"

echo "[3/5] first-boot identity mint"
cat > "$R/usr/local/synaptic/firstboot.sh" <<'EOF'
#!/bin/bash
# Appliance first-boot identity mint. Prints the syn1 ADDRESS only (public).
# FAIL-LOUD: set -e so a failed keygen can never be papered over by the
# ExecStartPost success marker (learned on the first pilot boot 2026-11-08 —
# keygen aborts non-interactively on the --no-encrypt confirm prompt and the
# unit still "Finished", leaving /data/keys empty + a bogus firstboot-ok).
set -euo pipefail
export LD_LIBRARY_PATH=/usr/local/synaptic/lib
mkdir -p /data/keys /data/state /data/tmp
enc=/data/keys/validator.key.enc; plain=/data/keys/validator.key
if [ -s "$enc" ] || [ -s "$plain" ]; then echo "[firstboot] identity exists"; exit 0; fi
if [ -s /data/provisioning/passphrase ]; then
  chmod 600 /data/provisioning/passphrase 2>/dev/null || true
  SYNAPTIC_KEY_PASSPHRASE="$(cat /data/provisioning/passphrase)" \
    /usr/local/synaptic/bin-generate-validator-key /data/keys/validator.key
  # The env file lives on /DATA (writable split), not /etc/synaptic — the root
  # filesystem is READ-ONLY and a /etc write kills firstboot mid-mint
  # (boot-proof #4 lesson, 2026-11-08: .key.enc minted, env write failed,
  # marker never touched). Files under /data also survive ProtectSystem=strict.
  umask 077
  printf 'SYNAPTIC_KEY_PASSPHRASE=%s\n' "$(cat /data/provisioning/passphrase)" \
    > /data/provisioning/synaptic.env
  chmod 600 /data/provisioning/synaptic.env
  chown synaptic:synaptic "$enc" && echo "[firstboot] encrypted keystore $enc + env /data/provisioning/synaptic.env"
else
  # keygen's --no-encrypt confirmation is an unconditional stdin read_line
  # (generate-validator-key.rs L59-64) — no env escape exists, so a non-
  # interactive firstboot answers the prompt by pipe. The WARNING banner
  # above is still printed by the binary itself.
  printf 'yes\n' | /usr/local/synaptic/bin-generate-validator-key --no-encrypt /data/keys/validator.key
  chown synaptic:synaptic "$plain"
  echo "[firstboot] WARNING: UNENCRYPTED key — add /data/provisioning/passphrase for encrypted mode"
fi
chown -R synaptic:synaptic /data/state /data/tmp
# keys dir: owned by the service user, 0700 — NOT root+0700 (that hides the
# dir from the validator's User=synaptic `ls` selector and the node dies in a
# restart loop on empty --validator-key: boot-proof #3 lesson, 2026-11-08).
chown synaptic:synaptic /data/keys; chmod 700 /data/keys
echo "[firstboot] done"
EOF
chmod 755 "$R/usr/local/synaptic/firstboot.sh"

echo "[4/5] systemd units (SATA=0 law baked in)"
cat > "$R/etc/systemd/system/synaptic-firstboot.service" <<'EOF'
[Unit]
Description=SynapticChain Appliance — first-boot identity mint
ConditionPathExists=!/data/state/firstboot-ok
[Service]
Type=oneshot
ExecStart=/usr/local/synaptic/firstboot.sh
ExecStartPost=/bin/touch /data/state/firstboot-ok
RemainAfterExit=yes
[Install]
WantedBy=multi-user.target
EOF
cat > "$R/etc/systemd/system/synaptic-validator.service" <<'EOF'
[Unit]
Description=SynapticChain Appliance Validator Node
After=network.target synaptic-firstboot.service
Requires=synaptic-firstboot.service
[Service]
Type=simple
User=synaptic
Group=synaptic
WorkingDirectory=/data/state
# deploy-validator.sh ships SYNAPTIC_SATA_ENABLED=1 — the node parses =1 as
# opt-IN ON (orchestrator.rs ~L513); the 10-14 regression class. SATA is OFF
# by estate law; MUST stay 0.
Environment=SYNAPTIC_SATA_ENABLED=0
EnvironmentFile=-/data/provisioning/synaptic.env
ExecStart=/bin/sh -c 'exec /usr/local/synaptic/run.sh --mode validator --data-dir /data/state --rpc-port 18545 --p2p-port 19000 --validator-key "$(ls /data/keys/validator.key* 2>/dev/null | head -1)" --log-level info'
Restart=always
RestartSec=10
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/data/state /data/keys /data/tmp
StandardOutput=journal
[Install]
WantedBy=multi-user.target
EOF
ln -sfn ../synaptic-firstboot.service "$R/etc/systemd/system/multi-user.target.wants/synaptic-firstboot.service"
ln -sfn ../synaptic-validator.service "$R/etc/systemd/system/multi-user.target.wants/synaptic-validator.service"
# genesis lives in the node's WorkingDirectory (fail-loud law: no genesis in cwd = refusal at init)
cp "$R/etc/synaptic/genesis.toml" "$R/data/state/genesis.toml"
chown -R synaptic:synaptic "$R/data"

echo "[5/5] squashfs + manifest"
mksquashfs "$R" "$OUT/appliance.squashfs" -comp zstd -noappend -all-root -quiet >/dev/null
{
  sha256sum "$OUT/appliance.squashfs" | awk '{print $1"  appliance.squashfs"}'
  # md5-8 is genuinely md5 (sha256sum prefix was labeled md5-8 in the first
  # builds — caught 2026-11-08 cross-checking against the zeta transfer
  # verification, which proved the real md5-8 = 6991d65d).
  echo "md5-8: $(md5sum "$OUT/appliance.squashfs" | cut -c1-8)"
} > "$OUT/MANIFEST.sha256"
echo "== done: $OUT/appliance.squashfs =="
cat "$OUT/MANIFEST.sha256"
du -sh "$OUT/appliance.squashfs"
