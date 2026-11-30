# Product — Bot-o-Lantern

> Direction (2026-11-30, owner-approved): **Bot-o-Lantern**. Active spec: `.kiro/specs/bot-workshop/`. Superseded: `haunted-bt4`, `phantom-forge`.

## What it is

Pitch: **Give your AI bot a body.** A mad-scientist lab where you assemble a chunky 3D mascot, pull the lever to bring it to life, and claim it with a serial (`Bot-o-Lantern #0042`), name, tagline, tier and downloads. Kiroween 2026 Costume Contest entry; free, no account. Deadline 2026-12-04 07:00 JST.

## Users

People who publish AI bots (bot marketplaces, chat-app bots, support bots), indie devs, small brands and streamers who need a distinctive mascot but cannot do 3D.

## Flow (every spooky element is a step)

1. **Assembly table**: pick a whole character (pumpkin, ghost, bat), then DIY inside it: palette (body and arms), eye glow, finish, accessory, mood. Parts attach with a stitch animation.
2. **Power on**: pull the lever, lightning strikes, the bot wakes (eyes light, look at the cursor). This is the Generate action. Two modes: Build (your recipe) and Random summon (rolls a serial, special reveal for legendary).
3. **Claim**: the bot steps out with serial, name, tagline, tier, traits and downloads.

## Collectible mechanics

Traits with tiers (common / rare / legendary). Legendary = shader finishes: golden pumpkin, holographic ghost, glow-in-the-dark bat. A serial maps deterministically to traits (seeded PRNG). Tier is shown on the card. Bots are free display avatars: no accounts, payments, ownership or trading, and no crypto vocabulary anywhere.

## Scope

- MVP: part library from image-to-3D bots (pumpkin, ghost, bat) split by `tools/asset-pipeline/split_bot.py` into head / body / arms with sockets; recipe `{kind, palette, eye, finish, accessory, mood}` (no cross-kind parts); palette tints body and arms, eye glow and finish are shader uniforms; accessories are procedural or GLBs in `public/models/acc/`. Claim outputs: transparent PNG avatar (512, 1024), landscape cover card, share link (serial or build code), one-line iframe embed of `embed.html`.
- Stretch, in order: persona prompt (Workers AI, local fallback), wake-up clip (WebM), GLB download + phone AR, D1 gallery wall with tier filter.
- Carried over: Ghost Vision, lighting presets, reduced motion, i18n zh/en.
- Roadmap (README only): Halloween is the first costume pack.

## Visual style (words only, never name a site or product)

Chunky, cute clay / vinyl-toy 3D. Big heads, rounded bodies, stubby limbs, big expressive eyes, soft matte materials, soft light. Original characters only.

## Palette: Pumpkin Night

| Role | Colour |
|------|--------|
| Night background | `#120a1c` (deeper `#0a0612`) |
| Pumpkin orange | `#ff7a1a`, primary accent, key light, CTAs |
| Witch purple | `#7d3cff`, rim light, secondary accent |
| Toxic green | `#8cff3a`, glowing eyes, small highlights only |
| Moonlight | `#f4e3b0`, warm text highlights |
| Body text | about `#f2ece0`; muted text is a warm grey |

Premium and charming, not noisy. Type: Archivo + Noto Sans TC (already loaded), no new fonts.

## Rules (keep)

- No third-party brand names anywhere except PROVENANCE.md.
- PROVENANCE.md is extend-only; image-to-3D sources and AI-assisted work get dated entries. Every Kiro change after commit 1 must be traceable in git.

## Non-goals

No GLB upload, accounts, payments or trading. No free-text sent to AI in the MVP. No new runtime dependencies (three.js 0.170.0 via importmap; dev-only `fast-check` under `tests/`). No new web fonts.

## Owner decisions (2026-11-30, recorded)

1. **No cross-character mixing.** Pumpkin, ghost and bat are each whole. Customisation happens inside a character: palette, eye glow, finish (jelly gloss, vinyl matte, glow), accessories, mood. Head, body and item no longer cross kinds in any UI copy.
2. **Two moods.** Landing (`index.html`) stays dark and dramatic (approved). The build lab (`build.html`) becomes a bright "pastel specimen lab" (next run).
4. **Approach A (2026-11-30 night):** keep the bright pastel lab with three whole characters (pumpkin, ghost, bat) and in-character DIY. The "one base bot + helmets" kit (`public/models/kit`, `tools/asset-pipeline/prep_kit.py`) is parked and must not be wired.
3. **English first.** Default language is `en` everywhere unless the visitor saved `zh` (saved preference and `?lang=` win). English copy is the source of truth.
