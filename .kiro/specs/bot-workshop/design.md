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
Pipeline: image-to-3D bot per kind → `tools/asset-pipeline/split_bot.py` (Blender) splits into `part_head`, `part_body`, `part_arm_L/R`, `part_leg_L/R`. Sockets are empties: `sock_head`, `sock_arm_L/R`, `sock_leg_L/R` on the body; `sock_hat`, `sock_eyes` on the head; `sock_hand` on each arm. Output `public/models/bots.glb` (Draco, < 4 MB total, node names `pumpkin_head`, `ghost_body`, …). Held items (candy bucket, wand, lantern, …) are small primitives in the same GLB with `userData.socket="sock_hand"`; `acc_hat` uses `sock_hat`. Each part has `userData.order`, `off` for teardown.
Cross-kind swap: each body stores `neckScale` and each head `baseScale`; `assemble` fits head to `sock_head` by those values. No manual adjustment.
Tint: `tint_main` and `tint_eye` materials. Main colour multiplies the base texture (kept near-white/grey in source). Eyes are separate emissive meshes where the split provides them, otherwise an emissive mask map.

## 3. Assembly and stitch
`assemble(recipe)`: clone body → clone head to `sock_head` → arms/legs from the body kind → held item in `sock_hand` → hat in `sock_hat`. Colours cloned per bot. Swap disposes only the replaced clone.
Stitch animation (~0.5 s): the new part starts 0.25 m off its socket, scale 0.9, flies in with ease-out, then a seam ring (torus with a dashed stitch texture) pulses once at the socket and fades. Reduced motion: snap, no ring.

## 4. Lab flow
1. **Table**: lab bench mesh and a dim warm lamp frame the bot. Dock tabs: Head, Body, Item, Colour, Eyes, Face. Lever on the right of the bench, labelled "Power on".
2. **Power on**: lever rotates (pointer drag or click or Enter). Sequence, 2.2 s: lights dim → coil glow → lightning (3 jagged line meshes, emissive, plus brief `key`/`rim` flash via stored base values) → eyes ramp on. Then eyes track the cursor (head yaw ≤ 35°, eyes follow ray to a plane at z = 2); touch uses slow idle look. Legendary: 4 s, gold/holo flash, finish shader enabled with a ring burst.
3. **Claim**: bot walks forward (0.8 m) on a pedestal, camera dollies in, card overlay slides in: serial, name, tagline, tier badge, trait list, buttons (Avatar 512, Avatar 1024, Cover card, Copy link, Copy embed, Summon again, Edit).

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
Ghost Vision, Teardown, lighting presets carried from BT-4 (`xrayMat` twin, `e = ease((u·span − order)/1.4)`). Reduced motion per R8. Pause on `visibilitychange`. Picking by click on small proxy meshes only. Live region announces "Powering on", "Bot awake: name".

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
