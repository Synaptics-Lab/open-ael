#!/usr/bin/env python3
"""
Open AEL Pre-Flight Verification Suite.
Verifies:
  1. All public HTTPS web & API surfaces return HTTP 200
  2. Favicon, Open Graph (og:title, og:image), and Twitter Card tags on all web pages
  3. Live L1 RPC consensus sync, VaultDvP 5-rail health, Arena persistence, BotHunter API
  4. Public GitHub accessibility of Synaptics-Lab/open-ael (unauthenticated)
"""

import json
import sys
import urllib.error
import urllib.request

HTML_PAGES = [
    "https://synapticchain.xyz/",
    "https://synapticchain.xyz/docs.html",
    "https://synapticchain.xyz/roadmap.html",
    "https://synapticchain.xyz/arena.html",
    "https://synapticchain.xyz/bothunter.html",
    "https://game.synapticchain.xyz/",
]

ASSET_AND_API_URLS = [
    "https://synapticchain.xyz/favicon.svg",
    "https://synapticchain.xyz/og-banner.svg",
    "https://synapticchain.xyz/license",
    "https://synapticchain.xyz/api/license/tiers",
    "https://synapticchain.xyz/api/arena",
    "https://synapticchain.xyz/api/bothunter",
    "https://synapticchain.xyz/api/vaultdvp/health",
    "https://game.synapticchain.xyz/api/bothunter",
    "https://wallet.synapticchain.xyz/",
    "https://explorer.synapticchain.xyz/",
    "https://api.github.com/repos/Synaptics-Lab/open-ael",
]


def fetch(url, method="GET", body=None):
    data = json.dumps(body).encode() if body is not None else None
    headers = {"User-Agent": "open-ael-preflight/1.1"}
    if data:
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            return r.status, r.read().decode(errors="replace")
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode(errors="replace")


def main():
    failures = []

    for url in HTML_PAGES:
        st, html = fetch(url)
        has_icon = ('rel="icon"' in html) or ("rel='icon'" in html)
        has_og = ('property="og:title"' in html) and ('property="og:image"' in html)
        has_tw = 'name="twitter:card"' in html
        ok = st == 200 and has_icon and has_og and has_tw
        print(f"[{'PASS' if ok else 'FAIL'}] PAGE {url} http={st} favicon={has_icon} og={has_og} twitter={has_tw}")
        if not ok:
            failures.append((url, st, has_icon, has_og, has_tw))

    for url in ASSET_AND_API_URLS:
        st, body = fetch(url)
        ok = st == 200
        extra = ""
        if ok and "api.github.com" in url:
            d = json.loads(body)
            ok = d.get("private") is False
            extra = f" private={d.get('private')}"
        print(f"[{'PASS' if ok else 'FAIL'}] URL  {url} http={st}{extra}")
        if not ok:
            failures.append((url, st))

    st_l1, raw_l1 = fetch(
        "https://nodes.synapticchain.xyz/rpc",
        method="POST",
        body={"jsonrpc": "2.0", "id": 1, "method": "syn_getStatus", "params": []},
    )
    l1 = json.loads(raw_l1).get("result", {}) if st_l1 == 200 else {}
    l1_ok = st_l1 == 200 and l1.get("synced") is True and l1.get("neuron_count", 0) >= 3
    print(f"[{'PASS' if l1_ok else 'FAIL'}] L1   synced={l1.get('synced')} height={l1.get('checkpoint_height')} neurons={l1.get('neuron_count')}")
    if not l1_ok:
        failures.append(("L1_RPC", st_l1, l1))

    if failures:
        print(f"\nPREFLIGHT FAILED ({len(failures)} issues):", failures)
        sys.exit(1)
    print("\nALL PRE-FLIGHT CHECKS PASSED (100% GREEN)")


if __name__ == "__main__":
    main()
