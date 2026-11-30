# Product — Haunted Bot Workshop

> Direction change (2026-11-30, final): the site becomes **Haunted Bot Workshop** (working name). Active spec: `.kiro/specs/bot-workshop/`. Superseded: `.kiro/specs/haunted-bt4/` (except carry-overs) and `.kiro/specs/phantom-forge/`.

## What it is

Every visitor builds and generates their own cute Halloween bot. They pick a head, body, accessories, main colour, eye colour and expression. They see it live in 3D, press Generate, and get a name, a one-line personality, a downloadable card image and a share link that reproduces the same bot.

Kiroween 2026 Costume Contest entry. Judges must be able to use it free, with no account. The visitor's bot is the "costume". Deadline: 2026-12-04 07:00 JST.

## Visual style

Described in words only. Never name a site or product as a reference.
- Chunky, cute, clay / vinyl-toy 3D characters.
- Big heads, rounded bodies, stubby limbs, big expressive eyes.
- Soft matte materials, soft lighting.
- Original characters only.

## Palette: Pumpkin Night (unchanged)

| Role | Colour |
|------|--------|
| Night background | `#120a1c` (deeper `#0a0612`) |
| Pumpkin orange | `#ff7a1a`. Primary accent: key light, CTAs |
| Witch purple | `#7d3cff`. Rim light, secondary accent |
| Toxic green | `#8cff3a`. Glowing eyes and core, small highlights only |
| Moonlight | `#f4e3b0`. Moon, warm text highlights |
| Body text | about `#f2ece0`; muted text is a warm grey |

## Scope v1

- Part library (heads: pumpkin, ghost, bat; bodies: round robot, floating ghost, small bat; accessories: witch hat, cape, candy bucket, scarf, bolts; colour-changeable glowing eyes) modelled in Blender via MCP, in one GLB under 2 MB, untextured clay materials.
- Builder with live preview, Ghost Vision (x-ray), teardown, lighting presets.
- Generate: deterministic bot, compact URL code, name and personality (optional Workers AI with a local offline fallback), card PNG.
- Share view for a share link.
- Stretch: gallery of recent bots in D1.
- Carried over from BT-4: Ghost Vision, lighting presets, heartbeat core, reduced motion, i18n zh/en. BT-4 may remain as a legacy "founder bot" page only if cheap.

## Aesthetic rules

- Premium and charming, not noisy. Dark purple-black scene, orange key light, purple rim light.
- Spooky elements (low fog, moon, glowing eyes and core) must serve function: frame the bot, guide the eye, or show state.
- Typography: Archivo (latin) + Noto Sans TC, already loaded. No new web fonts.

## Brand rule (keep)

No third-party brand names anywhere in the repository or deployed site (all pages, `i18n.js`, scripts, `market.js`, README). The live price panel must be removed. Names of parts and modules stay neutral and generic. The only exception is PROVENANCE.md where honesty requires it.

## Provenance rule (keep)

PROVENANCE.md must stay accurate. Extend only, never rewrite or omit pre-Kiro entries. Every file changed by Kiro after commit 1 must be trackable in git history. Do not backfill pre-Kiro history. The Blender-built part library and AI-assisted work are recorded in dated entries.

## Non-goals

- No GLB upload by visitors, no accounts, no payments.
- No free-text input sent to AI (enum values only).
- No new dependencies at runtime. three.js stays 0.170.0 via the importmap. Dev-only `fast-check` under `tests/`.
- No new web fonts.
