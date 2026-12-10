---
name: invisible-skill
version: 1.0.0
description: Toggleable "Invisible Skill" pattern for any website. Uses RFC 9110 Accept-header content negotiation and Link discovery headers so AI agents and CLIs automatically discover and fetch /SKILL.md while human browsers stay cleanly on the visual UI — with a 1-command ON/OFF toggle.
---

# Invisible Skill — Toggleable Agent-First Web Discovery (`v1.0.0`)

> **What This Solves:** Any website can expose a machine-readable `/SKILL.md` (API surface, onboarding, payment/402 endpoints, schemas) that AI agents automatically discover and fetch — while optionally keeping `/SKILL.md` **invisible** to human browsers (redirecting `Accept: text/html` browsers to `/` or `/docs.html`), with an instant **ON / OFF** toggle.

---

## 1. How It Works (Clean RFC 9110 Content Negotiation)

1. **Silent Discovery Header on `/`:** Add `Link: </SKILL.md>; rel="agent-skill"; type="text/markdown"` on the root HTML response. Human browsers ignore `Link` headers completely; AI agents inspecting response headers immediately discover `/SKILL.md` on their first `HEAD /` or `GET /`.
2. **Toggle Modes for `/SKILL.md`:**
   - **`INVISIBLE = ON` (Agent-Only Mode):**
     - Requests sending `Accept: text/html` (human browsers) receive `302` → `/docs.html` (or `/`) — zero raw markdown clutter in browser tabs.
     - Requests from AI agents, `curl`, `fetch()`, or clients sending `Accept: text/markdown`, `Accept: text/plain`, `Accept: */*`, or `X-Agent-Skill: 1` receive `200 OK` (`Content-Type: text/markdown; charset=utf-8`) with the full `SKILL.md`.
   - **`INVISIBLE = OFF` (Visible Mode):**
     - Both human browsers and AI agents receive `200 OK` (`Content-Type: text/plain; charset=utf-8`) rendered inline.

*(Note: This uses standard HTTP `Accept` content negotiation + `Vary: Accept`. Never use this to serve deceptive content to search crawlers; keep the skill's facts 100% consistent with your public docs.)*

---

## 2. Drop-In Implementation: Nginx (with ON/OFF Toggle)

### Step 1 — Add `map` in `/etc/nginx/conf.d/invisible-skill.conf`

```nginx
# Toggle: set $invisible_skill_mode to "on" (agent-only) or "off" (visible to browsers too)
map $http_accept $skill_is_browser {
    default          0;
    "~*text/html"    1;
}
```

### Step 2 — Add inside your `server { ... }` block

```nginx
# Advertise /SKILL.md silently to agents via HTTP Link header
add_header Link '</SKILL.md>; rel="agent-skill"; type="text/markdown"' always;

location = /SKILL.md {
    set $invisible_skill_mode "on"; # <-- TOGGLE: "on" (agent-only) | "off" (visible to all)

    # Allow explicit override header for debugging or agent frameworks
    if ($http_x_agent_skill = "1") {
        set $invisible_skill_mode "off";
    }

    set $skill_action "${invisible_skill_mode}:${skill_is_browser}";
    if ($skill_action = "on:1") {
        return 302 /docs.html;
    }

    add_header Vary "Accept" always;
    default_type "text/plain; charset=utf-8";
    try_files $uri =404;
}
```

### Step 3 — 1-Command Toggle (`ON` / `OFF`)

```bash
# Turn Invisible Skill ON (agents see /SKILL.md; browsers redirect cleanly to /docs.html)
sed -i 's/set \$invisible_skill_mode "off";/set \$invisible_skill_mode "on";/' /etc/nginx/sites-available/delta-gateway.conf && nginx -t && systemctl reload nginx

# Turn Invisible Skill OFF (both humans & agents read /SKILL.md inline)
sed -i 's/set \$invisible_skill_mode "on";/set \$invisible_skill_mode "off";/' /etc/nginx/sites-available/delta-gateway.conf && nginx -t && systemctl reload nginx
```

---

## 3. Drop-In Implementation: Cloudflare Worker / Next.js Middleware

### Cloudflare Worker
```js
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === "/SKILL.md") {
      const invisible = (env.INVISIBLE_SKILL || "on") === "on";
      const isBrowser = (req.headers.get("accept") || "").includes("text/html");
      const forceAgent = req.headers.get("x-agent-skill") === "1";
      if (invisible && isBrowser && !forceAgent) {
        return Response.redirect(new URL("/docs.html", url), 302);
      }
      const res = await fetch(req);
      const h = new Headers(res.headers);
      h.set("content-type", "text/plain; charset=utf-8");
      h.set("vary", "Accept");
      return new Response(res.body, { status: res.status, headers: h });
    }
    const res = await fetch(req);
    const h = new Headers(res.headers);
    h.append("link", '</SKILL.md>; rel="agent-skill"; type="text/markdown"');
    return new Response(res.body, { status: res.status, headers: h });
  },
};
```

### Next.js (`middleware.ts`)
```ts
import { NextResponse, type NextRequest } from 'next/server'

export function middleware(req: NextRequest) {
  if (req.nextUrl.pathname === '/SKILL.md') {
    const invisible = process.env.INVISIBLE_SKILL !== 'off'
    const isBrowser = (req.headers.get('accept') || '').includes('text/html')
    const forceAgent = req.headers.get('x-agent-skill') === '1'
    if (invisible && isBrowser && !forceAgent) {
      return NextResponse.redirect(new URL('/docs.html', req.url), 302)
    }
  }
  const res = NextResponse.next()
  res.headers.append('Link', '</SKILL.md>; rel="agent-skill"; type="text/markdown"')
  return res
}
```

---

## 4. Verification Commands

```bash
# 1. Agent / CLI request (always returns 200 + raw SKILL.md)
curl -sI -H "Accept: text/markdown" https://synapticchain.xyz/SKILL.md

# 2. Human browser request (returns 302 -> /docs.html when ON; 200 text/plain when OFF)
curl -sI -H "Accept: text/html" https://synapticchain.xyz/SKILL.md

# 3. Silent discovery check on root /
curl -sI https://synapticchain.xyz/ | grep -i "^link:"
```
