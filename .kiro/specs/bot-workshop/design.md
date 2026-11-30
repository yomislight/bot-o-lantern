# Design: Haunted Bot Workshop (v1)

## 1. Overview
Static site, no build step, three.js 0.170.0 (importmap). New pages `build.html` (builder + share view) reuse engine pieces from `robot.js`. Existing `index.html` / `play.html` stay as legacy BT-4 until the end; the home page becomes a landing that links to the builder.

```
index.html (landing) ─► build.html ─► #c=<code>  (share view = same page, locked UI)
                         │  ├ workshop.js   scene, parts, snap, effects
                         │  ├ recipe.js     pure: encode/decode, names (no DOM, node-testable)
                         │  └ engine.js     extracted from robot.js: lights, applyLight, fog, moon, xray
                         └► /api/name (Workers AI)   /api/bots (D1, stretch)
```

## 2. Module split
Extract from `robot.js` into `engine.js` (ES module, no `data-mode` logic): renderer setup, `LIGHTS`, `envFor`, `applyLight`, `canvasTex`, `radialTex`, fog, moon, `xrayMat`, `esc`. `robot.js` imports it so BT-4 keeps working. Keep the `esc()` signature. Do this only if the extraction is under about 1 h; otherwise copy the needed blocks into `engine.js` and leave `robot.js` untouched.

## 3. Part library (GLB)
File `public/models/parts.glb`, Draco, target < 2 MB, built in Blender via MCP, exported once.
Node naming (flat, under root `PARTS`):

| Group | Nodes |
|---|---|
| heads | `head_pumpkin`, `head_ghost`, `head_bat` |
| bodies | `body_robot`, `body_ghost`, `body_bat` |
| accessories | `acc_hat`, `acc_cape`, `acc_bucket`, `acc_scarf`, `acc_bolts` |
| eyes | `eyes_set` (two eyeballs `eye_L`, `eye_R`, plus lids `lid_L`, `lid_R`) |

Sockets are empties parented inside each part, named per the list in R1.6/1.7. Each accessory has `userData.socket` (e.g. `"sock_hat"`) and optional `userData.fit` (scale per body). Each part has `userData.order` and `off` for teardown. Eyes use material `eye` (emissive, tinted at runtime) and `eye_white`.

Materials (named, no textures): `clay_main` (rough 0.85, sheen 0.5, tinted at runtime), `clay_dark`, `clay_accent`, `eye`, `eye_white`, `felt` (hat/cape/scarf), `metal_soft` (bolts, bucket rim). Modelling rules: ≤ 6k tris per part, bevelled edges, no thin faces. One shared `clay_main` per bot, so one colour change updates all body parts.

## 4. Assembly
`assemble(recipe)` in `workshop.js`:
1. Clone body, then head into `sock_head` of the body.
2. Clone eyes into head `sock_eyes`. Apply expression by setting lid rotation and eye scale (table of 4+ presets, data only).
3. For each selected accessory, parent it to the body socket named in its `userData.socket` (hat goes to head `sock_hat`).
4. Clone `clay_main` per bot, set colour. Clone `eye`, set `color` and `emissive`.
5. Register parts for teardown (`order`, `off`) and X-ray (materials list).
Parts are cached, never rebuilt on colour change. Swapping head or body disposes only the replaced clone.

## 5. Recipe and Code (`recipe.js`)
```
recipe = { head:0..2, body:0..2, acc:bitmask 0..31, color:0..7, eye:0..7, expr:0..3 }
```
Pack into 28 bits with fixed widths (2+2+5+3+3+2 = 17 bits, plus 3-bit version, plus 4-bit check). Encode as base64url, 6 chars. `decode(str)` returns `null` on any error; callers use `DEFAULT`. `encode` and `decode` are pure. Share URL: `build.html#c=<code>&l=<lang>`. Hash is used so the server sees nothing.

