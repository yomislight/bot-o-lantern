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
