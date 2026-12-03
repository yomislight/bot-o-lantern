# Product — Bot-o-Lantern

> Direction (2026-11-30, owner-approved): **Bot-o-Lantern**. Active spec: `.kiro/specs/bot-workshop/`. Superseded: `haunted-bt4`, `phantom-forge`.

## What it is

Pitch: **Give your AI bot a body.** A mad-scientist lab where you assemble a chunky 3D mascot, pull the lever to bring it to life, and claim it with a serial (`Bot-o-Lantern #0042`), name, tagline, tier and downloads. Kiroween 2026 Costume Contest entry; free, no account. Deadline 2026-12-04 07:00 JST.

## Users

People who publish AI bots (bot marketplaces, chat-app bots, support bots), indie devs, small brands and streamers who need a distinctive mascot but cannot do 3D.

## Flow (every spooky element is a step)

1. **Assembly table**: pick a whole character (one of seven, one for every night of the week: pumpkin, ghost, bat, mummy, black cat, skeleton, zombie; tonight's is marked), then dress it: a themed costume (three per character) or single wardrobe items for hat, face, neck, hand and back, plus eye glow, finish and mood. No recolouring: every character keeps its original texture. Items attach with a stitch animation.
2. **Power on**: pull the lever, lightning strikes, the bot wakes (eyes light, look at the cursor). This is the Generate action. Two modes: Build (your recipe) and Random summon (rolls a serial, special reveal for legendary).
3. **Claim**: the bot steps out with serial, name, tagline, tier, traits and downloads.

## Collectible mechanics

Traits with tiers (common / rare / legendary). Legendary = shader finishes: golden pumpkin, holographic ghost, glow-in-the-dark bat. A serial maps deterministically to traits (seeded PRNG). Tier is shown on the card. Bots are free display avatars: no accounts, payments, ownership or trading, and no crypto vocabulary anywhere.

## Scope

- MVP: part library from image-to-3D bots (seven kinds in weekday order: pumpkin, ghost, bat, mummy, cat, skeleton, zombie) split by `tools/asset-pipeline/split_bot.py` into head / body with sockets; recipe `{kind, eye, finish, head, face, neck, hand, back, mood}` (kind has 7 values; no cross-kind parts, no colour tint, build code version 4); slot items come from a per-kind wardrobe (`WARDROBE` in `bots.js`) and are procedural three.js clay-style props, except the witch hat (`public/models/acc/hat_witch.glb`); three named costumes per kind; eye glow and finish are shader uniforms. Kinds load on demand. Landing: a bot wall of 35 serials (five per kind) from `wallSerials()`, as pre-rendered images in `public/img/wall/`. Claim outputs: transparent PNG avatar (512, 1024), landscape cover card, share link (serial or build code), one-line iframe embed of `embed.html`.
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

1. **No cross-character mixing.** Pumpkin, ghost and bat are each whole (seven kinds from decision 6, same rule). Customisation happens inside a character: palette, eye glow, finish (jelly gloss, vinyl matte, glow), accessories, mood (palette and accessories were replaced by the wardrobe in decision 5). Head, body and item no longer cross kinds in any UI copy.
2. **Two moods.** Landing (`index.html`) stays dark and dramatic (approved). The build lab (`build.html`) becomes a bright "pastel specimen lab" (next run).
4. **Approach A (2026-11-30 night):** keep the bright pastel lab with three whole characters (pumpkin, ghost, bat) and in-character DIY. The "one base bot + helmets" kit (`public/models/kit`, `tools/asset-pipeline/prep_kit.py`) is parked and must not be wired.
3. **English first.** Default language is `en` everywhere unless the visitor saved `zh` (saved preference and `?lang=` win). English copy is the source of truth.

5. **Wardrobe replaces palette (2026-12-01).**
   - Colour recolouring is removed. The palette tint left patchy colour (the original purple hands, buttons and lanterns showed through). Every character keeps its original texture.
   - Customisation is per-character dress-up, themed per character, with three named costumes per character (it is a Costume Contest). Items are procedural three.js clay-style props; the image-to-3D accessory conversions mostly broke, and only `hat_witch.glb` survived and is kept.
   - Parts are head-only: `part_head` + `part_body` (commit 99ee115). Some props are baked into the base meshes and cannot be removed: the pumpkin's head includes a witch hat and its right hand holds a candy bucket; the ghost's right hand holds a lantern; the bat has wings and big ears. Wardrobe slots work around them: the pumpkin's head slot decorates its baked hat ("Hat charm"), the bat has no back slot, and the free hand is the character's LEFT hand on all three kinds.
   - Souls (personality) and naming come later. Mood stays as it is.

6. **Seven kinds, one for every night of the week (2026-12-01 night).** Kinds go from 3 to 7 in a fixed weekday order: Mon pumpkin, Tue ghost, Wed bat, Thu mummy, Fri cat, Sat skeleton, Sun zombie. Tonight's bot is the kind for the visitor's local weekday, marked in the lab picker and on the wall. Decision 1 (no cross-character mixing) and decision 5 (wardrobe, no recolouring) apply to all seven. The four new kinds are made with the same pipeline (concept image, image-to-3D, `split_bot.py`) and each has its own wardrobe and three costumes (spec: R22, design §22). Stage colours: mummy `#F5E6C4`, cat `#DCE6FA`, skeleton `#FADADF`, zombie `#DDF5C9`. Build code version 4. Kinds load on demand, and the lab picker shows pre-rendered images.
7. **Bot wall (2026-12-01 night).** The landing gets a plain 2D section after chapter 05, "Seven nights, thirty-five bots.": seven weekday columns of five serials each, as pre-rendered tiles that open `build.html#s=<serial>`. Tonight's column is highlighted. The tiles come from a dev-only render page (`tools/wall/render.html`), not from live WebGL (spec: R23, design §23). No accounts, no ownership: tiles are display serials only.