## 6. Name and personality
- `localName(recipe, lang)`: seeded PRNG (mulberry32, seed = packed bits). Name = prefix + suffix lists per head type, then a personality line from `trait[head] + quirk[acc|expr]` templates. All word lists live in `i18n.js` (`name.*`) in zh and en. Deterministic, no `Math.random`.
- `/api/name` (Pages Function): validates recipe with the same decoder (copied logic or shared import), calls Workers AI (`env.AI.run`, small text model) with a fixed prompt, caps output at 60 chars name+line, strips markup, returns JSON `{name,line}`. 4 s client timeout, fallback to `localName`. Binding `AI` added in `wrangler.toml`. No user free text goes to the model, only enum values, so injection is not possible.
- Result is cached in `localStorage` by Code + lang so a refresh keeps the AI name on the same device. A shared link shows the local name unless the gallery stored one.

## 7. Card image
Offscreen 1080×1350 canvas. Steps: render the scene once at card size with `preserveDrawingBuffer` off (call `renderer.render` then `toBlob` immediately), draw background gradient, bot image, name, line, Code, site name, using Archivo and Noto Sans TC (already loaded). Download via `<a download>`. A small fallback: if canvas export fails, show the image in a new tab.

## 8. Effects (carried over)
- **Ghost Vision**: existing `xrayMat` twin on shells, applied to `clay_main` users. Toggle button.
- **Teardown**: reuse the `e = ease((u·span − order)/1.4)` logic, `off` per part. Reduced motion: jump to the end state, no tween.
- **Heartbeat core**: emissive pulse on the eyes and a small glow sprite in the chest of `body_robot`. 1.1 Hz. Off with reduced motion.
- **Lighting**: `pumpkin` default, `studio`, `dusk`, `spot` kept. Soft look: raise hemi, lower key contrast, lower tone-mapping exposure variation.
- **Fog and moon**: pumpkin only, as now. Pause everything on `visibilitychange`.
- **Picking**: no per-move raycast. Use click only, on small proxy hit meshes.

## 9. Pages and UI
`build.html`: left stage (canvas), bottom dock on mobile. Tabs: Head, Body, Extras, Colour, Eyes, Face. Chips are `<button aria-pressed>`. Buttons: Generate, Download, Copy link, Ghost Vision, Teardown, Light. Share view = `build.html` with a valid `#c=`: dock hidden, card shown, "Make your own" CTA. Strings via `data-i18n`.

## 10. Data (stretch)
`schema.sql` extended: `CREATE TABLE IF NOT EXISTS bots(id INTEGER PRIMARY KEY, code TEXT, name TEXT, line TEXT, lang TEXT, ip_hash TEXT, ts INTEGER)`. `functions/api/bots.js`: `GET` returns the last 24, `POST` validates Code, honeypot, length limits, one post per `ip_hash` per 60 s. Output escaped with `esc()`.

## 11. Kiro setup
- `.kiro/hooks/js-syntax.json`: on save `public/**/*.js` and `functions/**/*.js` run `node --check`.
- `.kiro/hooks/brand-scan.json`: on save of html/js/md under `public/` and `functions/` run `scripts/brand-scan.mjs` (word list outside the scanned paths, PROVENANCE excluded).
- `.kiro/agents/blender-3d.json`: tools limited to Blender MCP, read/write of `tools/`, prompt with node naming, socket, material and polycount rules from section 3.
- `tests/props.test.mjs` with `fast-check`, run `node --test`. Dev dependency only in `tests/package.json`, not deployed.
- README section "How Kiro was used".

## 12. Tests (properties)
1. `decode(encode(r)) deep-equals r` for all valid recipes.
2. `decode(s)` never throws and returns `null` or a valid recipe, for arbitrary strings.
3. `localName(r, lang)` equals itself on repeat calls and never returns an empty string.
4. `Object.keys(STR.zh)` set equals `Object.keys(STR.en)` set, and each `name.*` list has equal length in both languages.

## 13. Risks
| Risk | Mitigation |
|---|---|
| Modelling time (11 parts) | Build bodies and heads first; accessories are simple primitives with bevels. Cut `acc_scarf` or `head_bat` first if late. |
| GLB over 2 MB | Share materials, no textures, decimate, Draco. |
| Cute look not reached | Test render of one bot on day 1 before the rest of the library. |
| Workers AI unavailable | Local generator is the default path. |
| Cache | Bump `?v=` on every changed asset. |
