# Provenance & Disclosure

This file records honestly how BT-4 was built, as required by the Kiroween 2026
Official Rules ("must disclose any other pre-existing code or work incorporated
into the Project").

## Timeline

| Date (JST) | What happened | Tool |
|---|---|---|
| 2026-10-30 | Kiroween 2026 Submission Period opens (09:00 PT) | — |
| 2026-11-19 | Project folder created; concept and planning | Claude Code |
| 2026-11-20 | BT-4 v1–v8 built: three.js viewer, X-ray, 46-part teardown, lighting lab, zh/en copy, Cloudflare Pages + D1 notify form; deployed to bt4-robot.pages.dev | Claude Code |
| 2026-11-23 | This repository created. **Commit 1 = the complete pre-Kiro baseline**, copied unchanged from the 11-20 build (only `wrangler.toml` was rewritten to remove the account-specific D1 id and project name) | Claude Code |
| from 2026-11-23 | All further features are developed in Kiro (see `/.kiro` and git history after commit 1) | Kiro |

Evidence for the pre-Kiro dates: file creation timestamps (all 2026-11-19/20)
and the original Claude Code session logs, available on request. The original
working folder had no git history; this repo starts at the baseline commit.

## What was built before Kiro (Claude Code)

- `public/robot.js` — 3D engine (three.js), model loading, X-ray, teardown, lighting, module picking
- `public/index.html`, `public/play.html`, `public/style.css`, `public/i18n.js` — landing page and play lab
- `public/market.js` — live BTC price panel (Binance public market-data API)
- `functions/api/notify.js`, `schema.sql` — e-mail notify form (Cloudflare Pages Functions + D1)
- `tools/asset-pipeline/*` — Blender + TRELLIS.2 scripts that produced `public/models/bt4_tr.glb`

## Third-party code, tools and assets

| Item | Use | License / terms |
|---|---|---|
| three.js 0.170.0 (incl. GLTFLoader, DRACOLoader, Draco decoder) | 3D rendering, loaded from jsDelivr CDN | MIT |
| Google Fonts: Archivo, Noto Sans TC | Typography | SIL Open Font License 1.1 |
| Microsoft TRELLIS.2 (Hugging Face Space) | Image-to-3D generation of the outer shell | MIT |
| Blender | Part splitting, internal parts, Draco export | GPL (tool only; output is ours) |
| Binance public market-data API | Live price panel | Binance API terms |
| Concept images in `tools/asset-pipeline/reference/` | Input to TRELLIS.2 | AI-generated from our own prompt (`造型設計.md`) — **generator tool: TO CONFIRM** |

## AI tools used

- **Claude Code** (Anthropic) — all code before commit 1.
- **Kiro** — all development after commit 1; specs, steering, hooks in `/.kiro`.
