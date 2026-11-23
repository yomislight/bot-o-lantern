# Product — Phantom Forge

## What it is

Phantom Forge is a haunted 3D product-website generator. A user enters product info (name, description, audience, brand color), picks a built-in sample model or uploads a GLB, and the tool generates a live product site — complete with bilingual copy, lighting, and part annotations — without any coding.

The generator UI is a "summoning workshop": spooky aesthetic serves a real function. Dark, foggy, ghost-green (#19c27f). Premium, not cartoonish.

## Submission context

Kiroween 2026 Costume Contest entry. Judges must be able to use it free. The existing BT-4 robot serves as the first sample model in the library.

## User flow

1. **Forge page** (`forge.html`) — user fills a form: product name, description, target audience, brand color. Selects a built-in sample model or uploads a GLB.
2. **Generate** — the form POSTs to `/api/generate`, which calls Cloudflare Workers AI (LLM). The LLM returns a JSON site spec: zh/en copy, section order, part annotations (up to 46 parts), lighting preset, and color palette.
3. **Preview** — the existing three.js engine (`robot.js`) renders the spec as a live product page inside the forge. X-ray and lighting work for every model. Teardown works only when the GLB already contains separate named mesh nodes; the UI detects this automatically and disables the teardown tab with a clear explanatory message for single-mesh uploads. Only the built-in BT-4 sample has curated 46-part annotations; uploaded models use their own node names.
4. **Export / share** — the user can export a self-contained static site (HTML + spec JSON + GLB), or get a shareable URL that loads the spec from a D1-backed endpoint.

## Uploaded GLB feature contract

- **Guaranteed for all uploads:** X-ray mode and all lighting presets.
- **Teardown (node-explode):** supported only when the GLB already contains separate named mesh nodes. Split by those nodes; cap the count at 80. Do not attempt to split geometry programmatically.
- **Single-mesh uploads:** teardown tab is disabled with a clear UI message explaining the limitation. The UI must never fail silently — it must inform.
- **Part annotations:** only the built-in BT-4 sample has curated 46-part annotations. Uploaded models receive no pre-written annotations; any annotations come from the GLB node names as-is.

## Aesthetic rules

- Dark backgrounds, fog, ghost-green accents only. No bright cartoon colors.
- Spooky elements (floating particles, dim glows, arcane form labels) must reinforce the UI function — they are not decoration for its own sake.
- Typography: Archivo (latin) + Noto Sans TC (Chinese), already loaded. No new web fonts.
- No third-party brand names anywhere in the repository or deployed site. This applies to all pages, including the existing BT-4 pages (`index.html`, `play.html`, `i18n.js`, `robot.js`, `market.js`). Remove all references to Grok, xAI, Binance, Bot Store, TradingView, Hyperliquid. The live price panel in `market.js` must be removed; the four BT-4 module names must become neutral generic names.

## Non-goals

- No authentication or user accounts.
- No paid tier or rate-limited features beyond what the Workers AI free tier imposes.
- No custom domain or asset CDN — Cloudflare Pages free tier only.
- No backend image generation or 3D model synthesis (the asset pipeline in `tools/` is offline; it is not part of the deployed product).

## Provenance obligation

PROVENANCE.md must stay accurate. Every file added or substantially changed by Kiro after commit 1 must be trackable in git history. Do not backfill pre-Kiro history.
