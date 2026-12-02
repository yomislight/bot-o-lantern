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

## 22. Seven kinds (2026-12-01 night)
Requirement: R22. Authored without a shell, a browser or Blender: nothing here has been run. Claude Code does the asset split, the browser pass and the tuning (task 1j-15). Supersedes the "three kinds" wording of §2, §5 and §19 where they differ; those sections stay as history.

### 22.1 What changes, by file
| File | Change |
|---|---|
| `public/bots.js` | `KINDS` 7, `STAGE` 7, `FIELDS` kind `[7, 3]`, `WARDROBE` and `COSTUMES` for four kinds, `VERSION` 4, canonical prefix `bol4`, `traits` draws `pick(7)`, weekday helpers, `wallSerials()` (§23.2), re-measured tier comment |
| `public/wardrobe.js` | six new builders, bowtie colours for four kinds, `FIT` entries for four kinds, `ANCHOR_K.faceY` entries |
| `public/workshop.js` | `EYE_MODE` entries, `opts.kinds`, `ensureKind`, sparse `rigs`, arrival warm-up (§22.6) |
| `public/build.html`, `build.js`, `build.css` | seven picker cards with images, Tonight badge, load progress on kind change, backdrop layers per kind |
| `public/index.html`, `landing.js`, `landing.css` | chapter 01 with seven kinds, the wall section (§23) |
| `public/companion.js`, `companion.css`, `embed.js` | `kinds: [recipe.kind]`; one gradient per kind |
| `public/i18n.js` | kind, temper, name, dissect, costume, item, picker and wall copy |
| `tools/asset-pipeline/split_bot.py` | argument guard accepts `mummy`, `cat`, `skeleton`, `zombie` |
| `tools/asset-pipeline/source/`, `public/models/parts/` | four sources and four GLBs (Claude Code) |
| `public/img/kind/`, `public/img/wall/`, `tools/wall/render.html` | pre-rendered images and the dev page that makes them (§23.3) |
| `tests/props.test.mjs` | §22.11 |
| `functions/api/*.js` | no edit (they import `bots.js` helpers whose signatures do not change) |

### 22.2 Data (`bots.js`)
```
KINDS = ['pumpkin','ghost','bat','mummy','cat','skeleton','zombie']      // index = Monday..Sunday
STAGE = ['#E3D4F7','#D3F0E4','#FFDCC8','#F5E6C4','#DCE6FA','#FADADF','#DDF5C9']
FIELDS kind: ['kind', 7, 3]       // field bits 25 -> 26; 3 + 26 + 4 = 33 <= 36, six characters
VERSION = 4                        // canonical string prefix bol4: bol4|<serial>|<kind>|<eye>|<finish>|<head>|<face>|<neck>|<hand>|<back>|<mood>
```
`isValidRecipe` is unchanged: it already checks each slot against the kind's own list, and the largest new list (4 items) fits the existing field sizes (head 8, face 4, neck 4, hand 8, back 4). `DEFAULT` stays `kind: 0` (pumpkin). A build code from version 3 fails the version check and decodes to `null`.

Weekday helpers, pure, no `Date` unless one is passed:
```
kindOfWeekday(jsDay)   // jsDay 0 = Sunday ... 6 = Saturday  ->  (jsDay + 6) % 7      Sun -> 6 zombie, Mon -> 0 pumpkin
weekdayOfKind(kind)    // kind index or name -> (index + 1) % 7                       the inverse, a JS weekday
tonightKind(date = new Date())  // kindOfWeekday(date.getDay()), local time
```
They are inverse bijections, which property 14 checks. `tonightKind` is the only place that reads the clock; everything else takes the kind as an argument, so tests do not depend on the date.

`traits(serial)`: the draw order is unchanged (kind, eye, finish, outfit, mood) and only `pick(3)` becomes `pick(7)`. Each draw still consumes one `rnd()` value, so every serial keeps its eye and its finish; the kind changes for most serials, and the outfit and mood are drawn from the same stream positions but through the new kind's list sizes, so they change too. Consequence: the legendary share stays exactly where it is (8.00 %, it depends on the finish draw only); the rare and common shares move and are re-measured (§22.9). Nothing is deployed, so no one sees the shuffle of serials.

Wardrobe tables (`WARDROBE`) and costumes (`COSTUMES`) are exactly the lists in R22.6 and R22.7, in that order. Costume ids: mummy `explorer`, `bedtime`, `magician`; cat `witch`, `gentleman`, `snack`; skeleton `pirate`, `good_bones`, `beach`; zombie `chef`, `lab`, `party`. Item ids are snake_case, as the existing test requires.

### 22.3 Wardrobe (`wardrobe.js`)
New builders, each about 1 unit big, a few merged meshes (at most about 12), `MeshStandardMaterial` roughness 0.62, flat colours, no texture file. Origin at the attach point, `+y` up, `+z` toward the viewer.
| id | Shape and colour (first estimate) | Anchor |
|---|---|---|
| `pith_helmet` | khaki dome, a narrow brim all round, a darker band, a small brass vent knob | `top` |
| `pirate_hat` | black tricorn: three upturned brims, a cream trim line, a small cream skull dot on the front | `top` |
| `eyepatch` | black oval patch with a thin strap across the head; a flat disc, so it must not hide the glowing eye of the kind it sits on | `face` |
| `chef_hat` | white tall hat: a short band and three puffed lobes on top | `top` |
| `spatula` | long wooden handle, a flat steel blade with three slots, held like the broom (vertical grip) | `handL` |
| `fish` | small orange-pink fish with a tail fin, held by the tail in the hand; a clay look, no scales texture | `handL` |
Colours are written once as constants at the top of the builder. `fish` and `spatula` follow the grip of `broom` and `cane` (`FIT` rotation), so the hand socket lines up.

Bow tie colour per kind (the builder already takes the kind): mummy orange `#ff7a1a`, cat red `#d93b4b`, skeleton purple `#7d3cff`, zombie yellow `#f2c230`. These are first estimates; the aim is a colour that stands out against each body (teal, orange, black, purple).

`FIT[kind][id]` for the four new kinds. Rule for the first pass, so that nothing sits at zero: seed every entry from the existing entry for the same id in the first kind of `KINDS` order that has it, then adjust. Head items on the mummy, skeleton and zombie start from the ghost's values (a round head with no baked hat); cat head items start from the bat's. New props have fresh numbers, written as first estimates. Camera fit (`wornFit`) already includes whatever is worn, so tall hats (chef, pith, pirate) stay in frame.

`ANCHOR_K.faceY` (fraction of head height above the head box bottom, used for `face` anchored items such as the monocle, goggles, sunglasses and eyepatch): mummy 0.40, cat 0.38, skeleton 0.45, zombie 0.42 (first estimates; existing 0.35 pumpkin, 0.42 ghost and bat, and 0.42 stays the fallback).

Item `none` handling, hidden slots and `GLB_ITEMS` are unchanged. The cat's `hat_witch` reuses the loaded GLB; `FIT.cat.hat_witch` is seeded from `FIT.ghost.hat_witch`.

Baked props to respect, as in R19.6: the cat's tail and golden collar ring (cape and bell collar can clip them; the cape starts from the pumpkin's values and pushes out by the tail's depth), the mummy's wrapped body and chest core, the skeleton's ribcage and heart (the cape sits on the back, away from the chest), the zombie's patched shirt. The cat's `back` slot has only the cape, and the skeleton's `angel_wings` use the ghost's entry as a start.

### 22.4 Assets and pipeline (Claude Code)
Same route as the other kinds: a concept image in the jelly style (`tools/asset-pipeline/gen_concept.py`), image-to-3D (`i3d_run.py`), then `split_bot.py` in Blender with the new kind name as the fourth argument, exporting `public/models/parts/<kind>.glb`.
- Sources: `tools/asset-pipeline/source/<kind>_jelly_concept.png` and `<kind>_jelly_trellis.glb` for `mummy`, `cat`, `skeleton`, `zombie`.
- `split_bot.py`: line 27's guard becomes `a[3] not in ('pumpkin', 'ghost', 'bat', 'mummy', 'cat', 'skeleton', 'zombie')`, and the usage strings on lines 2 and 28 list all seven. Size env overrides (done in 1j-5): `TRI_BUDGET` (default 40000), `DRACO=1` (Draco export, level 7, quantization 14/10/12) and `MAX_MB` (default 2.5, the 512 px texture retry). The raw meshes of the new kinds (about 480k faces, thin bandage layers) break at the 40k budget, so they are split with `DRACO=1 TRI_BUDGET=200000 MAX_MB=4` from the raw GLB. The mummy and the zombie also need `SKIP_CUT_EXTRAS=1` (skip pieces cut through by the head cut; add pieces sitting on the head, see the script header), and the zombie `HEAD_MAXW=0.62`. Kind-specific branches (fused arms on the pumpkin and bat, separate head on the ghost) keep their conditions; the four new kinds take the generic path first, and the splitter's own preview images show whether a kind needs a branch (the cat's baked tail may need to stay with the body, the mummy's head wraps may touch the shoulders).
- Node contract as `parts.md`: `part_head`, `part_body`, optional arms, sockets `socket_head`, `socket_back`, `socket_hand_R`, `socket_hand_L`, `socket_hat`. The cat has no wings, so `socket_back` sits on its spine, above the tail's root.
- Each GLB under 4 MB, Draco, aim about 2 MB. If a kind is too large, decimate before the split (not after, to keep the node contract), as for the first three.
- PROVENANCE.md: a dated entry for the four concept images and four image-to-3D runs. Extend only.
- Ghost-style faces: the mummy, skeleton and zombie have a baked glowing eye or socket. The eye-glow shader multiplies that, so eye colour changes recolour the glow but not the baked highlight (R19.5 keeps the textures).

