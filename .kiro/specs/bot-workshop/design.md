# Design: Bot-o-Lantern (v1)

## 1. Overview
Static site, no build step, three.js 0.170.0 (importmap).

```
index.html (landing) ─► build.html  lab: table → lever → claim
                          ├ workshop.js  scene, parts, stitch, lever, lightning, wake
                          ├ bots.js      pure: traits(serial), recipe, encode/decode, tiers, names
                          ├ engine.js    lights, fog/moon (optional), xray, helpers (from robot.js)
                          └ claim.js     PNG avatar, cover card, share, embed snippet
                       embed.html       live bot only (uses workshop.js in "embed" mode)
```
Share view = `build.html#s=42` or `#c=<code>`, UI locked to the claim screen. BT-4 pages stay legacy. Extraction into `engine.js` only if under ~1 h; otherwise copy needed blocks.

## 2. Part library
Pipeline: image-to-3D bot per kind → `tools/asset-pipeline/split_bot.py` (Blender) splits into `part_head` (hat socket on it), `part_body` (legs included) and, only if the arms are separate islands, `part_arm_L/R`. Held items are separate small parts. Sockets are empties: `socket_head`, `socket_back` on the body; `socket_hand_R` and `socket_hand_L` on the body or arm; `sock_hat` and `sock_eyes` on the head. Output one GLB per kind: `public/models/parts/pumpkin.glb`, `ghost.glb`, `bat.glb` (Draco, each < 4 MB). Nodes: `part_head`, `part_body`, optional `part_arm_L/R`, `part_held`. Held items (candy bucket, wand, lantern, …) are small primitives in the kind's GLB with `userData.socket="socket_hand_R"`; `acc_hat` uses `sock_hat`. Each part has `userData.order` for the head pop-up reveal (§3). No fine teardown offsets.
Cross-kind swap: each body stores `neckScale` and each head `baseScale`; `assemble` fits head to `sock_head` by those values. No manual adjustment.
Tint: `tint_main` and `tint_eye` materials. Main colour multiplies the base texture (kept near-white/grey in source). Eyes are separate emissive meshes where the split provides them, otherwise an emissive mask map.

## 3. Assembly and stitch
`assemble(recipe)`: clone body → clone head to `socket_head` → arms/legs from the body kind → held item in `socket_hand_R` → hat in `sock_hat`. Colours cloned per bot. Swap disposes only the replaced clone.
Stitch animation (~0.5 s): the new part starts 0.25 m off its socket, scale 0.9, flies in with ease-out, then a seam ring (torus with a dashed stitch texture) pulses once at the socket and fades. Reduced motion: snap, no ring.

## 4. Lab flow
1. **Table**: lab bench mesh and a dim warm lamp frame the bot. Dock tabs: Head, Body, Item, Colour, Eyes, Face. Lever on the right of the bench, labelled "Power on".
2. **Power on**: lever rotates (pointer drag or click or Enter). Sequence, 2.2 s: lights dim → coil glow → lightning (3 jagged line meshes, emissive, plus brief `key`/`rim` flash via stored base values) → eyes ramp on. Then eyes track the cursor (head yaw ≤ 35°, eyes follow ray to a plane at z = 2); touch uses slow idle look. Legendary: 4 s, gold/holo flash, finish shader enabled with a ring burst.
3. **Claim**: bot walks forward (0.8 m) on a pedestal, camera dollies in, then the head pops up and settles (≈ 1 s, scale and Y overshoot ≈ 6 %, ease-out; reduced motion snaps). Card overlay slides in: serial, name, tagline, tier badge, trait list, buttons (Avatar 512, Avatar 1024, Cover card, Copy link, Copy embed, Summon again, Edit).

Fog and moon: kept only in the lab backdrop, pumpkin preset.

## 5. Serial, traits, rarity (`bots.js`, pure)
```
recipe = { head:0..2, body:0..2, item:0..N, hat:0|1, color:0..7, eye:0..7, expr:0..3, finish:0..3 }
```
`traits(serial)`: `rng = mulberry32(hash(serial ^ SALT))`; draw each field in fixed order from weighted tables. Target tier weights per trait value: common 70 %, rare 25 %, legendary 5 %. `finish` is the legendary trait: 0 none (≈ 88 %), 1 golden, 2 holographic, 3 glow-in-the-dark (≈ 4 % each); a finish applies only on its kind (golden → pumpkin head, holographic → ghost, glow → bat), otherwise it rerolls to 0. Rare = unusual colours, eye colours, items, hat. Bot tier = max trait tier; shown as common / rare / legendary.
Build mode: the user picks any trait except `finish`; legendary finishes come only from a summon or a serial, so the tier stays meaningful. Build serial = next free local serial; its recipe overrides the table but tier is computed from the recipe by the same tier table.
Build code: 3-bit version, field bits (2+2+4+1+3+3+2+2 = 19), 4-bit check → base64url, 6 chars. `decode` returns `null` on any error; callers use `DEFAULT`.

## 6. Names and tagline
`localName(recipe, lang)`: mulberry32 seeded by packed bits, prefix + suffix by head kind, tagline by trait and item templates. Word lists in `i18n.js` (`name.*`), zh and en, same lengths. Deterministic, no `Math.random`.

## 7. Claim outputs
- **Avatar PNG**: render the bot alone to a `WebGLRenderTarget` or a transparent-clear renderer (`alpha:true`, clear alpha 0, no floor, no fog) at 512 and 1024, `toBlob`, `<a download>`.
- **Cover card**: 1200×630 2D canvas: dark gradient, 1024 avatar, name, tagline, `Bot-o-Lantern #0042`, tier badge, trait chips, site name. Archivo + Noto Sans TC.
- **Share**: `build.html#s=<serial>` for summons, `#c=<code>` for builds. Hash only, server sees nothing.
- **Embed**: `<iframe src="https://<site>/embed.html?c=<code>" width="320" height="400" loading="lazy" title="Bot-o-Lantern"></iframe>` in a copy field, one line.
- Fallback if canvas export fails: open image in a new tab.

## 8. Effects and a11y
Ghost Vision and lighting presets carried from BT-4 (`xrayMat` twin). Teardown is dropped. Reduced motion per R8. Pause on `visibilitychange`. Picking by click on small proxy meshes only. Live region announces "Powering on", "Bot awake: name".

## 9. Legendary shaders
`onBeforeCompile` patches on the tint material, uniform `uTime`: golden = metalness 1, warm env, slow sparkle noise; holographic = view-angle hue shift with fresnel; glow = emissive mask from luminance plus dim base. All guarded by `finish` so common bots pay nothing.

## 10. Stretch design
S1 `/api/persona`: enum recipe plus purpose from a fixed list or ≤ 80-char text stripped to letters/digits/space, output ≤ 400 chars plain text, AI binding, 4 s fallback. S2 `MediaRecorder` on `canvas.captureStream(30)`, WebM, ≤ 6 s. S3 `GLTFExporter` of the assembled bot; `<model-viewer>` is not allowed (new dependency), so AR via a hosted USDZ/GLB link is deferred. S4 D1 `bots(id, serial, code, name, tagline, tier, ip_hash, ts)`, `GET` 24 recent with `?tier=`, `POST` honeypot + 1/60 s per `ip_hash`.

## 11. Kiro setup
Hooks `js-syntax.json`, `brand-scan.json` (also scans for the banned word list, PROVENANCE excluded), agent `blender-3d.json`, `tests/props.test.mjs` with `fast-check` (dev only), README "How Kiro was used".

## 12. Properties
1. `traits(s)` deep-equals itself for all s in 0..9999 and always yields a valid recipe.
2. Over serials 0..9999: tier shares within ±2 points of targets (legendary 5 % ± 1.5).
3. `decode(encode(r))` equals r for all valid recipes; `decode` never throws on arbitrary strings.
4. `STR.zh` and `STR.en` key sets equal; each `name.*` list equal length.
5. `localName` deterministic and non-empty.

## 13. Risks
| Risk | Mitigation |
|---|---|
| Split parts do not fit across kinds | Per-kind scale values, test the 3×3 head/body grid early |
| Image-to-3D texture fights recolour | Keep a tint mask or desaturated base; fall back to flat clay materials |
| Shaders cost time | Golden first; cut holo or glow |
| GLB size | Decimate, one atlas per kind |
| Time | Ship vertical slice with pumpkin only first |


