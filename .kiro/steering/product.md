# Product — Haunted BT-4

> Direction change (2026-11-30): the Phantom Forge generator is cancelled. The spec in `.kiro/specs/phantom-forge/` is superseded.

## What it is

Haunted BT-4 is the Halloween edition of the existing BT-4 robot site (`index.html` story mode, `play.html` configurator). The 3D robot, scroll story, x-ray, teardown, module highlight and bilingual copy stay. The scene, lighting and UI colours change to a Halloween look.

Kiroween 2026 Costume Contest entry. Judges must be able to use it free. The robot is the "costume".

## Palette: A - Pumpkin Night

| Role | Colour |
|------|--------|
| Night background | `#120a1c` (deeper `#0a0612`) |
| Pumpkin orange | `#ff7a1a`. Primary accent: key light, CTAs, headline highlights |
| Witch purple | `#7d3cff`. Rim light, secondary accent, lines |
| Toxic green | `#8cff3a`. Glowing core, eyes/visor, small highlights only |
| Moonlight | `#f4e3b0`. Moon, warm text highlights |
| Body text | light, about `#f2ece0`; muted text is a warm grey |

The earlier single-green look was rejected by the owner as ugly and unrelated to the robot.

## Aesthetic rules

- Premium, not cartoonish. Dark purple-black scene, orange key light, purple rim light.
- Spooky elements (low purple fog, moon, glowing eyes and core) must serve function: they frame the robot, guide the eye, or show state. No decoration for its own sake.
- The white robot must still read clearly against the dark scene.
- Typography: Archivo (latin) + Noto Sans TC, already loaded. No new web fonts.
- No third-party brand names anywhere in the repository or deployed site (all pages, `i18n.js`, `robot.js`, `market.js`). Remove references to Grok, xAI, Binance, Bot Store, TradingView, Hyperliquid. The live price panel in `market.js` must be removed. The four BT-4 module names must be neutral generic names.

## Non-goals

- No generator, no GLB upload, no Workers AI, no new API endpoints.
- No authentication, accounts or paid tier.
- No new dependencies. three.js stays 0.170.0 via the importmap.
- No new web fonts.

## Provenance obligation

PROVENANCE.md must stay accurate. Every file changed by Kiro after commit 1 must be trackable in git history. Do not backfill pre-Kiro history.