### 22.5 Eye glow and anchors (first estimates)
`EYE_MODE` (0 bright texels glow, 1 dark texels glow), chosen from the descriptions in R22.3 without seeing the meshes:
| Kind | Mode | Reason | Check on a screenshot |
|---|---|---|---|
| mummy | 1 | the head is cream, so a bright rule would light the whole bandage; the dark eye and the pupil are the dark texels | the orange eye must not go black; if it does, add it to the mask |
| cat | 0 | green eyes are the brightest texels on a black head | whisker and nose highlights must not glow |
| skeleton | 1 | the skull is white, so the dark sockets and the dark gaps of the grin are the dark texels | the grin gaps must not glow (the region box limits it to eye height) |
| zombie | 1 | the head is bright lime, the purple eye is darker | stitches and the winking eye must not glow |
The region box in the shader (front of the head, eye height) already restricts the mask. `uYel` (the pumpkin's khaki-yellow rule, §20.2) stays pumpkin-only. Tuning is done on screenshots at `?perf=1` with the hero and lab lights. `faceY` values are in §22.3.

### 22.6 Loading strategy (`workshop.js`)
Today `loadKinds` loads every kind with `Promise.all`, then `buildRig` builds all rigs and `warm()` compiles everything once. With seven kinds that is about 14 MB and seven texture uploads before the first frame, so it changes to "load what is asked for, then the rest on demand".

**API**
```
createWorkshop(container, { kinds: [i, ...], ... })   // kinds to load before resolving; default [DEFAULT.kind]; onProgress covers these only
ws.ensureKind(i)  -> Promise<boolean>                 // true when the kind is built and compiled; false on failure; never rejects; de-duplicated
ws.kindState(i)   -> 'idle' | 'loading' | 'ready' | 'failed'
ws.events: 'kindloading' {kind}, 'kindprogress' {kind, p}, 'kindready' {kind}, 'kindfail' {kind}
ws.thumbnail(kind, size) -> canvas | null             // new; only for a ready kind
ws.thumbnails(size)                                    // unchanged, now returns the ready rigs only; the lab no longer calls it
```
**State.** `rigs` stays a dense array of built rigs (every existing loop over it stays valid). A new `rigAt = new Array(KINDS.length).fill(null)` indexes them by kind. `switchRig(idx)` and the recipe code read `rigAt[idx]`. `kdata` becomes per-kind, created by `loadKind(i)`.
**Loader.** One `GLTFLoader` and one `DRACOLoader` live as long as the workshop (the Draco loader is no longer disposed after the first load); `dispose()` frees them. The GLB wardrobe items (`hat_witch`) still load once with the first batch, because the ghost and the cat wear it. `loadKind(i)` reports `p` from the loader's progress callback (indeterminate steps if the length is unknown) as `kindprogress`.
**Arrival** (runs once per kind, after its GLB is parsed, before it can be shown): `analyse` and `buildRig` as now, then `hookGain` on its materials, `renderer.initTexture` for its textures, `bloomAdd(rig.group)` (the part of `setupBloom` that classifies objects, factored out so the bloom lists grow without a full scene traverse), then `warmRig(rig)`: hide every other rig, set every finish and Ghost Vision on this rig's meshes, `renderer.render` and `renderBloomed(0)` for each (the same passes as `warm()`, whose body is now `warmRigs(rigs)`), restore. It returns when the compile is done, so a kind is never visible before it is compiled.
**Programs.** The program cache key does not include geometry, so a new kind only adds programs when its materials differ (a map or flag the others lack). `progBase` is advanced by what each arrival compiled, and the overlay shows `programs N (+0 since load, arrivals +M)`. The requirement is `+0 since load` after every kind has been shown once; Claude Code reads `window.__perf.programsSinceLoad` after cycling all seven in the lab and on the landing.
**Showing a kind that is not ready.** `setRecipe(rec)` for a kind with no rig sanitizes the recipe, stores it as `pending`, starts `ensureKind`, emits `kindloading`, and returns the sanitized recipe without changing the stage, so the previous bot stays and no blank frame appears. A later `setRecipe` for a ready kind clears `pending` (the last request wins). When the kind is ready, `pending` is applied with its original options and `kindready` fires. On failure, `kindfail` fires and `pending` is dropped.
**Page side.** Lab and landing show a slim bar (`#kindLoad`, CSS variable `--p`, same look as `#loader`) and a live-region line (`pick.loading`, `{kind}` localised) on `kindloading` and `kindprogress`, and hide it on `kindready` and `kindfail`; on failure the live region says `pick.err`. The lab moves to step 2 only after `ensureKind` resolves true, so the step never opens on a blank stage.
**Prefetch.** Lab: `pointerenter` and `focus` on a picker card call `ensureKind` once for that kind (skipped when `navigator.connection?.saveData`). Landing: while chapter 01 shows kind `k`, `ensureKind(k + 1)` runs (same data-saver rule), and the first batch is `kinds: [0]`. Companion, embed and the overlay pass `kinds: [recipe.kind]`.
**Memory.** Each ready kind keeps its GLB's geometry and one 2048 texture on the GPU. Seven kinds is the worst case after a full tour. No eviction is built in; if Claude Code measures trouble on phones, evict the least recently shown kind beyond four (programs stay cached, only geometry and texture go).
**Perf overlay and `debugInfo`** list `kinds: ['pumpkin:ready', ...]`.

### 22.7 Picker and landing layout
Picker (`build.html` step 1, `.pick-grid`, `.pick-card`): each card is a button on its stage colour holding the pre-rendered image (`<img>`, `width` and `height` set, `alt=""` because the name is beside it), the weekday (`wall.day.<i>`), the kind name, and for tonight's kind a pill `pick.tonight`. The card's accessible name reads "<kind>, <weekday>" plus ", Tonight".
| Width | Layout |
|---|---|
| 1280 px | one row of seven cards, each about 150 px wide (grid `repeat(7, minmax(0, 1fr))`, gap 12, container `min(1180px, 100%)`), image about 126 px square. Fits above the summon link at 800 px height |
| 800 px | four cards, then three, centred (grid `repeat(4, minmax(0, 1fr))`, last row centred with `justify-content` on a flex wrap), image about 150 px |
| 375 px | a single column of seven rows, `104px 1fr` as today but with a 72 px image and a row height of at most 84 px, so the list is about 620 px; the step scrolls vertically if the screen is shorter. No horizontal scroll |
`build.css` also gets one backdrop layer per new kind (the existing three layers crossfade by `body[data-kind]`), and `companion.css` one gradient per new kind from the same `STAGE` values.

Landing chapter 01 (`index.html` `#c1`, `landing.js` case 1): seven `<li>` rows in `#headRows`, each `<b class="sp-n">` reading "Mon · Pumpkin" (two `data-i18n` spans, so it re-renders on `langchange`) and `<em class="sp-t" data-i18n="land.sp.<kind>">`. `--len` goes from 250 to 600 (about 86 vh per kind, the first three had about 83). `kind = min(6, floor(p * 7))`, `loc` is the fraction inside that kind's seventh. Camera tables, first estimates: `az` base `[-0.4, 0.15, -0.15, 0.2, -0.25, 0.1, -0.2]`, and the pull-back `fit` `[1, 1.4, 1.22, 1.3, 1.2, 1.3, 1.25]` (desktop only), tuned on a screen. `ANCHOR[1]` (rail click) stays 0.05. At 375 px only the active row is shown (`#headRows li:not(.on)` hidden at 760 px and under) so seven rows never push the copy out of the lower half.
The copy that says three changes to seven (`land.1.b`, `pick.sub`). `land.t.legendary` ("Golden pumpkin, holographic ghost, glow-in-the-dark bat") describes finishes and stays.

### 22.8 Copy (`i18n.js`)
All keys are paired zh and en, no exclamation marks, no brands or film titles. Entries use the existing `['key', zh, en]` shape.
- Kind names: `build.kind.mummy` 木乃伊 / Mummy, `build.kind.cat` 黑貓 / Black Cat, `build.kind.skeleton` 骷髏 / Skeleton, `build.kind.zombie` 殭屍 / Zombie.
- Tempers (`land.sp.*`, one line, same voice as the existing three):
  - mummy: 「裹得很緊，話很少，拆開才有驚喜。」 / "Wrapped tight, few words, worth unwrapping."
  - cat: 「優雅，獨立，絕對不是你的寵物。」 / "Elegant, independent, certainly not your pet."
  - skeleton: 「骨子裡很樂觀，笑起來每顆牙都在。」 / "Optimistic to the bone, grins with every tooth."
  - zombie: 「慢吞吞，有點傻，但很認真。」 / "Slow, a little goofy, entirely sincere."
- Dissect lines (`dx.spec.head.<kind>`, `dx.spec.body.<kind>`, `dx.spec.arms.<kind>`; the gold and holo lines are generic and stay):
  - mummy: 「木乃伊皮層：60% 是繃帶，40% 是沒說出口的話」「纏身：一層又一層，拆到一半就後悔」「纏手臂：繃帶打了蝴蝶結，保固三千年」 / "Mummy cortex: 60% gauze, 40% things left unsaid" "Wrapped torso: layer after layer, regret halfway through" "Wrapped arms: bandage bows, three-thousand-year warranty"
  - cat: 「貓咪皮層：80% 是傲嬌，20% 是追光點」「貓身：柔軟，圓潤，尾巴自有主張」「貓掌手臂：專門把東西推下桌」 / "Cat cortex: 80% attitude, 20% chasing light dots" "Cat torso: soft, round, tail with opinions" "Paw arms: dedicated to pushing things off tables"
  - skeleton: 「骷髏皮層：0% 腦，100% 笑容」「肋骨身：每一根都數過，還是少一根」「骨手臂：揮手時會喀啦響」 / "Skull cortex: 0% brain, 100% grin" "Rib torso: counted every rib, still one short" "Bone arms: rattle when waved"
  - zombie: 「殭屍皮層：縫了十二針，還在慢慢想事情」「補丁身：補丁比衣服還多」「軟綿手臂：抬到一半會想想為什麼」 / "Zombie cortex: twelve stitches, still thinking it over" "Patched torso: more patches than shirt" "Floppy arms: pause mid-lift to wonder why"
- Names: `name.pre.<kind>` and `name.suf.<kind>`, six entries each in both languages, joined by `|` like the existing lists. Themes (the writer picks the words, original, short, friendly): mummy (gauze, wrap, linen, sand, tomb, scarab; suffix bandage-like or ancient-but-cute), cat (velvet, whisker, midnight, mochi, soot, purr; suffix mew, paws, tail, bell), skeleton (rattle, chalk, bony, ivory, marrow, clack; suffix bones, rib, jaw, joint), zombie (moss, lumpy, mellow, stitch, groggy, pudding; suffix lurch, patch, shuffle, stitch, nap, mumble; no gore). Same length in zh and en.
- Costume names: `costume.<kind>.<id>` for the twelve costumes, from R22.7.
- Items: `item.pith_helmet` 探險帽 / Pith helmet, `item.pirate_hat` 海盜帽 / Pirate hat, `item.eyepatch` 眼罩 / Eyepatch, `item.chef_hat` 廚師帽 / Chef hat, `item.spatula` 鍋鏟 / Spatula, `item.fish` 小魚 / Fish. Property 10 (§19.10) requires them, and no orphan `item.*` key may remain.
- Picker: `pick.tonight` 今晚 / Tonight, `pick.loading` 「正在載入{kind}」 / "Loading {kind}", `pick.err` 「{kind} 載入失敗，先回到原本的角色」 / "Could not load {kind}. Staying with the one on stage". `pick.sub` and `land.1.b` say seven: 「七個完整的角色，一週七晚各一個。客製都在角色內完成。」 / "Seven whole characters, one for every night of the week. You customise inside the one you pick." and 「南瓜、幽靈、蝙蝠、木乃伊、黑貓、骷髏、殭屍。七個完整的角色，各有各的脾氣。」 / "Pumpkin, ghost, bat, mummy, cat, skeleton and zombie. Seven whole characters, each with a temper of its own."
- Weekdays: see §23.8 (they serve the picker, the landing rows and the wall).
- `build.css` line 28's comment ("three characters load") and `pick.sub` are the only other places that count characters.

### 22.9 Rarity after seven kinds (to be measured)
Legendary stays 8.00 % (the finish draw is unchanged, §22.2). Rare and common move because each kind's lists differ in size: a free mix draws a slot from the whole list, the zombie's back is always empty, the cat and mummy have single-item face and back slots, and the skeleton has the most items. Procedure for task 1j-15: run the same script as for §19.4 over serials 0..9999 with the seven kinds, record common, rare and legendary here, set `TARGET` in `tests/props.test.mjs` to the measured values, update the comment above `FINISH_CUTS` in `bots.js`, and keep the tolerances (±2 points, legendary ±1.5). The kind share bounds in that test change from 0.28..0.39 to `1/7 ± 0.03` (0.113 to 0.173). The costume share bound (0.46 to 0.56) is re-measured the same way. If rare moves by more than 6 points, report it as an open question instead of adjusting the rule.
Measured by Claude Code over serials 0..9999 with the seven kinds (2026-12-01 night, task 1j-15): **common 48.36 %, rare 43.64 %, legendary 8.00 %**; whole costumes 50.30 %. Rare moved by +3.7 points against the three-kind numbers of §19.4 (39.94 %), under the 6-point limit, so the rule (rare = score ≥ 4) is unchanged. Legendary did not move, as predicted. `TARGET` in `tests/props.test.mjs` holds these numbers and the rare and common tolerance is back to 0.02 (71 tests pass).

### 22.10 Other surfaces
- `companion.html` (`companion.js` line 119) and `embed.js` call `createWorkshop(..., { kinds: [recipe.kind] })`. The recipe is resolved before the workshop, so no other kind is fetched. Task 1j-15 checks the network panel: one kind GLB, plus `hat_witch.glb` (the first batch always loads the GLB wardrobe items; the file is small).
- The desktop pet and the Mac app need no change: they render whatever kind the code says (R21).
- `verify.html` has no 3D. `claim.js` (cover card, chat avatar) takes `STAGE[kind]` already.
- `localName`, `claim` rows, cover chips and the dissect list work from the tables above. `localName` uses `name.pre.<kind>` and `name.suf.<kind>`, so a kind without them returns an empty word; property 13 guards that.
- Share view: `build.html#s=<serial>` loads `traits(serial).kind` through `ensureKind` before showing the claim screen, so the bot never shows as a blank stage.

### 22.11 Added properties
11. `decode(encode(r))` equals `r` for every valid recipe of every kind (the recipe generator draws all seven kinds, and slot values are clamped to the kind's list). Every wardrobe list fits its `FIELDS` size, every costume item exists in its kind's slot list and each kind has exactly three costumes (extends §19.10.9). The single-item exceptions in the sanity test (`oneIsFine`) and the hidden-slot list are updated to match R22.6: single-item slots `mummy.face`, `mummy.back`, `cat.face`, `cat.back` are added, hidden slots are `bat.back`, `ghost.face`, `zombie.back`.
12. Over serials 0..9999, each kind's share is within `1/7 ± 0.03`, and every kind occurs. Legendary share is within the old tolerance of 8 %. Rare and common are within the re-measured targets (§22.9).
13. Every kind has `build.kind.<kind>`, `land.sp.<kind>`, `name.pre.<kind>` and `name.suf.<kind>` (six entries each, equal in zh and en), `dx.spec.head|body|arms.<kind>`, `STAGE`, a wardrobe and three costumes with `costume.<kind>.<id>` copy, and `pick.tonight`, `pick.loading`, `pick.err` exist. `STR.zh` and `STR.en` key sets stay equal.
14. `kindOfWeekday` maps 0..6 onto the seven kinds without repeats; `weekdayOfKind(kindOfWeekday(d)) === d` for every `d`; `kindOfWeekday(weekdayOfKind(k)) === k` for every kind; Monday (1) is pumpkin and Sunday (0) is zombie; `tonightKind(new Date(2026, 11, 1))` is ghost (1 December 2026 is a Tuesday).

### 22.12 Risks
| Risk | Mitigation |
|---|---|
| A new GLB splits badly (the cat's tail, the mummy's wraps fused to the shoulders) | `split_bot.py` preview images per kind; keep the tail with the body; decide per kind in the first run and log it |
| Eye glow lights the wrong texels (bright bandage, white skull) | `EYE_MODE` and region box are per kind; tune from screenshots; a kind may need a custom mask as a last resort |
| Arrival compile adds programs | Measure; report arrival programs separately; the overlay keeps `+0 since load` meaningful |
| Seven textures on a phone GPU | Load only what is shown; optional eviction beyond four kinds |
| The user scrolls fast through chapter 01 | Latest-request-wins `pending`, the previous bot stays, the slim loader shows; prefetch only the next kind |
| Picker images missing on first deploy | The card works without them (stage colour and name); task 1j-15 renders them before any deploy |
| Item clipping on new heads (chef hat on a lime head, pith helmet on bandages) | `FIT` seeded from the nearest existing entry, then tuned per kind in the browser pass |
| `traits` shuffle breaks something that pinned old serials (docs, tests, README) | Search for pinned serials and old build codes in tests, README and PROVENANCE before 1j-13 is closed |
| Weekday helpers read the local clock | Only `tonightKind` does, and callers show the result as a label, never as data stored in a recipe or code |

### 22.13 Versions
Bump every changed module import by one from its current value, and the loaders of anything that imports it: `bots.js` (imported by `workshop.js`, `build.js`, `landing.js`, `companion.js`, `embed.js`, `verify.js`, `claim.js` where present), `wardrobe.js` (imported by `workshop.js`), `workshop.js` (imported by `build.js`, `landing.js`, `companion.js`, `embed.js`), `i18n.js` (imported by `workshop.js`, `landing.js`, `build.js`, `companion.js`, `companion-desk.js`, `embed.js`, `verify.js`, `robot.js`; `robot.js` itself is loaded by `play.html` and `bt4.html`), `build.js` and `build.css` (`build.html`, and `build.css` is also linked by the companion, verify and embed pages), `landing.js` and `landing.css` (`index.html`), `companion.js` and `companion.css` (`companion.html`), `embed.js` (`embed.html`). New files start at `?v=1`: `wall.js`. GLB URLs carry their own `?v=1` (`PART_URL` in `workshop.js`), so the four new files need no bump, and the three existing ones are not touched.

## 23. Bot wall (2026-12-01 night)
Requirement: R23. A 2D landing section of 35 bots: the first serials of each weekday kind, as images that link into the lab. Authored without a shell, a browser or Blender.

### 23.1 Files and markup
| File | Role |
|---|---|
| `public/wall.js` (new, `?v=1`) | builds the columns and tiles from `wallSerials()`, handles Tonight, shuffle, the narrow layout and `langchange`. Imports `bots.js` and `i18n.js` only, so the wall works even if WebGL fails |
| `public/index.html` | the `#wall` section between `#c5` and `#c6`; `<script type="module" src="wall.js?v=1">` next to `landing.js`; the `.prog` end label `05` becomes `06` |
| `public/landing.css` | wall styles (a block at the end, "wall"), the `#stage` fade variable |
| `public/landing.js` | measures `#wall`, writes `--wall`, pauses the render loop, adds the rail entry and progress `06` (§23.6) |
| `tools/wall/render.html` | dev-only renderer of the tile images (§23.3) |
| `public/img/wall/<serial>.webp`, `public/img/kind/<kind>.webp` | images, made by Claude Code |

```html
<section class="wall" id="wall" aria-labelledby="wallT">
  <div class="wall-in">
    <p class="label"><span class="no">06</span><i class="rule"></i><span data-i18n="wall.c"></span></p>
    <h2 class="ch-title" id="wallT" data-i18n-html="wall.t"></h2>
    <p class="ch-body" data-i18n="wall.b"></p>
    <div class="wall-bar"><button type="button" class="btn btn-line" id="wallShuffle" data-i18n-aria="wall.shuffle.aria"><span data-i18n="wall.shuffle"></span></button></div>
    <div class="wall-cols" id="wallCols"></div>
  </div>
</section>
```
`wall.js` fills `#wallCols`:
```html
<section class="wcol" data-kind="mummy" data-tonight="1" aria-labelledby="wc3">
  <h3 class="wcol-h" id="wc3"><span class="wd">Thu</span><span class="wk">Mummy</span><b class="wtn">Tonight</b></h3>
  <ul class="wtiles">
    <li><a class="tile" href="build.html#s=1234" data-tier="rare" style="--stage:#F5E6C4" aria-label="Wisp Gourd, Tomb Explorer, serial 1234, rare. Open in the lab.">
      <img src="img/wall/1234.webp" width="320" height="320" loading="lazy" decoding="async" alt="Wisp Gourd">
      <span class="t-serial">#1234</span><i class="t-dot" aria-hidden="true"></i>
      <span class="t-info" aria-hidden="true"><b>Wisp Gourd</b><em>Tomb Explorer</em></span>
    </a></li>
  </ul>
</section>
```
`.wtn` exists only on tonight's column. Names come from `localName(traits(serial), getLang())`; costume from `costumeOf` (`costume.<kind>.<id>`), `wall.mix` when the outfit is a free mix of items, `wall.bare` when nothing is worn; tier text from `claim.tier.<tier>`. The link is `build.html#s=<serial>` (the share route of R4.4, which opens the claim view). `wall.js` re-runs its render on `langchange`, on the narrow media query changing and after a shuffle (it reuses the same `<img>` nodes by serial, so no image is requested twice).

### 23.2 `wallSerials()` (`bots.js`, pure)
Returns a flat array of 35 serials: kind-major, five per kind in `KINDS` order, ascending inside each kind. Deterministic: it uses only `traits`, `tierOf`, `KINDS` and constants.
```
WALL_PER_KIND = 5, WALL_MIN_LEGENDARY = 3
for each kind k in KINDS order:
  scan serials 1, 2, 3, ... with traits(s).kind === k      // 0 is never used; one shared scan pointer per kind
  column[k] = the first five matches
// rare rule, kinds in KINDS order
for each k with no tile of tier 'rare' in column[k]:
  r = next serial after the column's scan pointer with traits(r).kind === k and tierOf === 'rare'
  replace the last 'common' tile of column[k] by r        // a column without a rare tile has no 'rare' to lose; if it has no 'common' tile, replace its last tile
// legendary rule
while legendary count < 3 and some kind can still change:
  k = the first kind in KINDS order whose column has no 'legendary' tile (if every column has one, stop)
  l = next serial after k's scan pointer with traits(l).kind === k and tierOf === 'legendary'
  replace the last 'common' tile of column[k] by l; if there is none, the last 'rare' tile when the column keeps at least one other rare tile; otherwise skip this kind for this round
sort each column ascending; concatenate
```
Properties it keeps: 35 distinct serials (each serial has one kind, and the pointer only moves forward), every column has at least one rare tile, at least three legendary tiles on the wall (the legendary share is 8 %, so about 2.8 are expected naturally and the rule rarely changes more than one column), columns ascending. If a scan reaches 9999 without a match the function stops looking and returns the best it has (this cannot happen in practice: a legendary kind-k bot is about 1 % of serials). The result is cached in a module variable. The tile images depend on it, so a change to `traits`, `tierOf`, a wardrobe list or a costume after the render makes the images stale; the render page always reads the live function, and property 17 fails when an image is missing.

### 23.3 Rendering the tiles (`tools/wall/render.html`, dev only)
The page is not under `public/`, not deployed, and not linked. Claude Code runs a small dev server that serves `public/` at `/`, serves `tools/` at `/tools/`, and accepts `POST /save?name=<name>` with a data URL as body; writing and converting the files is not part of this spec.
1. `<base href="/">` first, so `models/parts/...` resolves as it does on the site; the same importmap as `build.html` (three 0.170.0 from the CDN); then a module script importing `/bots.js`, `/workshop.js`.
2. `createWorkshop(stage, { embed: true, theme: 'lab', interactive: false, stitchIntro: false, kinds: [0] })`. Query: `?size=320` (default 320), `?only=wall`, `?only=kinds` or `?only=<serial>`.
3. For each kind `k` in order: `await ws.ensureKind(k)` (false: log, add to `failed`, continue). For each serial of that kind from `wallSerials()`: `ws.setRecipe(traits(serial), { animate: false })`, `ws.wakeNow()`, wait two frames (with a 60 ms timer as fallback because rAF does not fire in a hidden tab), `ws.renderNow()`, `const c = ws.snapshot(size)`, then `POST /save?name=<serial>` with `c.toDataURL('image/png')`. `snapshot` draws the bot alone, transparent, at rest, awake, with what is worn included in the camera fit, using the live renderer, so tone mapping matches the screen.
4. After the wall serials, the seven picker images: `ws.setRecipe({ ...DEFAULT, kind: k }, { animate: false })`, `ws.snapshot(360)`, `POST /save?name=kind_<kind>`.
5. Names are checked on the page (`/^(\d{1,4}|kind_[a-z]+)$/`), a failed POST is retried once and then stops the run with a visible message. The page lists what it has sent, sets `document.title = 'done'` and `window.__wallDone = { ok, failed: [...] }` so a headless run can wait for it.
6. Claude Code converts each PNG to webp (quality about 80, alpha kept) into `public/img/wall/<serial>.webp` and `public/img/kind/<kind>.webp`, and checks the total: wall tiles under 1.2 MB (about 30 KB each), picker images under 300 KB.

### 23.4 Tile UI (`landing.css`)
- Tile: `aspect-ratio: 1`, `border-radius: 16px`, background `linear-gradient(180deg, color-mix(in srgb, var(--stage) 60%, #fff), var(--stage))` (the `--stage` custom property is set per tile from `STAGE[kind]`), image `object-fit: contain`, `transition: transform .18s, box-shadow .18s`.
- Serial: bottom-left, 11 px, tabular numbers, dark ink (`#2a1c44`) on the stage colour. Tier dot: top-right, 10 px. Shape carries tier as well as colour: common a small circle in muted grey-violet, rare a diamond in `--accent2` purple, legendary a four-point star in gold (`#ffc247`); shapes by `clip-path`. Legendary shimmer: a 3 s `background-position` sweep on the dot plus a soft gold `box-shadow` pulse on the tile border; `@media (prefers-reduced-motion: reduce)` removes both and keeps the gold dot.
- Hover and `:focus-visible`: `transform: translateY(-4px)`, a stronger shadow, and `.t-info` (name over costume, 12 px and 11 px, on a translucent night panel) slides up over the bottom of the tile. `@media (hover: none)` shows `.t-info` below the image all the time instead, so touch visitors see names. Reduced motion: no transform and no slide; the info appears and disappears without transition.
- Focus ring: the site's own (orange outline with the purple outer shadow), offset 3 px. Tiles are `<a>` elements, so Tab, Enter and the browser's own link behaviour work.
- Column: `.wcol` has a quiet border; `data-tonight="1"` gets an orange border, a faint orange fill and the `.wtn` pill. Header: weekday abbreviation (`wall.day.<i>`) in the accent colour, kind name (`build.kind.<kind>`) beside it.
- Shuffle: `#wallShuffle` is an ordinary outlined button, `aria-label` from `wall.shuffle.aria`, no live-region announcement. Each press shuffles each column with Fisher-Yates and `Math.random` (display order only; this is the one place in the wall that may use randomness), reappends the existing `<li>` nodes in the new order, and plays a 160 ms opacity settle on the tiles (none under reduced motion). Pressing it again reshuffles. Language change or the narrow query re-renders from the shuffled order (kept in a module variable); reload restores the default order.

### 23.5 Layout at three widths
| Width | Layout |
|---|---|
| 1280 px | `.wall-in` width `min(1240px, 100% - 96px)`; `.wall-cols` is `grid-template-columns: repeat(7, minmax(0, 1fr))`, gap 14 px, so a column is about 157 px and a tile about 145 px; one column is about 1000 px tall (header 56 + five tiles of about 185 with their gaps). Title block above: label, title at the chapter title size, one line of copy, the Shuffle button right-aligned on the title row |
| 800 px | container padding 24 px; same seven columns, gap 8 px, a column about 100 px and a tile about 94 px; header shows the abbreviation over the kind name at 12 px; serial 10 px; `.t-info` text ellipsised to one line; the Tonight pill shrinks to 9 px text on its own line (the header still says Tonight) |
| 375 px (anything up to 760 px) | `.wall-cols` becomes a horizontal scroll strip: `display: flex; overflow-x: auto; scroll-snap-type: x mandatory; gap: 12px; padding-inline: 20px; overscroll-behavior-x: contain`, each `.wcol` is `flex: 0 0 78vw; scroll-snap-align: start` so the next column peeks in. Inside a column the five tiles are a two-column grid (three rows, the last cell empty), so a column is about 560 px tall. DOM order is tonight first, then the following nights wrapping round (Thu, Fri, Sat, Sun, Mon, Tue, Wed on a Thursday), so keyboard order matches the visual order. The page itself never scrolls horizontally (`.wall` has `overflow-x: clip`, the strip scrolls inside it). `.t-info` is always visible under the image |
Desktop order is always Monday to Sunday, whatever tonight is.

### 23.6 Landing integration (`landing.js`, `landing.css`)
- `measure()` also stores `wallTop` and `wallBottom` (absolute). `outroTop` is measured as now, after the section is inserted, so the outro logic shifts with it.
- `sync()` computes `wallK` from the wall's rectangle: it rises from 0 to 1 as the top of the wall passes from 85 % to 25 % of the viewport height, and falls again from 1 to 0 as the bottom passes from 90 % to 30 %. It writes `--wall` on `body` and, on a change of `wallK >= 0.98` only, calls `ws.setPaused(true | false)` (the loop stops while nothing of the bot shows, and starts again for the outro). `landing.css`: `#stage { opacity: calc(1 - var(--wall, 0)); }`, with no CSS transition (scroll-linked).
- `act` is untouched by the wall (it stays 5 until the outro), so chapter 05's gold finish and camera stay as they are when the bot fades back in.
- Rail and progress: `buildRail` appends a seventh button after the chapter buttons, labelled by `wall.c` through `data-i18n-aria`, number `06`, scrolling to `wallTop - header height`. `progNo` shows `06` while `y >= wallTop - 0.5 vh` and `y < outroTop - 0.5 vh`. The progress bar's end label in `index.html` is `06`.
- Reduced motion: nothing here is time-based, so it needs no branch.

### 23.7 Performance
No WebGL, no shader program and no `poke()` from the wall. 35 images, each lazy (`loading="lazy"`), `decoding="async"`, fixed `width` and `height` plus `aspect-ratio`, so there is no layout shift. Target under 1.2 MB in total (about 30 KB each at webp quality 80; lower the quality to 70 if the total is over). Shuffle moves existing nodes only. One `matchMedia` listener and the `langchange` handler. The picker images (`public/img/kind/`, 7 files, about 40 KB each) are fetched by the lab only.

### 23.8 Copy (`wall.*`, paired zh and en)
| Key | en | zh |
|---|---|---|
| `wall.c` | The wall | 牆 |
| `wall.t` | Seven nights,<br>thirty-five bots. | 一週七晚，<br>三十五隻 bot。 |
| `wall.b` | One character for every night of the week, five of each. Open one to see it in the lab. | 一週七晚各有一個角色，每個五隻。點開一隻，就能在組裝台看到它。 |
| `wall.tonight` | Tonight | 今晚 |
| `wall.shuffle` | Shuffle | 洗牌 |
| `wall.shuffle.aria` | Shuffle the bots in each column | 打亂每一欄裡 bot 的順序 |
| `wall.open` | {name}, {costume}, serial {serial}, {tier}. Open in the lab. | {name}，{costume}，序號 {serial}，{tier}。在組裝台打開。 |
| `wall.col` | {day}, {kind} | {day}，{kind} |
| `wall.mix` | Your own mix | 自由混搭 |
| `wall.bare` | No costume | 沒有服裝 |
| `wall.day.0` to `wall.day.6` | Mon Tue Wed Thu Fri Sat Sun | 週一 週二 週三 週四 週五 週六 週日 |
| `wall.dayl.0` to `wall.dayl.6` | Monday to Sunday | 星期一 到 星期日 |
`wall.day.*` also feed the landing rows and the picker cards, and `pick.tonight` equals `wall.tonight` in text (two keys so the picker can change on its own). Index 0 is Monday (the same order as `KINDS`). The tier word reuses `claim.tier.common|rare|legendary`. No exclamation marks. The i18n parity test covers all of them.

### 23.9 Added properties
15. `wallSerials()` returns 35 distinct integers in 1..9999; slice `[5k, 5k + 5)` are exactly the serials with `traits(s).kind === k`, for each `k` in `KINDS` order.
16. Every column has at least one serial whose `tierOf(traits(s))` is `rare`, and the wall has at least three `legendary` serials.
17. Two calls return deep-equal arrays; each column is ascending; serial 0 never appears. When `public/img/wall/` exists, every wall serial has `public/img/wall/<serial>.webp` and every kind has `public/img/kind/<kind>.webp` (skipped, with a note, when the folder does not exist yet).
18. `STR.zh` and `STR.en` hold the same `wall.*` keys (the parity test); `wall.day.0..6` and `wall.dayl.0..6` exist; no `wall.*` string contains `!` or `！`.

### 23.10 Risks
| Risk | Mitigation |
|---|---|
| Images go stale after a later change to `traits`, `tierOf` or a wardrobe list | The render page reads the live `wallSerials()`; property 17 fails on a missing file; re-render is one run |
| 35 images exceed 1.2 MB | webp quality 70, or 256 px source (the tile shows at most 157 px, so 2x is 314) |
| 100 px tiles at 800 px are too small to read | Serial and name shown on hover or focus; at 800 px only. If it still fails in the browser pass, switch the wall to the swipe layout up to 900 px |
| Horizontal strip fights vertical page scroll on phones | Only the strip scrolls on x (`overscroll-behavior-x: contain`); y gestures fall through to the page; `touch-action: pan-y pinch-zoom` on the tiles |
| The pinned bot fades but `ws` keeps rendering | `setPaused(true)` at full fade, reset on the way back; checked with `?perf=1` (idle) |
| A tile's costume line reads oddly for a free mix | `wall.mix` and `wall.bare` give two plain fallbacks; edit copy only |
| Visitor in another time zone sees another "Tonight" | Intended: the local weekday decides, and it is only a highlight and a column order |

### 23.11 Versions
New `wall.js` `?v=1` (`index.html`). `landing.js`, `landing.css` and `index.html` follow §22.13. `i18n.js` carries the `wall.*` keys in the same bump as §22.13.

## 24. Owner review fixes (2026-12-02)
Requirement: R24. Three notes from the owner's morning review of the landing page. Authored without a shell or a browser.

### 24.1 Hero eyes start in the middle (`workshop.js`)
Cause. `setView` (first call) snaps the drawn view `vc` to the goal `vg` and calls `layout()`, which only sets `camDirty = true`. The render loop's view branch (`if (view) { ease vc to vg; if (mv > 0.0004) applyView(); } else if (camDirty) placeCamera();`) never looks at `camDirty`, and after the snap `vc` equals `vg`, so `mv` is 0 and `applyView()` never runs. The camera keeps the placement made before view mode (`placeCamera` with no view offset: the bot centred, `cx` 0.5) until the first scroll changes a goal. Then `mv` is above the threshold, `applyView()` finally applies the already-snapped `cx` 0.68 and the bot appears to jump. The loop also stops after 2 s without activity, which is why the wrong first frame can sit there.

Fix, in two small edits:
- `setView`: on the first call, after `Object.assign(vc, vg); layout();` call `applyView()` and clear `camDirty` when it could draw (`W >= 2`), so the first frame is right. Later calls keep easing.
- Loop: in the `view` branch also apply when `camDirty` is set (`if (mv > 0.0004 || camDirty) { if (mv > 0.0004) busy = true; applyView(); camDirty = false; }`), so a resize or a `layout()` in view mode re-applies the current view even when the goal did not move (this also fixes a stale camera after a window resize on the landing).
- `resetView()`: when `view` is on, `Object.assign(vc, vg)` and mark the camera dirty (the "re-entering view mode" case).
Narrow screens keep `cx` 0.5 by design; they were never wrong because the centred placement and the goal agree.

### 24.2 Landing copy: the voice
The copy is rewritten for a person's voice. Checks that tests can make: no `!` or `！`, no em-dash, none of the zh turns 「不僅」, 「同一隻」, 「讓它成為」, no en sentence starting "Same ". The rest (no rhythm of three, concrete details, natural Taiwanese Mandarin) is judged by reading. Hero block (en / zh-Hant):
| Key | en | zh-Hant |
|---|---|---|
| `land.c0` (eyebrow) | The lab | 實驗室 |
| `land.h1` | Your AI bot<br>needs a body. | 你的 AI 機器人<br>需要一個身體。 |
| `land.sub` | Choose a chunky character and give it a hat. Then pull the lever, and lightning wakes it up. | 選一隻圓滾滾的角色，替它戴頂帽子。拉下拉桿，閃電會把它劈醒。 |
| `land.cta` | Go to the lab | 進實驗室 |
| `land.free` | Free, no account needed. | 免費，不用註冊也能玩 |
Other keys follow the same rules: chapter titles and bodies `land.1`..`land.5`, `land.t.*`, `land.awake`, the seven `land.sp.*` tempers (one concrete detail each, for example the ghost "says sorry when it drifts through you" and the cat "sits on whatever you were using"), `wall.b`, and the legacy `hero.label` and `hero.sub`. The label `land.c2` becomes "Dress-up" (換裝) because the chapter title already said "Make it yours".

### 24.3 Hero typography (`landing.css`, scoped to `#c0`)
- Copy column: from 761 px up the hero copy spans 6 of the 12 grid columns, so its right edge is about 0.49 of the viewport width at every desktop width (628 px at 1280, 708 px at 1440, 538 px at 1101). The bot stands at `cx` 0.68, so its left edge is well right of that. Phones keep the single column in the lower half.
- Headline: `font-size: clamp(34px, 3.2vw + 14px, 84px)` (55 px at 1280, 60 px at 1440, 34 px at 375), `font-stretch: 112%`, `line-height: 1.04`, `letter-spacing: -.015em`. With the new text this is two lines at 1280 and 1440 and two to three on a phone and a tablet (never more than three).
- Lede: `font-size: clamp(1.15rem, 1.05rem + .25vw, 1.3rem)` (about 1.25 rem at 1280), `max-width: 34ch`, `line-height: 1.55`, 18 px under the headline.
- Actions: the button and the free note share one baseline (`align-items: baseline`), button 28 px under the lede.
- No new font; Archivo and Noto Sans TC stay.

### 24.4 Cute names (`kind.nick.<kind>`, `i18n.js`)
| Kind | zh-Hant | en | Why |
|---|---|---|---|
| pumpkin | 噗噗 | Pom | round, a puff of a sound |
| ghost | 咻咻 | Wibble | the whoosh of floating, wobbly |
| bat | 啾啾 | Skoot | a squeak, always scooting off |
| mummy | 捲捲 | Wrappy | wrapped up in rolls |
| cat | 墨墨 | Miso | ink black, soft |
| skeleton | 嘻嘻 | Jangle | giggles and rattles |
| zombie | 糊糊 | Mush | a bit muddled and soft |
None of them is in the `name.pre.*` and `name.suf.*` lists (checked by a test). Where they show:
- Chapter 01 rows: `Mon · <nick> <kind>`: the nickname is the row's main label (`.sp-nick`), the kind a small secondary label (`.sp-kind`), then the temper line when the row is active.
- Wall column headers: weekday and nickname on the first line (`.wd`, `.wn`), the kind name small under it (`.wk`), then the Tonight badge. The column's aria label still says weekday and kind.
- Picker cards: `.pc-nick` under the kind name, a small second line, hidden at 760 px and under (compact rows).
Claim screen, cover card and the generated bot names are unchanged.

### 24.5 Versions
`workshop.js` 23, `i18n.js` 20, `landing.js` 18, `landing.css` 6, `wall.js` 2, `build.js` 20, `build.css` 9, `embed.js` 19, `verify.js` 13, `robot.js` 42, with their HTML loaders and `tools/wall/render.html`. The desktop pet files (`companion.js`, `companion-desk.js`, `companion.html`) are deliberately not touched in this run, so they still import `i18n.js?v=19`, `workshop.js?v=22` and `build.css?v=8`: the server sends the current files for those URLs, and a cached older set still works as a whole. Bump them the next time the desk files are edited.

### 24.6 Risks
| Risk | Mitigation |
|---|---|
| Headline wraps to a different count with the real font | Measured by Claude Code at 375, 800, 1280 and 1440 px; the clamp and the copy column are the two knobs |
| New copy still reads machine-made | The owner reads it; the lint test only catches the mechanical patterns |
| A nickname turns out to be a known name | The seven names are listed in the report for the owner to veto; they are single keys, so a change is one line in each language |
| Taller wall headers | `min-height` of the header is raised so all seven columns keep their tiles on one line |

## 25. Halloween week, finishes, eyes, lab night (2026-12-02)
Requirement: R25. Owner feedback, round 2. Authored without a shell or a browser.

### 25.1 Eye colours (`workshop.js`, `makeVariants`)
Today only `EYE_MODE` 0 meshes have an eye mask (`eyeMask = region * (1 - uMode) * ...`); for mode 1 the mask is zero and the colour only shows as a silhouette rim. In mode 0 the painted eye keeps its texture and the colour is added as emission, which bloom turns white. New fragment logic, same text for every mesh:
```
region   = the old front/eye-height box                       (mode 0)
band     = smoothstep around uEyeBand = faceY ± 0.14, front    (mode 1; faceY from ANCHOR_K, in head-bbox units, so mouths stay out)
bright   = max(smoothstep(0.9, 0.96, lum), uYel * yellowness)  (as before)
dark     = 1 - smoothstep(0.10, 0.26, lum)
eyeMask  = mix(region * bright, band * dark, uMode) * uUseEye
core     = (1 - uMode) * smoothstep(0.985, 1.0, lum) * 0.45 * eyeMask     (small bright centre; mode 1 keeps its baked highlights, which are not dark)
albedo   = mix(albedo, mix(uEye, 1, core), eyeMask)           (the eye is that colour, awake or asleep, in any light)
emission = ecol * (uBloomGain * (eyeMask * uGlow * 0.5 + rim * uMode * uUseEye * uGlow * 0.3)),  ecol = the swatch colour pushed 30 % further from grey
```
The emission factor falls from 0.7 to 0.5 and the colour is pushed away from grey, so ACES and bloom keep the hue. `EYE_LEVELS` becomes `[0.6, 1, 1.8]`. `uEyeBand` is a per-mesh vec2 (uniform), written from `ANCHOR_K.faceY[kind]` when the head mesh is cloned. Nothing else changes, so one program text.

### 25.2 Finishes (`bots.js`, `workshop.js`)
| Index | Name | Shading |
|---|---|---|
| 0 | jelly | as before |
| 1 | vinyl | as before |
| 2 | glow | albedo mix to mint-cream `#dfffee` (mix 0.85, shaded by luminance, eyes excluded), plus emission `#39ffb4` x `0.85 * (0.75 + 0.25 lum)` on the whole body (not on the eye mask), independent of the lights |
| 3 | gold | as before |
| 4 | holo | as before |
| 5 | ghost | albedo mix to `#7b4fe0` (0.8); alpha `mix(0.2 + 0.8 f, 1, eyeMask)` with `f` the fresnel; rim emission `#9a78ff` x `(0.35 + 1.4 f)` x 0.8; material `transparent`, `depthWrite` off. The Ghost Vision look kept as a finish |
New uniforms: `uGlowCol` (vec3), `uGhost` (float), `uGhostCol` (vec3), `uEyeBand` (vec2). They are 0 for finishes that do not use them. The ghost variant is transparent, which is a different program variant, but `FIN` is walked by the load warm-up and by the arrival warm-up, so it compiles there and `programs +0 since load` holds. Ghost Vision (the shared `ghostMat`) is unchanged and still overrides every finish while it is on.

Data (`bots.js`): `FIELDS` finish `[6, 3]`; `FINISHES = ['jelly', 'vinyl', 'glow', 'gold', 'holo', 'ghost']`; `PICKABLE_FINISHES = 6`; `LEGENDARY_FINISHES = [3, 4]`, `isLegendaryFinish(f)`; `FIRST_LEGENDARY` stays 3 for old imports. Build code version stays 4: finish values 0 to 4 keep their meaning.

### 25.3 Legendary only from a summon
```
isSummon(recipe, serial)  = serial is valid and every field of recipe equals traits(serial)
tierOf(recipe, serial = null):
  legendary  if isLegendaryFinish(recipe.finish) and isSummon(recipe, serial)
  else score = worn items + 1 if finish in {glow, gold, holo, ghost} + 1 if the brightest eyes;  rare if score >= 4, else common
```
Callers: `build.js` `updateSpec` and `botInfo` pass the lab's serial, `wall.js` and `wallSerials()` pass the tile's serial, the share view passes the `#s=` serial. A hand-built gold bot with a local serial is never legendary, but it can be rare. `isLegendary(recipe, serial)` is `tierOf(...) === 'legendary'`.

### 25.4 Serial odds
`traits(serial)`: the finish draw stays the third `rnd()`. Cuts: jelly `f < 0.44`, ghost `0.44 <= f < 0.50`, vinyl `< 0.78`, glow `< 0.92`, gold `< 0.96`, holo otherwise. Legendary is still `f >= 0.92`, so 8.00 % exactly. Rare and common move a little (ghost scores a point like glow). Measured shares: see "Measured" below. `wallSerials()` keeps its rules and gains a fourth one: every column swaps in a jelly tile and a vinyl, glow or ghost tile when it has none (only 'common' tiles are swapped, so the rare and legendary rules are never undone). Property R25.3.7 checks the result.
Measured by Claude Code over serials 0..9999 with the ghost finish (2026-12-02): **legendary 8.00 %, rare 46.24 %, common 45.76 %**. Before the ghost finish (§22.9) rare was 43.64 %, so it moved +2.6 points, under the 6-point limit; the rule (rare = score ≥ 4, one point each for glow, ghost, gold and holo) is unchanged. `TARGET` in `tests/props.test.mjs` holds these numbers with a tolerance of 0.02.

### 25.5 Lab night (`build.html`, `build.css`)
Layers inside `.backdrop` (fixed, `z-index: 0`, `overflow: hidden`), bottom to top:
1. `.sky`: `linear-gradient(180deg, #0a0620, #1a0f3a 45%, #2b1650 78%, #3a1d5c)`.
2. `.bd[data-k]` (the seven kind layers, crossfading as now): each carries `--st` (its `STAGE` colour) and two radial gradients, the moon halo and the floor glow.
3. `.stars`: inline SVG, about 30 dots, a few with a slow twinkle.
4. `.moon`: a cream disc with a soft glow and two faint craters, upper right of centre (`right: 20vw`).
5. `.hills`: inline SVG (`viewBox 1600 x 600`, `preserveAspectRatio xMidYMax slice`, height `dockH + 40vh`, so the ridge clears the dock): far ridge, three crooked houses with warm windows, a bare tree, near ridge, three tiny bats.
6. `.mist`: two blurred white gradient bands near the floor, a very slow drift.
7. `.lights`: inline SVG string of twelve warm bulbs across the top, a gentle twinkle.
8. `.decor-l`, `.decor-r`: mini pumpkins, a wrapped candy and a lollipop at both sides of the stage, drawn from `<symbol>`s (`#mp`, `#candy`, `#lolli`) defined once.
Tokens: `body.lab` switches to dark page tokens (`--bg #0d0818`, `--ink #F2ECE0`, `--mute` warm grey, `--line` light hairline). The light surfaces keep the old pastel tokens through a scoped rule: `.lab-dock, .claim, .pick-card, .dx-label, .kind-load` (and `--ink` dark on `.lever-btn`). Phones (760 px and under): houses, tree, bats and the side props are hidden. Reduced motion: no twinkle, no drift. No JS: the existing `setBackdrop` toggles `.bd.on` and `body[data-kind]`.

### 25.6 One Zzz (`emotion.js`, `workshop.js`)
Cause: the sleepy emotion spawns a Zzz every 1.4 s and each lives 2.4 s, so two overlap, one above the other; and the mood icon (sleepy mood) fades out slowly while the emotion's Zzz already shows. Fix: the next Zzz spawns after the last one has gone (2.5 s), and an emotion Zzz particle is hidden while the mood icon is still visible (alpha above 0.05).

### 25.7 Versions
`bots.js` 7, `emotion.js` 3, `i18n.js` 21, `workshop.js` 24, `claim.js` 6, `wardrobe.js` unchanged (4), `build.js` 21, `build.css` 10, `landing.js` 19, `wall.js` 3, `embed.js` 20, `verify.js` 14, `robot.js` 43 and their importers and HTML loaders, `tools/wall/render.html`. In the desktop pet files only the `?v=` strings changed: `companion.js` (13; its imports of `i18n.js` 21, `workshop.js` 24, `bots.js` 7 and `companion-desk.js` 5), `companion-desk.js` (its `i18n.js` 21) and `companion.html` (`build.css` 10, `companion.js` 13).

### 25.8 Risks
| Risk | Mitigation |
|---|---|
| Eye masks catch the wrong texels in mode 1 | the band is a tunable (`faceY ± 0.14`); Claude Code checks all four mode 1 kinds |
| Transparent ghost shell sorts badly between head and body | acceptable for a translucent look; the head and body parts overlap only at the neck |
| Glow body blooms into a white blob | emission is capped at 0.85 and tinted; the eye mask is excluded |
| Dark page tokens leak into light cards | the light scope sets all four tokens on the cards; Claude Code checks dock, claim card, picker and dissect labels |
| Rare share moves more than 6 points | stop and report instead of changing the rule (R25.3.6) |

### 25.9 Follow-up 2026-12-02 (after Claude Code's screen check)
Checked on a screen (1280x800, lab, pumpkin): eye colours read clearly, ghost and gold finishes look right, the sky, moon, string lights and picker cards are good. Three things to fix:
- **Glow (R25.8).** Whole-body emission 0.85 with a 0.85 mint mix blew out under bloom into one blob. New values in `FIN[2]`: `glow: 0.3`, `mix: 0.55`; the shader factor is `uBodyGlow * (0.25 + 0.75 * lum)` (the texel luminance before any tint), so dark paint, the eyes' outlines and the mouth glow less than light paint, and the eye emission (0.5 x level) stays above the body's (at most 0.3).
- **Night stage (R25.9, `THEMES.lab` in `workshop.js`).** Floor `0x1d1233`, roughness 0.3, metalness 0.12 (the room environment gives the sheen); gold ring and trims kept; coil posts `0x2a1c44` with a little metal, orb dark with a purple glow; lever base `0x2a1c44`. The contact shadow gradient is black. A new `pool` plane (lab only, additive, `toneMapped: false`, a radial texture with a faint ring near its edge) sits at `y = 0.003` and takes the colour of `STAGE[kind]` in `switchRig`. It is part of `props`, so embeds, `setStage(false)` and `renderRig` (snapshots) hide it, like the bench. It exists from load, so the warm-up compiles it.
- **Silhouettes (R25.10, `build.html`, `build.css`).** The `.hills` SVG moves up and is shorter: bottom `dockH + 9vh`, height `dockH + 34vh`; a new `.ground` band (`#150b2b`, the colour of the nearest hill) fills the bottom `dockH + 9vh` of the page. At 1280x800 the houses then sit at about y 315 to 395 and at 1440x900 at about y 370 to 435, above the floor disc's far edge.

### 25.10 Versions (follow-up)
`workshop.js` 25, `bots.js` 8 (comment only, still bumped because the file changed), `claim.js` 7, `wall.js` 4, `build.css` 11, `build.js` 22, `landing.js` 20, `embed.js` 21, and `companion.js` 14 with `companion.html` (strings only), plus `tools/wall/render.html`.

### 25.11 Ghost Vision in the desktop pet (R25.11 to R25.14)
Owner, 2026-12-02: "Ghost Vision is great on the landing page; put it in our desktop bot." Until now the pet only flashed it for 1.2 s as the ghost trick.
- **Menu.** `companion-desk.js`: `<button role="menuitemcheckbox" id="dkGhost">` with the tick span and `data-i18n="dx.xray"` (the existing "Ghost Vision" / 「幽靈視覺」 key, so `i18n.js` is untouched), right after the Pomodoro item and before the `data-native` block, so it shows in `?desk=1&mock=1` and in a plain browser too. It is a `press()` item like the others and closes the menu.
- **Effect.** `setGhost(on, save)` sets `ghostOn`, calls `ws.setXray(on ? 1 : 0)` and repaints the checkbox. `workshop.js` already eases `xr` toward `xrGoal` (rate 5, instant under reduced motion), which is the same path the landing and the lab use, so there is no hard pop and nothing new in the render loop. The eye glow and night boost (`setGlowBoost`) are separate and unchanged.
- **Tricks.** `chooseTrick()` takes `pickTrick`'s answer (never the previous trick) and, when Ghost Vision is on and the answer is `ghost`, draws from the other tricks that are not the previous one. `trickReset()` restores `ws.setXray(ghostOn ? 1 : 0)`; the ghost trick's own timer does the same, so switching it on during a running trick sticks. (`pickTrick` itself stays as it is: `companion-core.js` is imported by the lab, whose files this change does not touch.)
- **Storage.** The Mac app: one more field on the existing `pet` message, `{type:'pet', fullness, mood, at, ghost}`, written by `savePet()`; `WebBridge` passes it on (`bridgePet(..., ghost:)`), `Settings.ghostVision` keeps it in user defaults (`ghostVision`), and `pushState` sends it back as `set({pet: {..., ghost}})` after `ready`. A toggle always calls `savePet()`, so a saved ghost value implies a saved pet. Browser: `localStorage['bol-ghost']` (`'1'` or removed), try/catch. Restoring from `set({pet})` does not post again.
- **Status bar.** Small: a checkmark item "Ghost Vision" (`L10n` `ghost`) after the pomodoro item. A click makes native send `bolDesk.set({ghost: !Settings.ghostVision})` (a top-level `ghost` key means "apply and save", the one inside `pet` means "restore"); the page applies it and posts the usual `pet` message, which updates the saved value the checkmark reads. No new message type in either direction.
- **Versions.** `companion-desk.js` 6, `companion.js` 15 (import string only) and the `companion.html` loader.
- **Not verified.** Everything: no shell, no compiler, no screen.

### 25.12 Trick: the sparkle and the order (R25.15 to R25.17)
Owner, 2026-12-02: "The Trick (magic wand) button is not as good as before. Before it had a magic sparkle, why did you remove it? And I want Ghost mode to be the FIRST press."
- **What the code shows (read, not seen on a screen).** The "sparkle" of the old Trick was `pulse()` (the `spark` trick): a key-light and exposure pop, a purple glow sprite at the head and the seam ring, all driven by `flashT`. None of it was removed, but it reads weak in the transparent window for four reasons. (1) The flash fades with `(1 - t)^2` over 0.4 s, so it is under half strength after about 0.12 s. (2) The glow sprite is one purple radial blob; there is no star or glint shape anywhere in the effect. (3) The key-light and exposure pop mostly changes the bot's own shading, which is subtle on a bot that is not in front of a dark backdrop, and the sprite is additive: over a light desktop an additive purple haze of at most 0.8 alpha has little contrast. (4) It was one of five random tricks, so most presses had no flash at all. The seam is a normal-blended torus (`T.additive` is false in the lab theme) at the body's pivot, mostly hidden inside the body. The sprite and the seam are both still on the bloom layer, so they bloom as before. Eye glow: `setGlowBoost` still multiplies `uGlow`, which the shader turns into `eyeCol * eyeMask * uGlow * 0.5` (it was 0.7 before the R25 eye work), so the 2.5x flare is still 2.5 times the resting glow but about 30 % dimmer in absolute terms; the new burst makes the trick read without depending on it. No bug was found in `pulse()`, the flash block, the seam or `setGlowBoost`.
- **Sparkle burst** (`workshop.js`, `ws.sparkle()`). Twelve additive `Sprite`s with a shared four-point-star canvas texture are created at load beside the flash sprite, with the same `SpriteMaterial` settings (map, transparent, additive, `toneMapped: false`), so they use the same program; `depthTest` is off and `renderOrder` is 12 so the glints sit over the bot. They are on the bloom layer. A burst picks, for each glint, an angle round the worn-fit box, a radius, a delay (up to 0.3 s), a size and a phase (typed arrays, no allocation), colours them alternately warm gold and the current eye colour (HDR 2x with bloom), and for 0.8 s each glint pops in and out over 0.5 s (opacity and scale follow `sin(k pi)`, a small twinkle, a slow spin, a drift outward and up). `sparkle()` also starts the flash with a longer fade (0.65 s instead of 0.4 s, `flashLen`; `pulse()` sets it back to 0.4). Reduced motion: `sparkle()` does nothing.
- **Order** (`companion-core.js`). `TRICK_ORDER = ghost, spark, spin, glow, startle` and `nextTrick(last, skip)`: the trick after `last` in that order (the first when `last` is empty), leaving out the names in `skip`. `companion-desk.js` keeps `lastTrick` (empty at start, so the first press is ghost) and calls `nextTrick(lastTrick, ghostOn ? ['ghost'] : [])`. `pickTrick` and `TRICKS` stay exported and tested; the desk no longer uses them.
- **Each press** (not reduced motion): `pulse()` first for the spark trick (hop, seam), then `sparkle()` for every trick, then the trick's own effect: spin `emote('celebrate')`, ghost `setXray(1)` and back to the user's state after 1.6 s, startle `emote('startled')`, glow `setGlowBoost(2.5)` for 1.5 s. Mood +8, the cooldown and the line are unchanged. Reduced motion: only the small glow and the line.
- **Versions.** `workshop.js` 26 (importers `companion.js`, `build.js`, `landing.js`, `embed.js` and `tools/wall/render.html`, whose loaders `build.html` 23, `index.html` landing 21 and `embed.html` 22 are bumped for their import strings only), `companion-core.js` 5 (importers `companion.js`, `companion-desk.js`, `build.js`), `companion-desk.js` 7, `companion.js` 16.
- **Not verified.** No shell, compiler or screen: the glint size, spread and colours, the flash length and the `programs +0` check are for Claude Code to see. Star size is `0.07 to 0.14` bot heights times a pop factor up to 1.4 (`spZ`), the spread `1.25` times the half width and `0.55` times the half height; tune those if the burst is too small or too wide.

### 25.13 Sparkle follow-up: flash size, white-out, star shape (R25.18 to R25.20)
Claude Code looked at the burst on a screen (`companion.html?desk=1&mock=1`, 400x520). Three problems, with the causes as far as the code shows:
- **A huge disc behind the bot.** The flash sprite is 1.6 world units across at opacity 0.8 and HDR colour 2, drawn at the head top and also on the bloom layer; in a tight window that is most of the window, and the additive alpha makes it a visible purple disc on the desktop. Fix: the flash look is now a set of variables (`flashScale`, `flashAlpha`, `flashKey`, `flashExp`, `flashHdr`, `flashHead`, set by `setFlash`). `pulse()` sets the old numbers (1.6, 0.8, key +120 %, exposure +35 %, HDR 2, at the head top), so the lab is unchanged. `sparkle()` sets a head glow: scale `1.5 x` the head slot's larger side, alpha 0.5, HDR 1.2, centred on the head (`headTop.y - 0.45 x head height`). The spark trick calls `pulse()` for the hop and the seam and then `sparkle()`, which replaces the flash numbers before the next frame.
- **White-out.** `pulse()`'s key-light (+120 %) and exposure (+35 %) pop plus bloom bleached the bot. The sparkle's flash is key +30 % and exposure +8 %, over 0.5 s, so the face and colours stay visible at the peak.
- **Blobs, not stars.** The old 64 px texture was a wide radial gradient with a fat star on top, and at 10 to 20 px on screen it read as a soft square. The new texture is 128 px: a transparent background, a small soft core (radius 0.3 of the half width), four thin needle arms (concave sides) and four short diagonal ones at 40 % and 80 % alpha. Size is `0.04 to 0.08` bot heights at the peak (`0.25 + 0.75 x pop`, so it pops in and out), opacity `1.4 x pop` capped at 1, a small twinkle and a slow turn; HDR colour 1.5 instead of 2. The sprite material kind and the render settings are unchanged, so it is the same program.
- **Versions.** `workshop.js` 27 (importers `companion.js` 17, `build.js` 24, `landing.js` 22, `embed.js` 23, `tools/wall/render.html`).
- **Not verified.** Still no screen on this side. If the stars are too small to read at 400x520, raise `spZ` in `sparkle()` (0.04 + 0.04 x random) first.

## 26. Landing legibility (2026-12-02)
Requirement: R26. Two findings from Claude Code's browser pass of task 1k-7 (1280x800, 1440x900, 375x812). Authored without a shell or a browser; Claude Code runs the checks.

### 26.1 The header link (`landing.css`, `index.html`, `i18n.js`)
Since R24 the header link showed `land.cta` ("Go to the lab" / 「進實驗室」). At 375 px the flex row squeezed the link to about 69 px, so the English label broke into four lines and the Chinese one into two.
- The link text in the header is a new key, `land.ctaTop`: zh 實驗室, en "The lab". It is used at every width (one link, no second copy to hide and show). The hero button keeps `land.cta`.
- `.top-link { white-space: nowrap; flex-shrink: 0 }`.
- Width budget at 375 px (estimates): wordmark about 154 px with the tightened spacing, language switch about 58 px, link about 87 px (en) or 55 px (zh), two gaps of 10 px, header padding 14 px each side: about 318 px of 347 px available (332 px of 332 px at 360 px is the tight case). At 400 px and under, `landing.css` sets: header padding `14px`, header gap `10px`, `.top-right` gap `10px`, wordmark `font-size: 12px`, `letter-spacing: .1em` and inner gap `6px`, link `letter-spacing: .1em` and gap `6px`. The link is never hidden.

### 26.2 Copy over the floor (`landing.css`)
The 3D stage floor is a pale disc on desktop. Chapter copy and the hero lede sit partly on it in light text (`--ink`, and `--dim` at 34 % for inactive rows), which is close to unreadable. It was so at R20; R26 fixes it for screens wider than 760 px.
- Scrim. `.chap .copy::before` (this covers the hero's `#c0 .copy`): `content: ""; position: absolute; inset: -48px; z-index: -1; pointer-events: none; background: rgba(8, 5, 16, .7); filter: blur(24px)`. The copy is `position: relative; z-index: 1`, so the pseudo-element stays behind its text. A blurred flat fill is used instead of a radial gradient because a radial gradient leaves the corners of a wide, tall text block uncovered; with a 48 px inset and a 24 px blur the full strength reaches the text edge and fades to nothing about 48 px outside it, with no edge and no box. It is a soft local shadow of the text block, not a card and not a wash over the page.
- Text shadow `0 1px 12px rgba(5, 3, 10, .85)` on `.ch-body`, `.sub` (the hero lede) and `.rows li`.
- Inactive rows. `--dim` is 34 % ink, about 2.3:1 on the scrim, under the 3:1 target. The inactive row colour and `.sp-kind` become `rgba(242, 236, 224, .55)`: about 4:1 on the scrim (estimate, over the disc's pale colour). The active row keeps `--ink`.
- Body text: `--ink` on the scrim is about 8:1 (estimate), above the 4.5:1 target.
- Not changed: phones (760 px and under, the copy already stacks under the stage with its own gradient), the outro, the wall. Nothing is animated, so reduced motion needs nothing.

### 26.3 Test
Property 21 in `tests/props.test.mjs`: `land.ctaTop` exists in zh and en, en at most 8 characters, zh at most 4.

### 26.4 Versions
`landing.css` 7 (`index.html`). `i18n.js` 22 in the nine files that import it: `build.js`, `companion-desk.js`, `companion.js`, `embed.js`, `landing.js`, `robot.js`, `verify.js`, `wall.js` and `workshop.js`. `index.html` has no `i18n.js` import.

**Cascade (2026-12-02, after Claude Code's re-check).** The first version of this section said the importers keep their old `?v=` strings. That was wrong. On the first load after R26 the header read "LAND.CTATOP": the browser still had `landing.js?v=24` cached, and that copy imports `i18n.js?v=21`, which has no `land.ctaTop`. A partly cached page could also load two copies of the i18n module (v21 and v22), so a language switch would not reach every module. Every importer of a changed module now gets the new string:
| Importer or loader | Strings bumped |
|---|---|
| `index.html` | `landing.js` 24 to 25, `wall.js` 4 to 5 |
| `landing.js`, `build.js`, `embed.js`, `companion.js`, `tools/wall/render.html` | `workshop.js` 29 to 30 |
| `companion.js` | `companion-desk.js` 7 to 8 |
| `build.html` | `build.js` 26 to 27 |
| `companion.html` | `companion.js` 19 to 20 |
| `embed.html` | `embed.js` 25 to 26 |
| `play.html`, `bt4.html` | `robot.js` 43 to 44 |
| `verify.html` | `verify.js` 14 to 15 |
The site is not deployed yet, so the cascade costs nothing; it only has to be complete before the owner opens the page.

Not bumped: `.claude/handoff/tune/index.html` (a dev handoff page, not under `public/`, still imports `workshop.js?v=22`). It is not part of the deployed site and is not used by the landing or the lab.

### 26.5 Risks
| Risk | Mitigation |
|---|---|
| The scrim shows as a dark smudge over the floor | the strength (0.7) and the blur (24 px) are the two knobs; Claude Code looks at 1280x800 and 1440x900 |
| The header still overflows at 360 px | tighten the wordmark letter-spacing further at 360 px; do not hide the link |
| Lightening the inactive rows weakens the active-row contrast | the active row stays `--ink` at full opacity, and its accent number and the underline still mark it |

## 27. Eye intensity on every finish, copy button at the embed field (2026-12-02)
Requirement: R27. Two items from the owner's test. Authored without a shell or a browser; Claude Code runs the checks (task 1n-8).

### 27.1 Why "Soft / Normal / Bright" looked dead (`workshop.js`, `bots.js`)
Read from the code, not seen on a screen. The level reaches the eye in one place only: `setRecipe` sets `eyeMul = EYE_LEVELS[level]` (0.6, 1, 1.8), the loop turns it into `shared.uGlow` (`awake ? 1 : sleepGlow` x `eyeMul` x emotion x boost, eased), and the shader adds `eyeCol * eyeMask * uGlow * 0.5` as emission. Since R25.2 the shader also replaces the eye's albedo with the chosen colour, and that albedo does not depend on the level. In the lab's key, hemisphere and environment light a saturated colour such as toxic green already lands at about 1.2 in its strongest channel before any emission, and ACES filmic flattens everything above about 1: adding 0.3, 0.5 or 0.9 of emission moves the screen value from about 0.86 to 0.91 (estimate). The level therefore shows only through the bloom halo, which is why jelly (clearcoat, a visible halo) differed, vinyl a little, and glow (a green body glow around green eyes) and ghost (translucent shell, alpha 1 at the eye but the same flat saturated value) not at all. The eye geometry is the same in every finish: the ghost finish has no separate eye path (its eyes are the same mask, kept opaque), so there is nothing else to drive. The head and chest orbs `R.orbs` only exist for Ghost Vision and are not part of the finishes.

Fix, uniform writes only, one program text:
- `bots.js` exports `eyeLevelGain(level)` = `{ albedo: 1 + (l - 1) * 0.8, emission: l ^ 0.7 }` with `l = EYE_LEVELS[level]` (an unknown level counts as normal). Soft: albedo 0.68, emission 0.70; Normal: 1 and 1; Bright: albedo 1.64, emission 1.51.
- `workshop.js`: two shared uniforms `uEyeA` and `uEyeE` (value 1 at load), written in `setRecipe` next to `eyeMul`. The shader multiplies the eye albedo by `uEyeA` (`mix(uEye, 1, core) * uEyeA`) and the whole eye emission (and the dark-texel rim) by `uEyeE`. `uGlow` keeps carrying `eyeMul`, so the emission changes by `eyeMul * uEyeE`: Soft 0.42 and Bright 2.7 times Normal, and the albedo by 0.68 and 1.64 times.
- At level 1 both factors are exactly 1, so Normal is unchanged in every finish, awake or asleep. Sleep, blink, emotion tint and `setEyeGlow` (the landing hero) still go through `uGlow` and are untouched.
- Ghost Vision (`ghostMat`) does not use the bot shader and is untouched. The wall tiles and avatars are rendered with the same shader, so a tile whose recipe has Soft or Bright eyes will look different from now on and needs a re-render (Claude Code, 1n-8).
- The glow finish keeps its body emission (`glow` 0.3): at Soft the eye falls under it and at Bright it rises over it, because the eye's emission now spans 0.42x to 2.7x of the normal value.
Paths: the landing, the lab, the embed and the desktop pet all create their bot through `createWorkshop`, so they share the change.
If it is not enough on a finish, the knobs are the two constants in `eyeLevelGain` (0.8 and 0.7). If Bright whitens too much, lower the albedo constant first.

### 27.2 The embed field with a copy button (`build.html`, `build.js`, `build.css`, `i18n.js`)
```
<div class="claim-embed">
  <label class="claim-field" for="embedField"><span>Embed snippet (one line)</span></label>
  <div class="cf-row"> <input id="embedField" readonly> <button class="cbtn cf-copy" id="embedCopy" aria-label="Copy embed snippet">Copy</button> </div>
  <p class="claim-note claim-hint">Paste this into a web page's HTML (a blog or your own site) to show a live mini window of your bot.</p>
</div>
```
- `.cf-row` is a flex row: the input `flex: 1 1 auto; min-width: 0`, the button `flex: 0 0 auto; white-space: nowrap`. Both are 44 px high (the input rule `min-height: 44px` is shared, `.cbtn` is 44 px). At 375 px (the claim sheet is the full width) the input shrinks and the button keeps its width: no overflow.
- `build.js`: the new button calls `act('embed')`, the same function as the "Copy embed" button in the action row, which stays. After a successful copy `flashEmbedCopy` sets the button text to `claim.copied` for 1.5 s and then back to `claim.copy`; the existing `say(...)` note and the live-region announcement run as before. A failure shows `claim.copyfail` in the note, as before.
- Copy: `claim.copy` (複製 / Copy), `claim.embedCopyAria` (複製嵌入碼 / Copy embed snippet), `claim.embedHint`. `claim.embedHint` says what the snippet is for, because pasted into a terminal it is a parse error (the owner's `zsh: parse error near <`).

### 27.3 Tests
Two tests at the end of `tests/props.test.mjs`: `eyeLevelGain` (1 and 1 at level 1, strictly rising albedo and emission, an unknown level counts as normal) and the claim copy keys in zh and en.

### 27.4 Versions (the cascade of §26.4)
Changed modules and the strings that follow:
| Bumped | Where |
|---|---|
| `i18n.js` 22 to 23 | `build.js`, `companion-desk.js`, `companion.js`, `embed.js`, `landing.js`, `robot.js`, `verify.js`, `wall.js`, `workshop.js` |
| `bots.js` 8 to 9 | `build.js`, `claim.js`, `companion.js`, `embed.js`, `landing.js`, `wall.js`, `workshop.js`, `tools/wall/render.html` |
| `workshop.js` 30 to 31 | `build.js`, `companion.js`, `embed.js`, `landing.js`, `tools/wall/render.html` |
| `claim.js` 7 to 8 | `build.js` |
| `companion-desk.js` 8 to 9 | `companion.js` |
| `build.css` 11 to 12 | `build.html`, `companion.html`, `embed.html`, `verify.html` |
| `build.js` 27 to 28 | `build.html` |
| `companion.js` 20 to 21 | `companion.html` |
| `embed.js` 26 to 27 | `embed.html` |
| `landing.js` 25 to 26, `wall.js` 5 to 6 | `index.html` |
| `robot.js` 44 to 45 | `play.html`, `bt4.html` |
| `verify.js` 15 to 16 | `verify.html` |
Not bumped: `.claude/handoff/tune/index.html` (a dev page that imports `bots.js?v=6` and `workshop.js?v=22`; not part of the site).

### 27.5 Risks
| Risk | Mitigation |
|---|---|
| Soft and Bright still do not read on a finish | raise the two constants in `eyeLevelGain` (0.8, 0.7); the gain is one function with a property test, so the tests keep the order |
| Bright whitens the eye | lower the albedo constant first; the emission keeps the bloom halo |
| Re-rendered wall tiles differ | only tiles with Soft or Bright eyes change; Claude Code re-renders in 1n-8 |
| The hint is too long for a 375 px sheet | it wraps (a `<p>`, not a fixed row) |

## 28. Desktop pet glow box, embed page, one claim action (2026-12-02)
Requirement: R28. Authored without a shell or a browser; Claude Code runs the checks (task 1o-10). Both causes below are read from the code, not seen.

### 28.1 The pale box around the pet (`workshop.js`, `companion-core.js`, `companion.js`)
The final composer chain is `RenderPass` (HDR render target) then `mixPass` (adds the bloom, alpha = `max(base alpha, brightest bloom channel)`) then `OutputPass` (tone mapping and sRGB). `OutputPass` converts only RGB: it lifts small linear values (about 0.01 becomes about 0.1 in sRGB) and leaves alpha linear. So in the bloom's wide tail, away from the bot, RGB is far above alpha. The desktop shows the WebGL canvas as a premultiplied image, so a pixel with RGB above alpha adds light to whatever is behind it: a faint veil over the whole area the bloom's mip tails reach, cut off at the canvas edges as a straight line. That is the rectangle on #3a2466, a lighter canvas than its background everywhere, with a straight top edge. The canvas and `#stage` have no CSS background or filter, so nothing else can make it.

Fix, desk mode only (`createWorkshop(..., { desk: { feather: 16, cut: 0.02 } })`, passed by `companion.js` when `?desk=1`): one more `ShaderPass` after `OutputPass`:
```
m    = max(a, r, g, b)                                    (premultiplied: alpha at least the brightest channel)
edge = smoothstep(0, feather, distance to the nearest canvas edge in CSS px)
keep = edge * smoothstep(cut, 2.5 * cut, m)               (exactly 0 at or under the cut-off, and at the canvas edge)
out  = (rgb * keep, m * keep)
```
- RGB is never above alpha, everything under alpha 0.02 is exactly 0, and the halo ends at least 16 px inside the canvas. An opaque bot pixel inside the canvas is unchanged (`keep = 1`, `m = 1`).
- It works on the final image, so the Trick sparkle flash (an additive sprite), the night glow, Ghost Vision and the ghost finish all pass through it.
- The pass exists from load, so the load warm-up compiles it: `programs +0 since load`. Without `opts.desk` the pass is not added, so the landing, lab, embed and the normal companion are untouched.
- `uSize` (CSS px) is written in `layout()` and in the first-size fallback; with `uSize.x < 2` the edge feather is off, so a pet that has not been laid out yet is not blanked.
- `companion-core.js` has `deskMask(pixel, edgePx, feather, cut)`, `DESK_FEATHER_PX` (16) and `DESK_CUT` (0.02): the same maths in JS, which `companion.js` reads for the numbers and the tests check.
- Not done: a smaller bloom in desk mode. The mask makes it unnecessary; if the halo still looks too wide on the desktop, lower `BLOOM.radius` for `opts.desk`.

### 28.2 The embed page shows no bot (`embed.js`, `workshop.js`)
`createWorkshop` ends its load with `warm()`: it makes every object visible and draws one frame per finish, the last with the Ghost Vision shell (purple, fresnel). Until the animation loop draws a frame, the canvas holds that frame, seen from the default camera: an arc of purple shells at the top and no bot, which is what Claude Code saw at 320x400 and at 1280x800. `companion.js` avoids it because it draws its own first frame (`renderNow`, then a few timed redraws and a `visibilitychange` redraw); `embed.js` only did `setRecipe` and `wakeNow` and waited for the loop. The loop does not run in a hidden document (it returns at once) and starts one frame late otherwise, and the camera still holds the bare bot's fit (`fitC` eases to the worn fit inside the loop), so even a first loop frame can cut off what the bot wears. There is nothing in the loop that is specific to the embed page, and the lab's layout (dock and inset measurements) defaults to 0 there, so the lab's camera guess in the report is not the cause.
Fix: `renderNow(snap)` takes an optional `snap`: copy the worn fit to the eased fit, then lay out, place the camera and draw. `embed.js` calls `renderNow(true)` and `poke()` at once, on the next animation frame, after 250 ms and 1 s, and on `visibilitychange` and `resize`. The camera formula keeps its margin (the worn box at about 82 % of the height, 1.1 x the half width), centred, so the whole bot sits in the frame at 320x400 and at any other size. The page background stays transparent (the snippet is meant to sit on someone else's page).

### 28.3 The claim screen: one action (`build.html`, `build.css`, `build.js`, `i18n.js`, `companion-core.js`)
```
.claim-primary   #macBtn (macOS) | #homeBig (not macOS)  full width, 52 px, accent fill
                 #macHint  "Needs the free Bot-o-Lantern Mac app." [Get the Mac app]   (the link only when MAC_APP_URL is set)
                 #macMiss  "Nothing happened? Install the Mac app first." [Get the Mac app]   (shown 1.5 s after a click that left nothing)
<details class="claim-more" closed>  summary "More ways to take it"
   .claim-actions   Avatar 512, Avatar 1024, Cover card, Copy link, Copy embed, #homeSmall (Take it home, macOS only)
   .claim-embed     the snippet field, its Copy button and the hint (R27)
.claim-note  .claim-foot (Edit / Make your own)
```
- `renderMacLink()` decides: with a valid `botolantern://` link (macOS and an accepted code) the Mac button and its hint show, `#homeBig` hides and `#homeSmall` shows; otherwise `#homeBig` shows. `[data-home]` buttons (`#homeBig`, `#homeSmall`, the dock's) are all disabled while a picture-in-picture window is open, as before.
- The click handler moves from `.claim-actions` to `#claim` (one delegated listener for every `[data-act]` button, so the big button and the details work the same).
- Miss detection: on a click of `#macBtn` a 1.5 s timer starts; `blur` and `pagehide` on the window and `visibilitychange` (hidden) cancel the message. If none happened the page shows `#macMiss` and announces it. The link itself is not cancelled. A browser that shows its own "open this app?" dialog blurs the window, so nothing is shown then. Estimate: the pet's panel is non-activating, so whether a successful launch blurs the browser depends on the browser; if it does not, a working launch also shows the "nothing happened" line (1o-10 checks this with the real app).
- Focus: when the claim opens, `#macBtn` or `#homeBig` gets focus (the name heading is the fallback), and the live-region announcement is unchanged.
- Phones (900 px and under): the sticky bottom bar is now `.claim-primary` (it was `.claim-actions`), so the big button stays reachable while the sheet scrolls.
- `MAC_APP_URL = null` lives next to `deskLink` in `companion-core.js`; setting it shows both "Get the Mac app" links, no other change.
- The summary is a native `<summary>`: focusable, Enter and Space open it.

### 28.4 Tests (`tests/props.test.mjs`, at the end)
`deskMask` (RGB under alpha; exactly transparent under the cut-off and at the edge; never adds light; an opaque pixel inside is unchanged; never fainter nearer the middle) and the claim copy keys (`desk.hint` without "README", the exact new strings, `MAC_APP_URL === null`).

### 28.5 Versions (the cascade of §26.4)
| Bumped | Where |
|---|---|
| `i18n.js` 23 to 24 | `build.js`, `companion-desk.js`, `companion.js`, `embed.js`, `landing.js`, `robot.js`, `verify.js`, `wall.js`, `workshop.js` |
| `workshop.js` 31 to 32 | `build.js`, `companion.js`, `embed.js`, `landing.js`, `tools/wall/render.html` |
| `companion-core.js` 5 to 6 | `build.js`, `companion.js`, `companion-desk.js` |
| `companion-desk.js` 9 to 10 | `companion.js` |
| `build.css` 12 to 13 | `build.html`, `companion.html`, `embed.html`, `verify.html` |
| `build.js` 28 to 29 | `build.html` |
| `companion.js` 21 to 22 | `companion.html` |
| `embed.js` 27 to 28 | `embed.html` |
| `landing.js` 26 to 27, `wall.js` 6 to 7 | `index.html` |
| `robot.js` 45 to 46 | `play.html`, `bt4.html` |
| `verify.js` 16 to 17 | `verify.html` |
Not bumped: `bots.js` and `claim.js` (unchanged this round), `.claude/handoff/tune/index.html` (a dev page outside `public/`).

### 28.6 Risks
| Risk | Mitigation |
|---|---|
| The mask clips a legitimate soft glow (night glow, sparkle) | the cut is alpha 0.02 and the edge feather 16 px; both are two numbers in `companion-core.js` |
| The edge feather dims a bot placed near the canvas edge | the worn-fit box keeps about 9 % margin on each side; Claude Code checks the Large size |
| The embed page still shows nothing in a hidden tab | the redraw runs on `visibilitychange`; a screenshot of a hidden document is a tooling artefact |
| A working Mac launch does not blur the browser, so "Nothing happened?" shows after it worked | the line is calm and below the button; Claude Code checks with the real app and, if needed, drops the line for Safari |
| `.claim-more` makes the avatars harder to find | the summary text says what is inside; the sheet stays short |

### 28.7 Round R28b, A2: the pet box on a real GPU (`workshop.js`, `companion-core.js`, `companion.js`)
Authored without a shell or a browser. Measured by Claude Code on a real GPU (device pixel ratio 2, `companion.html?b=hCAABg&desk=1&mock=1&size=l`, 340x440 over #3a2466 = 56,36,97): asleep no box; awake a green veil, green +10 at 10 CSS px inside the left edge, +18 to +20 at 20 to 40 px, about +30 near the head, flat across the width, stopping at the canvas top and sides (the R28.1 feather). A software renderer shows alpha 5 to 7 of 255 only, so it cannot confirm the fix.

Cause, confirmed against the numbers: `UnrealBloomPass` (three 0.170) mixes five blur levels with `mix(f, 1.2 - f, radius)`, f = 1, .8, .6, .4, .2. At radius 0.35 the 1/16 and 1/32 levels weigh about 0.54 and 0.48, and on a 340 px canvas they reach the whole canvas. The tail is about 0.005 linear, `OutputPass` makes it about 0.06 sRGB, and the R28.1 cut (0.02 to 0.05 on the sRGB value) keeps it. The first fix cut too late (after sRGB) and used the canvas rectangle (the feather) as the only thing that ended it.

Fix, in three layers, all desk mode only (`opts.desk`), nothing is created per frame:
1. At creation: `bloomPass.radius = 0` (level weights 1, .8, .6, .4, .2) and black tint for levels 3 and 4 (`bloomTintColors[3]`, `[4]`; written on the pass and on the composite material's uniform array, whichever is the live one). The cumulative blur reach of levels 0 to 2 is about 68 px of the bloom's size (kernels 3, 5, 7 at 1/2, 1/4, 1/8, each added on the one before), so the halo cannot reach past about 68 CSS px from a lit pixel.
2. The bloom is sized in CSS pixels in desk mode: `bloomPass.setSize` divides by the renderer's pixel ratio and does not halve (the other pages halve it on small screens). At ratio 2 this equals what the old `small` path gave (device size / 2), so the look at ratio 2 is unchanged; at ratio 1 the halo no longer doubles in CSS px.
3. A soft knee in the mix pass, in linear light, before `OutputPass`: `g *= mix(1.0, smoothstep(uKnee.x, uKnee.y, max(g.r, g.g, g.b)), uDesk)`. `uKnee` is `DESK_KNEE = [0.02, 0.12]`, `uDesk` is 1 only when `opts.desk`. Under 0.02 the bloom is exactly 0 on the whole canvas, from 0.12 it is unchanged, between them it fades in with zero slope at the lower end (no step). The R28.1 cut and feather stay as the last guard and are not changed (`deskMask` is unchanged).
`deskKnee(rgb, lo, hi)` in `companion-core.js` is the same maths in JS. The sRGB 0.02 cut is about 0.0016 linear, so the knee at 0.02 is about 12 times higher: a faint tail that the cut kept is now gone before it. Price: a sleeping bot's dim eye glow (bloom under 0.12) is a little dimmer than before in desk mode (the eyes themselves are drawn by the base pass and are not affected).
Check list for Claude Code (1o-10): night glow (`NIGHT_GLOW` 1.6 x), eye level Bright, glow finish (2), ghost finish (5), Trick flash and sparkle, sizes s, m, l, device pixel ratio 1 and 2. If the halo is too small, lower `DESK_KNEE[0]` (try 0.012); if a veil is left, raise `DESK_KNEE[1]` or lower the tint of level 2 (`bloomTintColors[2]`).

### 28.8 Round R28b, B2: embed margin (`companion-core.js`, `workshop.js`)
Cause (read from the code): `placeCamera()` sets the distance so that the worn box height is 82% of the usable height at the target plane. The camera is about 2.4 m away and the bot (and a staff held in front) is about 0.35 m deep, so the near feet and staff are drawn about 17% larger than that plane, which uses up the 9% margin. At 1280x800 the field of view is smaller (28 degrees against 34 at aspect under 0.9) and the distance is larger, which is why it looked fine there. The fit also used only the height and half width, and `wornFit` ignores item parts below the feet.
Fix: `fitFrame(min, max, { tanH, aspect, el, az, margin })` in `companion-core.js` is pure. It projects the 8 corners of the box, takes the nearest distance at which all of them are within `|ndc| <= 1 - 2 * margin`, aims at x = 0 and moves the target height until the projected box is centred vertically (8 steps; the distance is always recomputed for the last height, so the guarantee does not depend on the iteration converging). `EMBED_MARGIN` is 0.07 (the requirement is 6%; the rest is room for idle motion). `wornFit` now also returns `box`: the same union, but an item may reach below the feet by at most 10% of the bare height (a staff tip); `cy`, `hh` and `hw` are as before, so every other view is unchanged. In `placeCamera()` only `embed` uses it (`fit.box`, the goal, not the eased `fitC`, so there is nothing to wait for). `switchRig` clears `fit.box`. The lab, landing, companion and verify page keep their framing.

### 28.9 Round R28b, C2: the claim screen at 375 px (`workshop.js`, `build.js`)
Cause (read from the code): on the narrow sheet `placeCamera()` used a fixed 56 px top inset and `usable >= 40% of H`. The real top bar is about 68 px; the bot steps 0.42 m toward the camera when the claim opens (about 19% bigger); the hat can be taller than the bare box; and a reaction chip floats about 0.12 to 0.32 body heights above the head. With the sheet at up to 56dvh the free window is about 250 px, and the fit ignored all of it.
Fix: `build.js` `applyInsets()` passes `ws.setTopInset(header.top bottom + 6)` on the narrow claim (0 on the wide card and when the claim is closed). In `placeCamera()`, when the claim is open, a bottom inset and a top inset are set (`claimM`), the box (shifted by `STEP_Z` = 0.42, plus 20% of its height above the head for the chip) is fitted with `fitFrame` into a virtual frame of the free window's height (`tanH * Hr / H`, aspect `W / Hr`, margin 4%), and `camera.setViewOffset` moves that window to the middle of the picture; leaving the claim restores the old view offset. The wide claim layout, the lab, and the landing do not enter this branch (it needs both a bottom inset and a top inset). `claim()` marks the camera dirty so the new fit is taken as the claim opens, not after the first resize.
Not done: the head pop (up to 6% scale and 0.05 up for under a second) is not in the box; the 4% margin and the 20% chip room cover it.

### 28.10 Round R28b tests (`tests/props.test.mjs`, at the end)
`deskKnee` (exactly 0 at or under the knee, never above the input per channel, the input from the top, monotone, continuous); source checks that desk mode sets radius 0, black tints for levels 3 and 4, the `uDesk` uniform, the knee in the mix pass before `OutputPass` and the CSS-px bloom size; `fitFrame` (an independent camera with cross products: the box corners are in front of the camera and within `1 - 2 * margin`, 400 random runs, and the four embed sizes keep at least 6% on every side); source checks that the embed and the claim fit are the only users of the new fit, that `build.js` passes the top bar's bottom and that `cy`, `hh`, `hw` of the shared fit are unchanged. `deskMask` is unchanged, so its R28.1 test already covers: alpha at least every output channel, 0 under the cut, never above the input, 0 at the edge.

### 28.11 Round R28b versions (the cascade of §26.4)
| Bumped | Where |
|---|---|
| `companion-core.js` 6 to 7 | `build.js`, `companion.js`, `companion-desk.js`, `workshop.js` (new import) |
| `workshop.js` 32 to 33 | `build.js`, `companion.js`, `embed.js`, `landing.js`, `tools/wall/render.html` |
| `companion-desk.js` 10 to 11 | `companion.js` (its import line changed) |
| `build.js` 29 to 30 | `build.html` |
| `companion.js` 22 to 23 | `companion.html` |
| `embed.js` 28 to 29 | `embed.html` |
| `landing.js` 27 to 28 | `index.html` |
Not bumped: `i18n.js`, `bots.js`, `claim.js`, `build.css`, `style.css`, `wall.js` (unchanged). Note: `workshop.js` now imports `companion-core.js` (pure, no imports of its own), so there is no cycle.

### 28.12 Round R28b risks
| Risk | Mitigation |
|---|---|
| The knee takes too much of the halo, or a veil is left on a real GPU | two numbers in `DESK_KNEE` and the tint of level 2; Claude Code measures (1o-10) |
| `bloomPass.compositeMaterial.uniforms.bloomTintColors.value` is not the array the pass writes (version difference) | both the pass property and the uniform array are written; 1o-10 checks the far canvas |
| The embed fit moves the bot higher or lower than before at 1280x800 | it is centred in the picture by projection; Claude Code looks at the four sizes |
| The claim fit makes the bot small on a short phone | the free window is at least 25% of the height; the chip room (20%) can be lowered in one number |

### 28.13 Round R28c, B3: the embed with nothing worn (`workshop.js`)
Found in Claude Code's real-GPU check of R28b: `embed.html` with no code (bare pumpkin) at 320x400, 300x300 and 400x320 still has its feet on the bottom edge, and at 1280x800 only about 5% is left under the feet; `?c=gdUzAw` (staff) fits. That is the framing of the old `fitC` branch, so the embed branch of `placeCamera()` was not taken, which means `fit.box` was empty.

What the code says (authoring session, nothing run). Claude Code's reading was that `setRecipe` calls `wornFit()` only when the kind or a worn slot changes, so a recipe equal to the starting state leaves `fit.box` null. Reading `createWorkshop` the first half holds and the second does not: `switchRig` does clear the box (it set `fit.box = null`), but the load ends with `setRecipe({ ...DEFAULT, kind: rigs[0].idx })` on a fresh `cur = null`, so `kindCh` is true on that first call, `wornFit()` runs and sets the box to the bare box. `embed.js`'s own `setRecipe` with the same recipe is then a no-op, which is fine because the box is already there. So by reading alone the default embed should have had a box, and I could not find the path that leaves it empty. The cause is therefore not confirmed. Candidates left: `rig.bareBox` is null for that kind (`wornFit` then returns a fit without `box`; the old fit is used), or a stale page (see the version cascade below).

Fix (does what the report asked, and does not depend on the cause being exactly the one guessed):
1. `switchRig` sets `fit.box = R.bareBox ? R.bareBox.clone() : null` instead of null. From the moment a kind is shown it has a frame box; `wornFit()` replaces it whenever a worn slot changes, as before. `setRecipe` calls `switchRig` and then `wornFit()` for a kind change in the same call, so the claim fit (`claimM`, which tests `fit.box`) sees no difference.
2. `placeCamera()`: `const embBox = embed ? fit.box || (R && R.bareBox) : null`, and the embed branch uses `embBox`. Only the embed page can take this branch (`claimM` has `!embed`), so the lab, landing, companion and verify page keep their framing.
3. `debugInfo()` gets `fitBox` (`[min, max]` of `fit.box`, or null), so Claude Code can read in the page whether a box exists and what it is (`ws.debugInfo().fitBox`).
If the bare embed still touches the bottom after this, `fitBox` tells which of the two it is: null means the kind's `bareBox` is empty (the measurement in `buildRig` failed its sanity check), a box with a `min.y` that is not the feet means the box itself is wrong for that kind.

Test (`tests/props.test.mjs`, at the end, and the R28.9 wiring test): `switchRig` sets the bare box and no longer clears it, the embed branch falls back to `R.bareBox`, the claim fit stays off the embed page, the load applies `DEFAULT`, and `debugInfo` has `fitBox`. It is source-level, like the other wiring tests, because `workshop.js` needs a WebGL context.

### 28.14 Round R28c versions (the cascade of §26.4)
| Bumped | Where |
|---|---|
| `workshop.js` 33 to 34 | `build.js`, `companion.js`, `embed.js`, `landing.js`, `tools/wall/render.html` |
| `build.js` 30 to 31 | `build.html` |
| `companion.js` 23 to 24 | `companion.html` |
| `embed.js` 29 to 30 | `embed.html` |
| `landing.js` 28 to 29 | `index.html` |
Not bumped: `companion-core.js`, `companion-desk.js`, `i18n.js`, `bots.js`, `claim.js`, `wall.js`, `robot.js`, `verify.js` and the CSS files (unchanged), `.claude/handoff/tune/*.html` (dev pages outside `public/`).

## 29. Where visitors and judges get the Mac app (2026-12-02)
Requirement: R29. Authored without a shell or a browser; Claude Code runs the checks (task 1p-8). Nothing here changes how the app or the lab behave except one constant and one build option.

### 29.1 The link (`companion-core.js`, `build.html`, `build.js`)
`MAC_APP_URL` is now `https://github.com/yomislight/bot-o-lantern/releases/latest`. GitHub redirects that address to the newest published release (a draft or a pre-release does not count as "latest"), whose notes carry the install steps. The wiring already exists from R28.3 and needs no code change; it was checked by reading:
- `renderMacLink()` (`build.js`) sets `hidden = !MAC_APP_URL` and `href = MAC_APP_URL` on `#macGet` and `#macMissGet`. Nothing else in `public/` reads the constant.
- Both anchors in `build.html` have `target="_blank"` and `rel="noopener"`.
- `#macGet` sits in `#macHint` and `#macMissGet` in `#macMiss`; both paragraphs belong to the Mac branch, so a visitor who is not on macOS sees neither (the app is Mac only).
- Clicking either link is not a `[data-act]` button and is not `#macBtn`, so it does not start the 1.5 s miss timer.
The link shows on the claim screen only on macOS (`isMacPlatform`), as before. While the repository does not exist the link leads to a GitHub "not found" page.

### 29.2 The release zip (`desktop/mac/build.sh`)
`--zip` sets `MAKEZIP=1`. After the normal build and `codesign`, and before `--run` opens the app:
```
rm -f build/Bot-o-Lantern-mac.zip
ditto -c -k --keepParent build/Bot-o-Lantern.app build/Bot-o-Lantern-mac.zip
echo "Zip: <absolute path>"
```
`ditto --keepParent` keeps the bundle's top folder, its symlinks, resource forks and the ad-hoc signature, which a plain `zip` can break. The usage comment (printed by `-h`) lists both options, and an unknown option now says `use --run, --zip`. `build/` is git-ignored, so the zip is never committed; it is attached to the release by hand.

### 29.3 The README (`desktop/mac/README.md`)
What changed, and the facts behind it (read from the code, not run):
- "Status" says the app is built (arm64 and x86_64, ad-hoc signed, not notarized) and run on macOS. No names or dates.
- "Install (download)" comes right after it: download the zip from the release page, unzip, move to Applications, first launch (macOS 15 and later: open once, close the warning, System Settings → Privacy & Security → "Open Anyway", confirm; macOS 13 and 14: right-click → Open → Open; Terminal: `xattr -dr com.apple.quarantine /Applications/Bot-o-Lantern.app`), or build it yourself. The reason is stated once: signed ad hoc, not notarized, no paid developer account.
- "Build and run" lists `./build.sh --zip` and says `--run` and `--zip` combine; the old Gatekeeper sentence is replaced by a pointer to "Install (download)".
- Trick, from `nextTrick` (`companion-core.js`) and `trick()` (`companion-desk.js`): `TRICK_ORDER` is ghost, spark, spin, glow, startle; `lastTrick` starts empty on every page load, so the first press is the ghost trick (`nextTrick('')` returns index 0), and a new bot (page reload) restarts the cycle. Every press calls `ws.sparkle()` (star glint and light flash) unless Reduce Motion is on, in which case it only boosts the glow for 1.5 s and says a line. The ghost trick sets X-ray to 1 for 1.6 s. With the user's Ghost Vision on, `nextTrick(last, ['ghost'])` leaves the ghost trick out, so the first press is spark and the cycle has four steps. Presses less than 1.5 s apart are ignored. Each trick that runs adds 8 mood (`TRICK_GAIN`). The old text ("random, never the same twice in a row") described the earlier `pickTrick` rule, which `TRICK_ORDER` replaced in R25.15; `pickTrick` remains in `companion-core.js` but `trick()` does not call it.
- The menu bar list now includes Ghost Vision (`StatusMenu.swift` has it).
Left as it was: Requirements, Use (the other bullets), Links, Development, Files, Known limits.

### 29.4 Tests (`tests/props.test.mjs`)
The R28.3 test asserts `MAC_APP_URL` matches `^https://github.com/.+/releases/latest$` instead of `null`. A new source-level test at the end checks the `target` and `rel` of both anchors, that `build.js` shows the links only when the constant is set, the `--zip` option, the `ditto` line and the zip name in `build.sh`, and that the README has the install section before the build section with the zip name, "Open Anyway", the `xattr` command, `./build.sh --zip` and the URL, and no longer says it was never built. The count goes from 89 to 90.

### 29.5 Versions (the cascade of §26.4)
| Bumped | Where |
|---|---|
| `companion-core.js` 7 to 8 | `build.js`, `companion.js`, `companion-desk.js`, `workshop.js` |
| `workshop.js` 34 to 35 | `build.js`, `companion.js`, `embed.js`, `landing.js`, `tools/wall/render.html` |
| `companion-desk.js` 11 to 12 | `companion.js` (its dynamic import) |
| `build.js` 31 to 32 | `build.html` |
| `companion.js` 24 to 25 | `companion.html` |
| `embed.js` 30 to 31 | `embed.html` |
| `landing.js` 29 to 30 | `index.html` |
`workshop.js` changed only in its import string (the new `companion-core.js` version), `companion-desk.js` likewise. Not bumped: `i18n.js`, `bots.js`, `claim.js`, `wall.js`, `robot.js`, `verify.js` and the CSS files (unchanged; `wall.js` imports only `bots.js` and `i18n.js`), `.claude/handoff/tune/*.html` (dev pages outside `public/`). `desktop/mac` has no version strings; `build.sh` copies `public/` as it is.

### 29.6 Risks
| Risk | Mitigation |
|---|---|
| The link shows "not found" until the repository and a release exist | the owner approves the push separately; Claude Code creates the release before the link is shown to judges (task 1p-8) |
| `releases/latest` has no target while the only release is a draft or a pre-release | publish the release as a normal one |
| The first-launch steps differ on a real downloaded copy (the settings wording changes between macOS versions) | the steps follow the owner's text; Claude Code follows them on a real download if a second Mac or a fresh user account is at hand, and corrects the README and the release notes |
| `ditto` output is larger or differs from a Finder zip | it is the same format Finder writes; Claude Code unzips it, runs `codesign --verify --deep` and opens it |
| The "Nothing happened?" line shows after a launch that worked (R28.6) | unchanged; it now carries the download link, which does no harm |

## 30. English first: the Mac app and the website (2026-12-02)

Spec: R30. The judges mostly read English, so English is the default everywhere and Chinese is a choice. Authored without a shell or a browser.

### 30.1 The Mac app (`desktop/mac/Sources`)
- `Settings.swift`: a new `Key.lang = "lang"`; `Settings.lang` reads it through `normalizedLang` (`"zh"` stays, everything else, including nothing saved, is `"en"`) and writes the normalised value. `L10n.lang` is `Settings.lang` and `L10n.isChinese` is `lang == "zh"`, both computed, so `L10n.t` follows the choice at call time. `Locale.preferredLanguages` is no longer read. The string tables get one key, `language` ("Language" / 「語言」). `pageURL()` is unchanged: it already sends `lang=` from `L10n.lang`.
- `StatusMenu.swift`: the protocol gets `appLanguage` and `menuSetLanguage(_:)`. A `languageItem` with a submenu of "English" and "中文" (fixed labels, `representedObject` "en" / "zh") sits after Size. `refresh()` now sets every title (tooltip, show or hide, pomodoro, Ghost Vision, Change Bot, Size and its three items, Language, Launch at Login, Quit) and the checkmarks, so one call retitles the whole menu. `init` ends with `refresh()` as before.
- `AppDelegate.swift`: `appLanguage` returns `Settings.lang`. `menuSetLanguage` returns at once when the language is unchanged, otherwise saves it, calls `reloadPage()` and then `statusMenu?.refresh()`.
- Reload effects: `reloadPage()` clears `pageReady`, the last cursor position and `pomodoro`, and loads the page again, so a running pomodoro stops and the page starts from its saved state (bot, size and the pet state come back through `pushState()` after `bridgeReady()`). The hidden state and the position are not touched. This is accepted for a rare action.
- The page needs no change: `?lang=` wins over its own saved choice (`i18n.js` line 475) and the desk page has no switch.

### 30.2 The website switch (`public/*.html`)
The five pages swap the two buttons: `EN`, `/`, `中`, with the same `data-lang` values, the same classes and the same separator. `style.css` (`.lang`, `.lang span`, `.lang button`, `[aria-pressed]`), `build.css` and `landing.css` have no rule that depends on the order (no `first-child`, `last-child` or `nth-child` on the switch), and `i18n.js` finds buttons by `dataset.lang`, so nothing else changes.

### 30.3 Metadata
- The Chinese sentence leaves the meta descriptions of `index.html` and `bt4.html`. `build.html` already had an English one (`build.js` swaps it at run time for Chinese).
- `embed.html`, `verify.html`, `bt4.html` and `play.html` start as `lang="en"`; `applyLang()` sets the real value.
- `index.html` and `build.html` get `og:title`, `og:description` (equal to the meta description), `og:type` and `twitter:card` (`summary`). No `og:image` or `twitter:image`: a preview image needs an absolute URL and none is deployed yet (task 1q-9).

### 30.4 Tests
Two source-level tests at the end of `tests/props.test.mjs` (R30.10). The count goes from 90 to 92. No existing test asserted the old order or `zh-Hant`.

### 30.5 Versions
No JavaScript module changed, so no `?v=` string changes and the cascade of §26.4 does not apply. HTML files and Swift files are not versioned. `desktop/mac` has no version strings.

### 30.6 Risks
| Risk | Mitigation |
|---|---|
| The Swift is unverified | `build.sh` type-checks it; task 1q-8 |
| A pomodoro stops when the language changes | accepted, rare; written here and in the README |
| A user who used the old Chinese menu on a Chinese system now sees English first | intended; the Language item shows 「語言」 only after choosing 中文, and "中文" is always listed under "Language" |
| A site visitor with `bt4-lang` saved as `zh` still sees Chinese | intended: a saved choice wins |
| Link previews have no image | later item, needs a deployed absolute URL |
