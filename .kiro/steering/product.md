# Product — Phantom Forge

## What it is

Phantom Forge is a haunted 3D product-website generator. A user enters product info (name, description, audience, brand color), picks a built-in sample model or uploads a GLB, and the tool generates a live product site — complete with bilingual copy, lighting, and part annotations — without any coding.

The generator UI is a "summoning workshop": spooky aesthetic serves a real function. Dark, foggy, ghost-green (#19c27f). Premium, not cartoonish.

## Submission context

Kiroween 2026 Costume Contest entry. Judges must be able to use it free. The existing BT-4 robot serves as the first sample model in the library.

## User flow

1. **Forge page** (`forge.html`) — user fills a form: product name, description, target audience, brand color. Selects a built-in sample model or uploads a GLB.
2. **Generate** — the form POSTs to `/api/generate`, which calls Cloudflare Workers AI (LLM). The LLM returns a JSON site spec: zh/en copy, section order, part annotations (up to 46 parts), lighting preset, and color palette.
3. **Preview** — the existing three.js engine (`robot.js`) renders the spec as a live product page inside the forge. All the existing BT-4 interactions (X-ray, teardown, lighting lab) work on the generated model.
4. **Export / share** — the user can export a self-contained static site (HTML + spec JSON + GLB), or get a shareable URL that loads the spec from a D1-backed endpoint.

## Aesthetic rules

- Dark backgrounds, fog, ghost-green accents only. No bright cartoon colors.
- Spooky elements (floating particles, dim glows, arcane form labels) must reinforce the UI function — they are not decoration for its own sake.
- Typography: Archivo (latin) + Noto Sans TC (Chinese), already loaded. No new web fonts.
- No third-party brand names anywhere: remove all references to Grok, xAI, Binance, Bot Store, TradingView, Hyperliquid from every file touched by Phantom Forge work.

## Non-goals

- No authentication or user accounts.
- No paid tier or rate-limited features beyond what the Workers AI free tier imposes.
- No custom domain or asset CDN — Cloudflare Pages free tier only.
- No backend image generation or 3D model synthesis (the asset pipeline in `tools/` is offline; it is not part of the deployed product).

## Provenance obligation

PROVENANCE.md must stay accurate. Every file added or substantially changed by Kiro after commit 1 must be trackable in git history. Do not backfill pre-Kiro history.