## 14. Desktop companion (`companion`)
- **Button**: on the claim screen, `Take it home`. Its click handler calls `documentPictureInPicture.requestWindow({width:260, height:300})` synchronously, before any `await`, because the API needs a user gesture. If `window.documentPictureInPicture` is undefined or the call throws, it falls back to `window.open('companion.html?b=<code>', 'bo-companion', 'popup,width=280,height=320')`.
- **Recipe transfer**: the pip window is a separate document with no shared JS state. Pass the build code of the current recipe (`encode(recipe)`, which works for summons too). The pip document loads `workshop.js` in `mode:'companion'` with its own `WebGLRenderer` and the same cached `bots.glb`.
- **Behaviour** (all in the companion's own loop):
  - Blink: `setTimeout` with a random 3000–5000 ms delay. The eye scale Y drops to 0.1 for 120 ms.
  - Look: pointer input only arrives while the pointer is over the pip window. Eyes follow it inside the window. A cursor over other apps cannot be read without OS access, so the bot does not follow it there.
  - Doze: `lastInput` is set on pointer or key events. After 60 s the eyes ease to 0.15 open and the sway stops. Any input wakes it.
  - Night glow: `new Date().getHours()` at each frame. Between 20 and 5 inclusive, the eye emissive base is multiplied by 1.6.
- **Cleanup**: on `pagehide` of the pip or popup window, dispose the renderer and clear timers. Rendering pauses on `visibilitychange` as in §8.
- **Pomodoro (stretch)**: state lives in the companion only. A 1 s `setInterval` counts the phase. At the end, the bot bounces and shows a line of i18n text. It uses no Notification API.
- **Unverified**: pip window GLB load time. Measure once on Chrome.

## 15. Stream mascot (`overlay.html`)
- **Page**: `data-mode="overlay"`, `workshop.js` in `mode:'overlay'`. Renderer `alpha:true`, `setClearColor(0x000000, 0)`. Lights as the lab's soft key only, no floor, fog, moon, veil or dock. The canvas is `size` × `size` CSS px, with `size` clamped to 120–800 and default 320.
- **Bob**: root group Y offset `sin(t·2)·0.03` m, always on.
- **Mic**: a small `#mic` button, hidden unless `?ui=1`. The click calls `getUserMedia({audio:true})`, then `AudioContext` → `AnalyserNode` (fftSize 512). Each frame computes RMS. Attack 0.5 and release 0.2 smooth it. Output `level` 0..1.
- **Mouth**: the parts have no jaw node, so the mouth reaction is a head squash `1 + 0.06·level` on Y and the `tint_eye` emissive scaled by `1 + level`.
- **Off**: stop the media track and close the context. The default state is off.
- **Unverified**: OBS browser sources may not show the permission prompt or grant the mic. Test in OBS on the target machine. The mic path is likely to work only in a normal browser tab and may need an OBS workaround. Transparency (`alpha:true`) needs the OBS browser source to be checked on the target machine.

## 16. Authenticity check code (`bots.js`)
- **Canonical string**, fixed field order from §5, with `v1` as the version:
  `bo1|<serial>|h<head>|b<body>|i<item>|k<hat>|c<color>|e<eye>|x<expr>|f<finish>`
- **Hash**: `SHA-256(SALT + canonical)`, where `SALT = 'bot-o-lantern-v1'` is a constant in `bots.js`. In the browser use `crypto.subtle.digest`. In tests use `node:crypto`. Both must give the same bytes.
- **Code**: RFC 4648 base32 of the digest, first 6 characters (30 bits). The check is `checkCode(recipe, serial)`, and the same function serves the card, verify and tests.
- **Card**: prints `Check ABCDEF` in the bottom-right corner, once the claim is rendered. The async hash is awaited before the card is drawn.
- **Verify page**: `s` → `recipe = traits(s)`. `b` → `recipe = decode(b)`, and `s` is then only the serial. If both are given, `b` decides the recipe. Compare with `c` after trimming and uppercasing it. `decode` returning `null` or a bad serial gives "Not matching". Text lives in `verify.*` i18n keys, announced in the live region.
- **Property tests** (`tests/props.test.mjs`, fast-check): for random recipes and serials, `checkCode` equals itself. For a random recipe and one changed field, the code differs. With 30 bits, a single chance collision is about 1 in a billion, so the test should not flake.
- **Limit**: the salt is in public JS. The code catches edited or mistyped cards and does not prove origin. The copy must say so (R16.5).

## 7a. Change to §7 (cover card)
The cover card also prints the check code from §16.

## 12a. Added properties
6. `checkCode` is deterministic, and any single trait change alters it (§16).

## 17. Emotion system (`emotion.js`, shared)
- **Module**: pure state machine, no DOM or three.js imports, so tests run in node. API: `setEmotion(name)`, `tick(dt)` returns `{headRot, headY, bodyScaleY, bodyY, armSwing, eyeGlow, eyeOpen, hop, spin, particles[]}`. Each surface applies the pose to its own nodes via `userData.order`-free lookups (`head`, `body`, `arm_L`, `arm_R`, `tint_eye`).
- **States and poses** (all amplitudes are small; the bot must still read as the same bot):
  - `idle`: breathe (Y scale 1 ± 0.01, 3 s), blink every 3–5 s (eye Y 0.1 for 120 ms), eyes follow cursor.
  - `thinking`: head roll 0.12 rad, slow sway 0.5 Hz, `...` and `?` sprites above head.
  - `happy`: hop (Y 0.08 m, 0.6 s, three bounces), nod (head X ±0.1 rad), eye glow ×1.3, heart or candy sprites.
  - `sad`: head X −0.3 rad, body Y scale 0.92, eye glow ×0.5, small rain cloud sprite over head.
  - `sleepy`: head X −0.2 rad, eyes open 0.15, `Zzz` sprite drifting up.
  - `startled`: jump 0.15 m in 0.2 s, shake (head Z ±0.08 rad, 8 Hz, 0.4 s), eye flash ×2 for 0.15 s.
  - `celebrate`: spin root Y 2π in 1.2 s, purple smoke sprites, a small lightning line mesh, eye glow ×1.5.
- **Transitions**: a new state cross-fades pose over 0.25 s. A timer `stateT` counts up; every transient state returns to `idle` at its duration or at 12 s, whichever is first (R17.5 and the property test).
- **Eye-glow overlay**: `tint_eye` emissive base × `eyeGlow`. Particles are `THREE.Sprite` pools (max 12 live) with `CanvasTexture` icons drawn once (heart, candy, drop, Z, smoke puff, bolt, question mark, ellipsis). No `Points` shader work.
- **Triggers** (`emotion.js` exposes `onEvent(evt)`):
  - idle timer: after 25 s with no input, `sleepy`; after 60 s more, `sleepy` stays until input.
  - night: entering 20:00 (checked once per minute) sets `sleepy` if idle.
  - click: `happy` (or `startled` on a double click).
  - pomodoro (companion only): work start `thinking`, break start `celebrate`, session end `happy`.
  - legendary summon: `celebrate` (longer, R3.3).
  - mic spikes (overlay only): `level > 0.6` for 150 ms gives `startled` at most once per 4 s.
- **Reduced motion**: `tick` returns the same pose fields with `headRot`, `hop`, `spin`, `bodyScaleY` set to 0, `particles` empty. Only `eyeGlow` and the icon sprite (static, shown for 1.5 s) change.
- **Cost**: at most one emotion active, one `tick` per frame, sprite pool fixed at 12. No allocation in `tick` (reuse one result object).

## 18. Speech bubbles (`speech.js` + `i18n.js`)
- **Click**: the bot's click handler calls `speech.say(context)`. Context is `{ kind (pumpkin/ghost/bat), emotion, hour, lastAction }`. `speech.pick` chooses a category from the emotion and context (sad or sleepy → `comfort`; idle long → `remind`; night or after 60 min of companion use → `remind` water/stretch/rest; otherwise `encourage` or `joke`, random with a seeded RNG per click).
- **Line library**: `i18n.js` keys `speech.<category>.<n>` for `encourage`, `comfort`, `remind`, `joke`, n = 1..12 minimum, in both `zh` and `en`. Lines are original, short, no exclamation marks, no brand names, no crypto words. Each line may use `{kind}` but no other substitution, so escaping is simple.
- **Bubble**: a DOM element positioned over the canvas from the head's projected position, auto-hidden after 4 s, rendered with `esc()` text, `role="status"` live region.
- **AI lines (S1)**: `/api/persona` may return up to 5 extra lines per bot persona. Client calls it at most once per session, 4 s timeout. On any failure, use the local library only. No error message.
- **Language**: a `langchange` listener re-renders the open bubble text.

## 12b. Added properties for §17 and §18
7. Speech key parity: for each category, `speech.<cat>.1..12` exist in `STR.zh` and `STR.en`, and each category has at least 12 lines per language.
8. Emotion state machine: for each state, from any starting point and with no input, `idle` is reached within 12 s of simulated `tick(dt)` time (dt = 1/30). Test runs in `tests/props.test.mjs`.

## 13b. Risks added
| Risk | Mitigation |
|---|---|
| Emotion poses look broken on split parts | Keep amplitudes small; check each kind in the 3×3 grid |
| Particle cost on phones | Fixed pool of 12 sprites, no per-frame allocation |
| Speech lines feel generic or AI-ish | Write original lines per kind, keep lines short, review with the dbs-ai-check skill |


## 19. Wardrobe (2026-12-01, replaces the palette; supersedes the recipe in §5)
Owner decision 5 in `product.md`. Requirement: R19. The palette tint is gone: every character keeps its original texture. Customisation is dress-up from a per-kind wardrobe, with three named costumes per kind. Parts are head-only (`part_head`, `part_body`).

### 19.1 Recipe v3
```
recipe = { kind, eye, finish, head, face, neck, hand, back, mood }
```
| Field | Values | Bits | Note |
|---|---|---|---|
| kind | 3 | 2 | pumpkin, ghost, bat |
| eye | 18 | 5 | glow colour (6) × 3 + intensity level |
| finish | 5 | 3 | 0 jelly, 1 vinyl, 2 glow, 3 gold, 4 holo (3 and 4 only from a serial or summon) |
| head | 8 | 3 | index into `WARDROBE[kind].head` |
| face | 4 | 2 | |
| neck | 4 | 2 | |
| hand | 8 | 3 | the character's LEFT hand |
| back | 4 | 2 | |
| mood | 5 | 3 | unchanged |

Field bits 25, plus 3 version bits (`VERSION = 3`), plus 4 check bits = 32, padded to 36, still six base64url characters. Field order is the table order and defines the build code. A slot value must also be below the kind's own list length (`isValidRecipe`), so a ghost face of 1 or a bat back of 1 is invalid. `sanitize` keeps its contract: invalid input gives a copy of `DEFAULT = { kind:0, eye:1, finish:0, head:0, face:0, neck:0, hand:0, back:0, mood:0 }`. Version 1 and 2 codes decode to `null` on purpose (the site is not launched). The check-code canonical string prefix is `bol3`: `bol3|<serial>|<kind>|<eye>|<finish>|<head>|<face>|<neck>|<hand>|<back>|<mood>`. `functions/api/sign.js` and `verify.js` import `decode`, `parseSerial`, `signCheck`, `recipeForVerify`, `sameCheck` and `isCheckCode`, all unchanged in signature, so they need no edit.

### 19.2 Catalogue
`SLOTS = ['head','face','neck','hand','back']`. Index 0 is always `none`. A slot whose list is only `none` is hidden (no tab, no chips).

| Kind | head | face | neck | hand | back |
|---|---|---|---|---|---|
| pumpkin | crow, star_charm (decorate the baked witch hat; label "Hat charm") | monocle | neckerchief, bowtie | broom, wand, cane | cape |
| ghost | nightcap, halo, party_hat, bow, hat_witch | hidden | scarf, bell_collar, bowtie | candle, balloon | angel_wings |
| bat | top_hat, goggles | sunglasses | vampire_collar, flight_scarf, bowtie | tomato_juice, flashlight, ice_cream | hidden |

Baked props stay: pumpkin head has a witch hat and its right hand holds a candy bucket; the ghost's right hand holds a lantern; the bat has wings and big ears. The `hand` slot is the LEFT hand on all three kinds. `GLB_ITEMS = new Set(['hat_witch'])` loads from `public/models/acc/hat_witch.glb`; every other id is procedural. Slots with a single item: pumpkin face (monocle), pumpkin back (cape), bat face (sunglasses) and ghost back (angel wings). The owner brief named the first three as the allowed single-item slots; the catalogue it gave also leaves the ghost's back with one item, so the sanity test allows that as well. Add a second ghost back item if two is wanted.

### 19.3 Costumes
`COSTUMES[kind]` is a fixed-order list of `{ id, slots }`. Name copy: `costume.<kind>.<id>`.

| Kind | Costume | Slots |
|---|---|---|
| pumpkin | scarecrow | head crow, neck neckerchief, hand broom |
| pumpkin | wizard | head star_charm, hand wand, back cape |
| pumpkin | gentleman | face monocle, neck bowtie, hand cane |
| ghost | pajama | head nightcap, neck scarf, hand candle |
| ghost | angel | head halo, neck bell_collar, back angel_wings |
| ghost | party | head party_hat, neck bowtie, hand balloon |
| bat | vampire | head top_hat, neck vampire_collar, hand tomato_juice |
| bat | pilot | head goggles, neck flight_scarf, hand flashlight |
| bat | shades | face sunglasses, neck bowtie, hand ice_cream |

Every costume wears exactly three items. `applyCostume(recipe, id)` sets the costume's slots and every other slot to `none`; kind, eye, finish and mood are kept. `costumeOf(recipe)` returns the id when the worn set equals a costume exactly, else `null` (this drives the selected state of the costume chips, and "Mix your own" when `null`).

### 19.4 Traits, tier and measured shares
`traits(serial)` draws from one seeded PRNG in a fixed order: kind (3), eye (18), finish (`FINISH_CUTS` unchanged), then the outfit, then mood (5). The outfit is one draw `rnd() < COSTUME_ODDS (0.5)`: costume → pick one of the kind's three; free mix → for each slot in `SLOTS` order, pick uniformly from its whole list (`none` included, hidden slots still consume a draw). `surprise` follows the same shape (kind and mood kept, finish among the three pickable, eye random, 50 % a random costume, else a random item per slot, always differs from the input).

Tier: legendary = `finish >= 3` (unchanged, 8 %). Rare = score ≥ 4, where score = number of worn items + 1 if finish is glow in the dark + 1 if the eye intensity level is the brightest. Common otherwise. A costume (three items) is therefore rare only with a glow finish or the brightest eyes. The first version of the rule used ≥ 3, which made every costume bot rare (rare ≈ 81 %), so it was raised to ≥ 4 on 2026-12-01.

Measured by Claude Code over serials 0..9999 with the ≥ 4 rule: **common 52.06 %, rare 39.94 %, legendary 8.00 %**. These are the targets in `tests/props.test.mjs` (±2 points, legendary ±1.5). Sampling error over 10 000 serials is about 0.5 points.
- Finish: non-legendary glow 14 %, jelly or vinyl 78 %, legendary 8 %. Eye level bright: 1/3. Bonus B = glow + bright eye: P(B=0) 0.520, P(B=1) 0.353, P(B=2) 0.047 (among non-legendary finishes).
- Costume branch (50 %): three items score 3, so a costume bot is rare when B ≥ 1.
- Free-mix branch (50 %): rare when worn items + B ≥ 4, which needs at least two items.
- About 51 % of serials are exactly a costume (50 % by design plus free mixes that happen to match one); the test allows 46–56 %.

### 19.5 `bots.js` contract (pure, no DOM)
Exports added: `SLOTS`, `WARDROBE`, `GLB_ITEMS`, `COSTUMES`, `COSTUME_ODDS`, `itemId(recipe, slot)`, `itemIndex(kind, slot, id)`, `wornItems(recipe)` → `[{slot, id}]` in `SLOTS` order, `applyCostume(recipe, costumeId)`, `costumeOf(recipe)`, `visibleSlots(kind)` (kind index or name). Removed: `PALETTES`, `ACCESSORIES`, `PROCEDURAL`, and the `ok` callback of `cycleField` and `surprise`. Changed: `FIELDS`, `DEFAULT`, `traits`, `tierOf`, `cycleField` (slot fields cycle inside the kind's list; `palette` and `accessory` no longer exist), `surprise(recipe, rnd)`, `canonical` (`bol3`). Kept: `KINDS`, `STAGE`, `EYE_COLORS`, `EYE_LEVELS`, `FINISHES`, `MOODS`, `FINISH_CUTS`, `PICKABLE_FINISHES`, `FIRST_LEGENDARY`, `makeEye`, `eyeColorOf`, `eyeLevelOf`, encode and decode, sign helpers, `localName`, `resolveBot`, `recipeForVerify`.

### 19.6 `wardrobe.js` as built (run 2)
- `public/wardrobe.js` imports `three` (and `mergeGeometries` from the three addons), nothing else. Exports: `buildItem(id, kind)`, `FIT`, `ANCHOR_K`, `preloadItems(loader, urlOf)`, `itemReady(id)`, `idleStep(group, t)`, `hasIdle(group)`, `mat(hex, opts)`.
- `buildItem(id, kind) → THREE.Group`: origin at the attach point, `+y` up, `+z` toward the viewer, `userData = { id, idle }`. `'none'` and unknown ids return `null`. The second argument matters only for `bowtie` (purple on the pumpkin, pink on the ghost, red on the bat); every other item ignores it. Geometry and materials are built once per id (per kind for the bowtie) into a template group, and each call returns `template.clone(true)`, which shares them. Nothing is disposed.
- Every item is modelled about 1 unit big (rings: ring diameter about 1). Final size = `FIT.scale * anchor part height`.
- Each item is a few meshes (one per material, merged), at most about 12 meshes and about 1500 triangles. Materials are `MeshStandardMaterial`, roughness 0.62, flat colours; plaid, stripes, knit and waffle are small canvas textures. Glowing parts (candle flame, flashlight lens, wand star, halo, star charm slightly) use `emissive`; `workshop.js` hooks them with `hookGain`, which puts them on the bloom layer.
- `hat_witch`: `preloadItems` loads `models/acc/hat_witch.glb` once (in `loadKinds`, next to the part files). `buildItem('hat_witch')` returns a clone scaled by the GLB's `extras.scale`; the file is expected to be normalised to a largest dimension of 1. If the load fails, `itemReady('hat_witch')` is false and no holder is built for it.
- Idle motion (data, so it survives `clone`): `balloon` sways about the hand (rotation z, 0.07 rad), `halo` bobs (y, 0.03 units before scaling). `workshop.js` calls `idleStep(g, time)` for the worn item in each slot, and `idleStep(g, 0)` (rest pose) under reduced motion. Nothing else moves by itself. These only advance while the render loop is awake; `IDLE_ITEMS_KEEP_RENDERING` in `workshop.js` makes them keep it awake.
- Placement lives in two tables in `wardrobe.js` and nowhere else: `ANCHOR_K` (how anchors are derived) and `FIT[kind][id] = { anchor, pos: [x, y, z], rot: [x, y, z] (radians), scale }`, with `pos` and `scale` as fractions of the anchor part's bounding-box height (head bbox for head anchors, body bbox for body anchors). Numbers are first estimates, tuned from screenshots.
- Dressing: when a rig is built, `buildWardrobe` makes a holder (FIT position, rotation, scale) for every item of the kind and parents it to the head slot wrap (head and face items) or the body slot wrap (neck, hand, back), hidden. `setRecipe` compares each slot with the previous recipe and toggles `holder.visible`; a newly worn item pops in (scale 0.6 to 1 on the item group, 'stitch' event), and snaps under reduced motion. Items sit in the scene during the load warm-up, so `programs +0 since load` holds. Dissect carries them with their slot, and the dissect list has one label per worn item (`dx.spec.item` with `{item}` = `t('item.' + id)`, heading `slot.<slot>`, or `slot.head.pumpkin` for the pumpkin's head).
- Camera fit: `rig.fit` stays the bare bot's box (click target, lever, labels). Each built item also stores its bot-local box at rest. `wornFit(rig, recipe)` unites the bare box with the boxes of the worn items (parts below the bare box's bottom ignored), and `setRecipe` writes it to the camera goal when the kind or a slot changes, so tall hats stay in frame. `snapshot()` uses the same worn fit for the current rig; thumbnails of other rigs use their bare fit.
- API: `hasAccessory` is gone; `itemReady(id)` is false only for a GLB item that failed to load.

### 19.7 Anchors (as implemented)
Anchor points are computed per kind in `workshop.js` (`anchorsOf`), in the GLB frame, from the sockets and bounding boxes. Constants are in `ANCHOR_K`.
| Anchor | Parent | Point | Height unit |
|---|---|---|---|
| `top` | head | `socket_hat` if the model has one, else the head mesh's top surface (downward rays, `headSurfaceY`) minus `topSink` × head height; bbox top if no ray hits | head |
| `hatTip` | head | head bbox centre x and z, `hatTipY` (0.97) of the head height (pumpkin: its baked hat) | head |
| `hatBrim` | head | head bbox centre, `hatBrimY` (0.6) of the head height (pumpkin) | head |
| `face` | head | head bbox centre x, max z (front of the head), `faceY` of the head height above the bbox bottom (0.35 pumpkin, 0.42 ghost and bat) | head |
| `neckC` | body | `socket_head` (ring centre round the neck) | body |
| `neck` | body | `socket_head` pushed to the front by `neckFront` (0.3) × body depth | body |
| `handL` | body | `socket_hand_L` (the character's left, +x); bbox right-middle if missing | body |
| `back` | body | `socket_back` (bbox estimate if missing) pushed back by `backPush` (0.1) × body depth | body |
A missing socket logs one console warning per kind and socket, then uses the bounding-box estimate. Sockets are read by name, never by index (parts.md). On the ghost and pumpkin the left arm is fused with the body, so `socket_hand_L` may itself be an estimate; correct it in `FIT`. Rings (scarf, collars, cape, neckerchief) use `neckC`; front pieces (bowties) use `neck`.

### 19.8 Dock tabs
`COSTUME`, then one tab per visible slot in `SLOTS` order (`HAT`, `FACE`, `NECK`, `HAND`, `BACK`), then `Eyes`, `Finish`, `Mood`, `Dissect`. The costume tab shows the three costume chips plus "Mix your own" (selected when `costumeOf` is `null`). Each slot tab shows the kind's items with `none` first. Pumpkin's head tab label uses `slot.head.pumpkin` ("Hat charm") in headings and aria text. Tabs of hidden slots are not rendered, so the dock has 10 tabs for the pumpkin and 9 for the ghost and the bat; at 375 px the tab row scrolls horizontally and keeps the active tab in view.

Built in run 3 (`build.js`, `build.css`):
- **Keys.** `1`..`9` and `0` pick the visible tabs in order (the tenth tab is `0`). Arrows cycle the open tab: the costume tab cycles the three costumes (from "Mix your own", right goes to the first costume and left to the last), a slot tab, EYES, FINISH and MOOD use `cycleField`, DISSECT toggles Ghost Vision. `R` is `surprise(recipe, Math.random)`, `Z` undo, `Space` the lever, `Escape` leaves DISSECT for COSTUME.
- **Costume chips.** One per costume, named by `costume.<kind>.<id>`, with a small second line listing its items (`item.<id>` joined by ` · `). The "Mix your own" chip (`costume.none`) is selected when `costumeOf(recipe)` is `null`. Clicking it sets every slot to `none` and opens the first visible slot tab. Clicking a costume chip calls `applyCostume`.
- **Slot chips.** `none` first, then the kind's items. A chip is left out when `ws.itemReady(id)` is `false`. The same test drops a costume chip whose items are not ready, and arrows and Surprise me skip such items.
- **Claim screen.** Rows: character, outfit (costume name or "Mix your own"), one row per worn item (slot label and item name; the pumpkin's head row reads "Hat charm"), eyes, finish, mood.
- **Cover card.** `drawCover` takes `chips` (the costume name, or one chip per worn item, at most two lines, then `+N`) and four short `traits` rows (character, eyes, finish, mood).

### 19.9 i18n keys
Added prefixes: `cat.costume|head|face|neck|hand|back`, `slot.*` (including `slot.head.pumpkin`), `item.<id>` (27 ids plus `item.none`), `costume.<kind>.<id>` (9) plus `costume.none`, `dx.spec.item` (one generic dissect line with `{item}`, replacing `dx.spec.acc.<kind>.<n>`). Removed: `cat.palette`, `cat.acc`, `pal.*`, `acc.*`, `dx.spec.acc.*`. Changed: `lab.shuffled`. Not yet updated, belongs to run 3: `land.2.b` and `land.t.common` still mention palettes.

### 19.10 Added properties
9. For every kind and costume, `applyCostume` gives a valid recipe, `costumeOf(applyCostume(r, c)) === c`, and every costume item exists in `WARDROBE[kind]` in the named slot. Taking one item off or adding another breaks the match.
10. Every item id in `WARDROBE` has `item.<id>` copy in zh and en, every costume has `costume.<kind>.<id>`, every visible slot has `slot.<slot>` and `cat.<slot>`, and no orphan `item.*` or `costume.*` key exists.
The rarity property (§12 property 2) uses the targets in §19.4.

## 20. Judging polish (2026-12-01)
Requirement: R20. Seven small changes, no new dependency, font or shader program (`programs +0 since load` holds: every change is DOM, CSS, a uniform write or a 2D canvas draw).

### 20.1 A: chat preview on the claim screen (`build.html`, `build.js`, `claim.js`, `build.css`, `i18n.js`)
- `build.html`: a `<figure id="chat">` between the check line and `.claim-actions`: label (`claim.chat.label`), then a window with a bar (round avatar canvas, bot name, a small dot), the visitor bubble (`claim.chat.hi`, "hi!") and a reply row (small avatar, `#chatReply`). The look is the lab's own tokens (`--card`, `--bg`, `--ink`, `--line`); no logo, no product name, no copied layout. Keys are `claim.chat.*`, deliberately not under `speech.*`, because the speech test counts exactly 48 keys with that prefix.
- Avatar: `claim.js` `drawChatAvatar(src, targets, stage)` crops the upper 64 % of the canvas that `ws.snapshot(size)` returns (the one the avatar PNG uses) onto the stage colour. The circle is CSS `border-radius`. `build.js` takes one 160 px snapshot per claim (`snapChatAvatar`, in a `setTimeout 0` after the wake handler, cached on `claimed.chatAv`) and redraws from the cache on `langchange`. The snapshot is the existing direct render path that thumbnails already use, so no program is added.
- Reply: `speech.encourage.<1 + serial % 12>` in the current language (`renderChat`, called from `renderClaim`, so it re-renders on `langchange`). The index depends on the serial only, so the line does not change when the language does.
- Fit: the preview is about 130 px high. Wide (>= 901 px) and short (<= 860 px) screens get tighter gaps, which keeps the buttons inside the 696 px panel at 1280x800 (estimate from the CSS, not measured). At <= 900 px the sheet becomes a flex column and `.claim-actions` is `position: sticky; bottom: 0`, so the buttons stay on screen while the sheet scrolls (a sticky grid item cannot leave its own row, hence flex).

### 20.2 B: hero eyes (`workshop.js`, `landing.js`)
Diagnosis (measured on the linear texels of `pumpkin.glb` texture 0, Claude Code, 2026-12-01): the call `setEyeGlow(1.5)` does reach the shader, so sleep state, blink and the landing code are not the cause. The eyes are a muted khaki yellow, linear about (0.42–0.49, 0.43–0.46, 0.04–0.06), so their luminance is about 0.4, far under the `> 0.9` threshold. Their min(r, g) − b is only 0.38–0.40, under the old ramp. In the hero all lights are off, so the eyes rendered as a black silhouette.
- Shader: `eyeMask` is now `max(lumMask, uYel * smoothstep(0.26, 0.32, min(r, g) − b − |r − g|))`. `uYel` is 1 for the pumpkin head only. On the same measure, eyes are about 0.35–0.39, lime dots about 0.28 or lower, and orange skin negative (about −0.76). The existing `region` box (front, eye height) still applies. The shader text is identical for every mesh, so it is still one program.
- `ws.setEyeGlow(v, pulse)`: `pulse` (0..0.5) breathes the glow as `1 + pulse * sin(1.5 t)` (about 4 s a breath); it is ignored under reduced motion. `ws.setBloomBoost(k)` multiplies `bloomPass.strength` (a uniform).
- `landing.js`: `heroLit = 1 - smooth(0.5, 1, h)`. Not awake: glow `lerp(0.3, 2.3, heroLit)`, pulse `0.22 * heroLit`, bloom boost `1 + 0.8 * heroLit`. So at scroll 0 the eyes are bright and breathing, and they ease back as the lights come on, as before. Awake: all three reset. The body lights (`setLab`) are untouched.
- Open: tune `2.3`, `0.22` and `0.8` on a real screen. If the eyes are still dim, dump the pumpkin head texture and check the eye texels against the two thresholds.

### 20.3 C: power-on night (`build.html`, `build.css`, `build.js`)
- `<div id="night">` sits right after `.backdrop` (both `z-index: 0`, so it paints above it), below `#stage` (z 1) and all UI. The 3D canvas is therefore not dimmed.
- `build.js` listens to the events workshop.js already emits: `phase` (powering) adds `.on` (opacity .75, 0.9 s ease-in, reaching it near the strike at t = 1.0 s), `strike` restarts `.flick` (0.55 s keyframes between .08 and .9), `wake` removes both (0.7 s fade). `body.night-on` turns the header and status text light while the page is dark (it is removed 450 ms after wake).
- Reduced motion: the CSS sets `.flick { animation: none }` and a 0.2 s transition, and `nightFlicker` returns early.

### 20.4 D: icons below the header (`workshop.js`)
`clampBelowHeader(sprite, size)` runs for the mood icon and each of the 12 emotion sprites while a scroll view is active (`view`, landing only). It projects the sprite; if its top edge would pass 100 px (84 px under 761 px wide) from the top of the canvas, it moves the sprite down by the missing pixels, converted to world Y. No allocation (two reused vectors).

### 20.5 E: footer (`index.html`, `i18n.js`)
The `<a href="bt4.html">` and the `land.foot.legacy` pair are removed, and the dead `.land-foot a` rules with them. `bt4.html` and `play.html` stay (they still link to each other).

### 20.6 F: dissect cards and mood icon height (`workshop.js`, `build.js`)
- `ws.setLabelKeepOut(el)`: in `updateLabels`, a label column whose x-range overlaps `el`'s rect starts below it (or ends above it when `el` is in the lower half). `build.js` passes `#leverWrap`, which holds POWER ON and its hint. Hidden `el` (zero rect) is ignored, so it costs nothing in step 1 and on the claim screen.
- Mood icon and emotion sprites: the base height is `max(headTop.y, fit.cy + fit.hh / 2)`, where `fit` is the worn-fit box (`wornFit`). So a rain cloud or Zzz over a ghost with a party hat sits above the cone. With nothing worn it equals the old height.

### 20.7 G: tablet outro (`landing.css`, `landing.js`)
At 761 to 1100 px the outro copy takes the full width at the bottom over a dark gradient (`.outro .chap-in::before`), and `viewGoal` frames the bot higher and smaller for the outro (`cx .5, cy .3, zoom 1.0`, via `tq`). Also fixed: `.outro .copy` and `.land-foot` were not positioned, so the phone gradient (`::after`, positioned) painted over them; both now have `position: relative; z-index: 1`, which fixes the 760 px layout as well.

### 20.8 Versions
`i18n.js` 15, `workshop.js` 15, `claim.js` 4, `build.js` 12, `build.css` 6 (also linked by companion, verify and embed pages), `landing.js` 10, `landing.css` 4, `companion.js` 5, `embed.js` 11, `verify.js` 8, `robot.js` 37 (its i18n import moved from 6 to 15; no other change).

### 20.9 Not verified
Authored without a shell or a browser. `node --check`, `cd tests && npm test`, the `?perf=1` programs count and every visual claim above still need a run.

### 20.10 Follow-ups (2026-12-01, from Claude Code screenshots)
- Icon clamp (`workshop.js`, `clampBelowHeader`): the 84 / 100 px header margin now applies only on the landing (`view`); lab, companion, embed and verify keep each icon's top edge 8 px inside the canvas top, so §20.4 is superseded outside the landing.
- Claim sheet bar (`build.css`, max-width 900 px): `.claim-actions` extends into the sheet's bottom padding (`--pb`) so it sits flush with the visible sheet edge, with its opaque background and the buttons in the same place.

## 21. Desktop pet for macOS (2026-12-01)
Requirement: R21. Authored without a shell, a compiler or a Mac: nothing here has been compiled or run. Task 1i-12 (Claude Code) compiles, runs and takes screenshots.

### 21.1 Architecture
```
desktop/mac/  (Swift, AppKit + WebKit + ServiceManagement + Carbon, no packages)
  Sources/AppDelegate.swift   launch, owns everything, 30 Hz timer, deep links, hide/show, persistence glue
  Sources/PetPanel.swift      NSPanel (borderless, nonactivating, floating) and the transparent WKWebView
  Sources/WebBridge.swift     WKScriptMessageHandler "bol" (JS to native) and the evaluateJavaScript calls (native to JS)
  Sources/SchemeHandler.swift WKURLSchemeHandler for bol://app/<path>, reads Contents/Resources/web
  Sources/StatusMenu.swift    status bar item "🎃" and its menu
  Sources/HotKey.swift        Carbon RegisterEventHotKey, ⌥⌘B
  Sources/Settings.swift      UserDefaults, size table, code validation, the small en/zh string table, LAB_URL
  Info.plist, build.sh, README.md
public/companion.html?b=<code>&desk=1&size=s|m|l&lang=en|zh      the page inside the panel
public/companion-desk.js      desk module: toolbar, menu, drag, hit rects, window.bolDesk. Loaded with a dynamic import only when desk=1
public/companion.js           the normal companion; a few `DESK` branches, nothing else changes
```
The web view loads `bol://app/companion.html?...`. The scheme handler maps the path to `Contents/Resources/web/<path>` (a copy of `public/` made by `build.sh`), rejects any path that leaves that folder, sends the MIME type, `Content-Length` and `Access-Control-Allow-Origin: *`, and answers 404 for a missing file. Files are read synchronously on the main thread (small, local, memory-mapped), which avoids the stop-task race. The importmap, workshop GLBs and fonts load as on the web: three.js and Draco from jsDelivr, fonts from the font host the other pages already use. Dev override: `BOL_BASE_URL` (environment) or the `baseURL` user default, for example `http://127.0.0.1:4330/`, replaces `bol://app/`; `Info.plist` allows local-network HTTP for that (`NSAllowsLocalNetworking`) and nothing else.

### 21.2 Window
`NSPanel` with `.borderless` and `.nonactivatingPanel`; `isFloatingPanel`, `level = .floating`, `collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary]`, `backgroundColor = .clear`, `isOpaque = false`, `hasShadow = false`, `hidesOnDeactivate = false`, `becomesKeyOnlyIfNeeded`. The `WKWebView` fills the content view, `setValue(false, forKey: "drawsBackground")` and `underPageBackgroundColor = .clear`, `acceptsFirstMouse` is true (the app is never active, so the first click must count), and the web view's own context menu is emptied. Sizes S 200x260, M 260x340 (default), L 340x440 points. A size change keeps the bottom centre of the panel fixed, then keeps the panel on screen. First run: bottom-right of `NSScreen.main.visibleFrame`, 24 pt in.

### 21.3 Messages
JS to native, `webkit.messageHandlers.bol.postMessage(obj)`, handled in `WebBridge.swift`:

| `type` | fields | effect |
|---|---|---|
| `ready` | | page is up: native replies with `set(...)`, resets the cursor cache, re-sends the cursor |
| `drag` | `phase` start / move / end, `sx`, `sy` (`e.screenX`, `e.screenY`, CSS px) | window follows the cursor, see 21.5 |
| `hit` | `rects: [{x, y, w, h}]` (CSS px, window-relative, top-left origin) | replaces the hit list used by click-through |
| `hide` | | `orderOut`, remember `hidden` |
| `quit` | | terminate |
| `size` | `size` s / m / l | resize the panel, persist, echo `set({size})` |
| `login` | `on` | `SMAppService.mainApp.register()` or `unregister()`, then echo the real status with `set({login})` |
| `openLab` | | open `LAB_URL` in the default browser |
| `pomo` | `on` | added to the owner's list: keeps the status menu's Start / Stop Pomodoro label in step with the page (the page also ends a cycle by itself) |

Native to JS, `evaluateJavaScript("window.bolDesk && window.bolDesk.<call>")`; unknown or early calls do nothing:
- `set({size, login, hotkey: '⌥⌘B', native: true})`: sent on `ready` and after every size or login change; any subset of keys is allowed.
- `pointer(x, y)`: window-relative CSS px, y down, may be negative or beyond the window. Sent from the 30 Hz timer only when the value changed.
- `pomodoro(on)`: `true` starts, `false` stops, no argument toggles.

Why one more message: the status menu needs to know whether a pomodoro is running, and the page can end one on its own (focus, break, off).

### 21.4 Click-through, hover and eyes
- `AppDelegate` runs a 30 Hz `Timer` (common run-loop modes). Each tick: `NSEvent.mouseLocation` (no permission needed), converted to window space `(x - frame.minX, frame.maxY - y)`; `panel.ignoresMouseEvents = !(dragging || any hit rect inset by -6 contains it)`. The hit list starts empty, so a page that fails to load leaves a fully click-through, invisible window instead of a blocking one.
- A click-through window receives no `mouseExited` and no moves, so the page cannot rely on DOM hover to hide its toolbar. In desk mode the page therefore decides hover from the same `pointer(x, y)` calls (and from DOM `pointermove` when it runs in a normal browser): inside the bot box or the visible toolbar means hover; leaving starts the 1.2 s hide timer.
- Eyes: the workshop reads the gaze from a window `pointermove`, which is clamped to ±1.5 of the canvas and also counts as input (`onAct`, which would stop the 60 s sleep for as long as the cursor moves anywhere on the Mac). So `pointer(x, y)` does not dispatch an event. It calls a new read-write accessor `ws.gazeAt(x, y)` (workshop.js) that writes the gaze with the same clamping and calls `poke()`. Cost: the render loop runs while the cursor moves and stops 2 s after it rests, as it does today for pointer moves in the lab. No new per-frame work.
- 60 s idle sleep keeps its meaning: only real events inside the window (`isTrusted`) wake the bot.

### 21.5 Drag
`pointerdown` on the canvas stores `clientX/Y` and `screenX/Y` and captures the pointer. The first move with a distance over 4 px (`exceedsDrag`, companion-core.js) posts `drag start` with the press position, then `drag move` for every move; `pointerup` or `pointercancel` posts `drag end`. A drag swallows the click: `companion.js` asks `bolDesk`'s `consumeDrag()` before it calls `click()`.
Native keeps the grab point under the cursor by using the **delta** of the screen coordinates: `origin = origin0 + (sx - sx0, -(sy - sy0))`. WebKit reports `screenY` downward from the top of the primary screen and AppKit counts upward from the bottom, so only the sign of the vertical delta needs flipping and no screen height is involved. That makes the maths independent of the monitor layout (a second display above or left of the primary one gives negative origins, which this handles unchanged). On `end` the origin is saved. During a drag the timer keeps `ignoresMouseEvents = false`.
Keep on screen: after a drag, a size change and on `NSApplication.didChangeScreenParametersNotification`, if less than half of the panel lies inside the visible frame of the screen it overlaps most (or the main screen), the panel moves into that frame.

### 21.6 Page layout (desk mode)
- `<html>` gets class `desk` from a three-line inline script in `<head>` (before the first paint, so there is no pastel flash), and `body[data-size]` carries `s|m|l`. CSS: `html.desk` and `body.companion` are transparent, `.bar` and `#note` are hidden, `#stage` is inset by `--top` (room for the bubble: 62 / 72 / 84 px) and `--bar` (toolbar row: 40 / 44 / 48 px), so the bot is framed by the existing worn-fit camera in the middle of the window. Text is not selectable and the context menu is suppressed.
- Transparency: the renderer already has `alpha: true` and clear alpha 0. The lab theme's bloom composite (`mixPass`) already preserves alpha (`max(b.a, glow)` for halos over empty pixels) and `OutputPass` keeps it, so **bloom stays on** in desk mode. Stage props are already hidden by `embed: true`; the contact shadow blob is hidden with `ws.setStage(false)`. Nothing is added to the scene.
- Toolbar: `<div class="dk-bar" role="toolbar">` with three buttons (inline SVG, `aria-label`, `title`): Talk calls the same function as a click, Pomodoro toggles and shows `m:ss` while running, More opens `<div class="dk-menu" role="menu">`: Size (radio items), Launch at login (checkbox item), Change bot…, Hide (shows the hotkey), Quit. The bar is `visibility: hidden` when not shown (no fade, so reduced motion needs nothing). Tab shows it, Escape closes the menu. The More button and the menu are not built without the native shell (`webkit.messageHandlers.bol`), unless `?mock=1`, which fakes the shell and logs the posted messages to the console for browser tests.
- Bubble: `pointer-events: auto` in desk mode (it is a hit rect), a click dismisses it.
- Hit rects: bot box, visible toolbar, visible bubble, open menu. The bot box comes from a new read-only accessor `ws.botScreen(out)` (workshop.js): the eight corners of the eased worn-fit box (`fitC`: `hw`, `cy ± hh`) projected with the current camera, as a viewport rectangle; `companion-desk.js` pads it by 8 px (the hop). `normRects(list, w, h)` (companion-core.js) rounds outwards, clamps to the window and drops empty rectangles; `sameRects` suppresses repeats; a trailing timer allows at most 10 posts per second. Triggers: resize, bubble class changes (MutationObserver), bar and menu changes, window `redraw` timers, and a 1 s safety interval.
- `window.bolDesk = { set(o), pointer(x, y), pomodoro(on), consumeDrag() }`.

### 21.7 Deep links, persistence, login
- `CFBundleURLTypes` registers `botolantern`. `application(_:open:)` handles `botolantern://bot?b=<code>`, `show`, `hide`, `toggle`. A URL that arrives before launch has finished is queued. The code must match `^[A-Za-z0-9_-]{1,64}$` (`Settings.isValidCode`, and the same pattern in `isDeskCode` for the lab) or the URL is ignored. A valid code is saved, the page reloads, the panel shows. A build code is 6 characters, so the 64 limit leaves room.
- UserDefaults keys: `code`, `size`, `originX`, `originY`, `hidden`, and the optional `baseURL`.
- Launch at login: `SMAppService.mainApp` (macOS 13). An ad-hoc signed app can be refused by the system; the error is logged and the checkmark follows the real status.
- Strings: `Settings.swift` holds a small en/zh table; `zh` when `Locale.preferredLanguages.first` starts with `zh`.
- Global hotkey: Carbon `RegisterEventHotKey` (key code 11 = B, `cmdKey | optionKey`) on the application event target. It needs no permission prompt. If the combination is taken, registration fails, the app logs it and carries on without the hotkey.

### 21.8 Lab button (`build.html`, `build.js`, `i18n.js`)
`<a class="cbtn" id="macBtn" hidden>` after "Take it home" in `.claim-actions`, and a one-line `<p class="claim-note" id="macHint">`. `renderClaim()` sets `href = deskLink(encode(claimed.recipe))` (companion-core.js; null when the code is invalid) and shows both only when `isMacPlatform(navigator.userAgentData?.platform || navigator.platform, navigator.maxTouchPoints)` is true. The hint says the link needs the Mac app and points to the repository README.

### 21.9 Build
`desktop/mac/build.sh` (bash, `set -euo pipefail`, `cd` to its own folder): `swiftc -O -parse-as-library` for `arm64-apple-macos13.0` and `x86_64-apple-macos13.0`, `lipo -create`, `Contents/{MacOS,Resources/web}`, `Info.plist`, `rsync` of `../../public/`, `codesign --force --deep -s -`, prints the `.app` path. `--run` kills a running copy and opens the new one. `desktop/mac/build/` is in `.gitignore`.

### 21.10 Kiro usage
Hook `.kiro/hooks/swift-typecheck.json` runs `xcrun swiftc -typecheck desktop/mac/Sources/*.swift -target arm64-apple-macos13` on save of a Swift source. `scripts/brand-scan.mjs` and its hook also scan `desktop/**` (`.swift`, `.plist`, `.sh`, `.md`, `.json`). Property tests in `tests/props.test.mjs` cover `exceedsDrag`, `normRects`, `sameRects`, `isDeskCode`, `deskLink` and `isMacPlatform`.

### 21.11 Versions
`companion-core.js` 2 (imported by `companion.js`, `companion-desk.js`, `build.js`), `companion-desk.js` 1 (new), `companion.js` 8 (`companion.html`), `companion.css` 2, `workshop.js` 18 (`gazeAt`, `botScreen`; imported by `companion.js`, `build.js`, `landing.js`, `embed.js`), `i18n.js` 16 (imported by `workshop.js`, `companion.js`, `companion-desk.js`, `build.js`, `landing.js`, `embed.js`, `verify.js`, `robot.js`), and the importers that changed only for that: `build.js` 15 (`build.html`), `landing.js` 13 (`index.html`), `embed.js` 14 (`embed.html`), `verify.js` 9 (`verify.html`), `robot.js` 38 (`play.html`, `bt4.html`). `build.css` stays 7: the new lab button and hint reuse `.cbtn` and `.claim-note`.

### 21.12 Known gaps and risks
- **Import maps need WebKit 16.4, which is macOS 13.3.** On 13.0 to 13.2 the page cannot resolve `three` and the bot does not appear. `LSMinimumSystemVersion` stays 13.0 as asked. Mitigation if needed: a fixed-version import in the desk page, or raise the minimum.
- Needs a network connection for three.js (CDN), as asked. Offline, the window stays empty and click-through; the status item still works.
- `screenX/screenY` semantics and `acceptsFirstMouse` / non-activating panel behaviour are from documentation and memory, not tested here.
- `SMAppService.register()` may fail for an ad-hoc signed app; Gatekeeper may need a right-click Open for a downloaded copy.
- The hit box is a rectangle, so the transparent corners of the bot box block clicks. A pixel mask would need a read-back and is out of scope.
- Not verified: everything. See task 1i-12.

### 21.13 Follow-up: click fix, hit box, debug log (owner test, 2026-12-01)
Requirement: R21.17 to R21.19. Authored without a shell.
- **Why the toolbar buttons did nothing.** Claude Code's diagnosis: the panel never becomes key (nonactivating panel, `becomesKeyOnlyIfNeeded`, app never active), so WebKit treats every mouse down as the click that activates the window. `pointerdown` still reaches the page (drag works), but the `click` is swallowed. Two layers:
  - Native (`PetPanel.swift`): `sendEvent(_:)` calls `makeKey()` on a left or right mouse down when the panel is not key, then `super.sendEvent`. A nonactivating panel becomes key without activating the app, so the user's frontmost app stays active. Nothing happens on hover (it would steal typing focus), and the panel resigns key normally when the user clicks elsewhere. `becomesKeyOnlyIfNeeded` is now `false`: it was the setting that told AppKit not to make the panel key on a click.
  - Page (`companion-desk.js`, `press(el, fn)`): a button or menu item acts on `pointerup` when the primary-button `pointerdown` began on the same element; the `click` that follows is ignored for 400 ms, so an action cannot run twice. A `click` with nothing before it (keyboard, detail 0) still acts. This works even if the native layer fails.
- **Hit box.** Cause: `ws.botScreen` treated `fit.hh` as a half height. `hh` is the full height (`wornFit` sets it to the box's size in y, and `placeCamera` and `viewFor` use it that way), so the box was twice as tall as the bot and, clamped to the window, ran from the top edge to the bottom. Fixed: the corners are `cy ± hh / 2`, depth is `hw / 2`. `PAD` is 8 px on every side. The mock-mode check is that a 260x340 window posts a bot rectangle clearly shorter than 340.
- **Debug log.** `Settings.debugLog` is true when the user default `debugLog` is true or `BOL_DEBUG` is `1`. Then `WebBridge` `NSLog`s every message as `Bot-o-Lantern: msg <body>` (drag moves and hit lists included, so it is chatty on purpose), `bolDesk.set` carries `debug: true`, and the page forwards `window` errors, unhandled rejections and each toolbar or menu action as `{type:'log', text}`. Until the first `set` arrives the page keeps at most 20 lines and sends them only if `debug` turns out true. `BOL_DEBUG=1` also makes the web view inspectable, as before.
- The reopen: a second launch of the app (Finder, Spotlight) calls `applicationShouldHandleReopen`, which shows the bot, so a hidden bot can always be brought back. The hidden flag already persists (`Settings.hidden`, written by `show` and `hide`, read at launch).

### 21.14 Follow-up: the pet loop (R21.20 to R21.27)
A light virtual pet. All rules are pure helpers in `companion-core.js` (testable in node); `companion-desk.js` does the DOM and effects.
- **State** `{fullness, mood, at}`: floats 0 to 100 and a wall-clock time in ms (`Date.now()`, so it survives restarts and sleep). The stored state is the base; the current value is always `decayPet(base, now)`, so ticks never write. Defaults 70 / 70.
- **`decayPet(p, now)`** integrates exactly (piecewise linear): fullness falls `1/6 min`; mood falls `1/10 min` while fullness is at least 30 and twice that below 30. The time spent at the normal mood rate is `min(dt, (fullness - 30) / fullnessRate)`, the rest is at the double rate. Exact integration is why decay over two intervals equals decay over their sum (floating point aside). Never raises a value; never goes below 0; a `now` before `at` changes nothing.
- **`feedPet(p)`** `fullness + 25` capped at 100 (mood unchanged). **`canFeed(p)`** is `fullness <= 90`. **`patPet(p)`** `mood + 15`, capped. Callers decay first, then apply, then set `at = now`.
- **`moodFace(mood)`** 😄 at 75 or more, 🙂 at 50, 😐 at 25, 🥺 below.
- **`needDue(p, last, now, focus)`** returns `'hungry'` (fullness below 25), else `'lonely'` (mood below 25), else null, only when that kind was last said 20 min ago or more and `focus` (a pomodoro focus phase) is false. `last` starts at `now - 19 min`, so a hungry bot at launch says its first line about a minute in.
- **`createStroke()`** counts direction reversals of the cursor x (each at least 6 px, four within 1.5 s, with no pause over 0.4 s). A steady move or small jitter never counts.
- **`pickOf(rnd, n, last)`** a line index 1..n that never equals `last` (for n over 1). `PET_LINES = {eat 6, full 3, pat 6, hungry 4, lonely 4}`.
- **Persistence.** Mac app: `post({type:'pet', fullness, mood, at})` after every feed or pet; the native side stores `petFullness`, `petMood`, `petAt` in user defaults and sends `bolDesk.set({pet})` in `pushState` once saved values exist (so after `ready`). Otherwise `localStorage['bol-pet']` in try/catch. The page decays whatever it loads to now, so the time the app was closed counts.
- **Toolbar** (replaces Talk / Pomodoro / More of 21.6): Feed (candy), Pet (heart), a mood face `<span role="img">` whose tooltip gives both values, and More (chevron, with the pomodoro time next to it while one runs). Clicking the bot is still the talk action. The More menu starts with two `role="meter"` bars (labelled fullness and mood), then Start / Stop pomodoro (`Stop pomodoro 24:31` while running), a Size row (three radio buttons in one row, to keep the menu under the 216 px a Small window leaves), Launch at login, Change bot…, Hide (⌥⌘B), Quit. It scrolls if the window is shorter.
- **Feed.** Cooldown 2 s. Fullness above 90: the bot refuses (emotion `thinking`, a `pet.full` line, no change). Otherwise the state updates at once and a candy flies from the button to the mouth (Web Animations, 520 ms); on landing the bot chomps and turns happy and says a `pet.eat` line. The candy is one `<span class="dk-candy">` with an inline SVG, created at start-up and moved, so there is no shader program and no per-click allocation. Reduced motion skips the flight. The mouth is estimated as the head-top point (`ws.headScreen`) plus 16 % of the bot box height; tune on a screen (`MOUTH` in `companion-desk.js`).
- **Chomp** is a new workshop accessor `ws.chomp()`: for 0.5 s the head pitch gets `0.16 * |sin(6 pi t)| * (1 - t / 0.5)` added (none under reduced motion). The loop stays awake while it runs.
- **Pet.** Heart icons come from the `happy` emotion (three of every four icons are hearts, the fourth is a candy). Mood + 15, a `pet.pat` line. Stroke: the page already receives the cursor (`pointer(x, y)`); inside a head region (the head-top point, 0.3 box widths either side, down 35 % of the box height) the stroke detector sees x, and a finished stroke acts as Pet at most every 3 s.
- **Needs.** A 5 s timer (and `visibilitychange`) refreshes the bars and face, and asks `needDue`. A due need says its line and plays `sad`, with the same limit of once per 20 min per kind.
- **Lines** (`i18n.js`): `pet.eat.1-6`, `pet.full.1-3`, `pet.pat.1-6`, `pet.hungry.1-4`, `pet.lonely.1-4`, each ending in one or two emoji. `companion.js` gets `sayKey(key)` (the bubble now remembers the key, so a language change still re-renders it); `say(cat)` is `sayKey(speechKey(...))`.
- **Emoji in speech (R21.26).** Each of the 48 `speech.*` lines in zh and en now ends with one or two emoji. The key count and the 120-character limit still hold (the longest line is 93 characters before the emoji).
- **Versions.** `companion-core.js` 3, `companion-desk.js` 2, `companion.js` 9, `companion.css` 3, `workshop.js` 19, `i18n.js` 17 (and its importers: `build.js` 16, `landing.js` 14, `embed.js` 15, `verify.js` 10, `robot.js` 39 with `build.html`, `index.html`, `embed.html`, `verify.html`, `play.html`, `bt4.html`).
- **Not verified.** Everything above. The mouth position, the candy flight and the stroke thresholds need a look on a Mac.

### 21.15 Follow-up: Treat, Trick, and the face moves into the menu (R21.28 to R21.30)
- **Toolbar** (replaces the list in 21.14): Treat (id `dkFeed` and the feeding behaviour are unchanged, only the label changes: `desk.treat`, "Treat", zh "給糖"), Pet, Trick (new), More. The mood face is removed from the toolbar. The owner tried to click it and nothing happened, which is the right reaction to something that looks like a button and is not one.
- **Face in the menu.** The Mood meter's label cell holds the word and the face (`Mood 😄`), the face being a plain `aria-hidden` span next to the label; the meter keeps its own `aria-label` and value. The label column is 64 px so "Mood 😄" and "Fullness" both fit.
- **Trick** (wand / sparkle icon, `desk.trick`, "Trick", zh "搗蛋"). `pickTrick(rnd, last)` (companion-core.js) returns one of `TRICKS = spin, spark, ghost, startle, glow`, never `last`. Each press: cooldown 1.5 s; mood `+8` (`trickPet`, cap 100) with `savePet`; one `pet.trick.1..6` line (`PET_LINES.trick = 6`); and the effect, which only calls what the workshop already has, so no program and no per-press allocation:
  - spin: `emote('celebrate')` (spin, hop, icons)
  - spark: `ws.pulse()` (the small lightning flash, a hop and the seam ring)
  - ghost: `ws.setXray(1)`, and `setXray(0)` after 1.2 s
  - startle: `emote('startled')`
  - glow: `ws.setGlowBoost(2.5)`, and back after 1.5 s to the normal value (1, or the night value from `isNight`)
  Before a new trick starts, the previous trick's timers are cleared and Ghost Vision and the glow are reset, so nothing can stay on. Reduced motion: none of the above except a small glow (`setGlowBoost(1.6)` for 1.5 s) and the line.
- **Versions.** `companion-core.js` 4 (importers `companion.js`, `companion-desk.js`, `build.js`), `companion-desk.js` 3, `companion.css` 4, `i18n.js` 18, and the files that import it or a bumped module: `workshop.js` 20 (imports `i18n.js`), `companion.js` 10 (`companion.html`), `build.js` 17, `landing.js` 15, `embed.js` 16, `verify.js` 11, `robot.js` 40, with their HTML loaders (`build.html`, `index.html`, `embed.html`, `verify.html`, `play.html`, `bt4.html`).
