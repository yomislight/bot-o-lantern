---
inclusion: always
---

# Codebase map — Haunted BT-4

How the engine actually works, as read from the code on 2026-11-30 (post run 1, commit 96fafae).
Line numbers are for `public/robot.js` (701 lines) unless stated. They drift; re-grep before relying on them.

**Verification status.** Read in full (runs 1 and 2): `robot.js`, `index.html`, `play.html`, `style.css`, `i18n.js`, the Blender pipeline scripts, the design history file. The GLB `public/models/bt4_tr.glb` is binary and has **not** been parsed in either run (shell and sub-agent permission were denied; the grep and read tools refuse binary). The "GLB contents" section is derived from `tools/asset-pipeline/split_trellis.py` and `build_bt4.py`, which generated it. The first implementation run must execute the console snippet in that section and paste the real node list over it. Anything marked (unverified) is inferred.
Line numbers in this file were re-checked against `robot.js` on 2026-11-30 (run 2) with grep.

## 1. Why the original works (keep this)

- **One fixed 3D stage, text scrolls over it.** `#stage` is `position:fixed`; sections are `pointer-events:none` except their copy. The robot is the page, not an image in it.
- **Camera choreography is data.** Each `[data-key]` section maps to a keyframe in `KF`. Scrolling blends two keyframes with smoothstep, then the camera eases toward the result. Few panels, big type, numbered labels (`01 ——— PART`), alternating dark and pale sections, circle-arrow buttons. This layout was rebuilt after a luxury car maker's site (design history v7).
- **The robot is real.** 46 releasable parts, real internals, readouts tied to the animation state. Honest 3D beats decorative 3D. Halloween additions must keep this: every spooky element needs a job.
- **Restraint.** One accent colour, small glow areas, short copy, no exclamation marks. Premium tone (design history v8).
- Design history lives outside the repo, in the owner's pre-Kiro project folder (`10000刀web/AGENTS.md`): (v6 image-to-3D shell + Blender internals, v7 layout, v8 copy/i18n/play page).

## 2. Files and entry points

| File | Lines | Role |
|---|---|---|
| `public/robot.js` | 701 | Whole engine. ES module, top-level `await` for GLB load. |
| `public/i18n.js` | ~150 | `BOTS`, `STR`, `t()`, `bot()`, `applyLang()`, `setLang()`, `getLang()`. |
| `public/index.html` | story page, `<body data-mode="story">` | Sections: hero, m0–m3, xray, teardown, playTeaser, specs, notify, foot. |
| `public/play.html` | configurator, `<body data-mode="play" data-light="pumpkin">` | Dock with tabs light / xray / tear / mod. |
| `public/style.css` | single file | Tokens in `:root`. Play-page styles from "試玩頁" comment down. |
| `public/market.js` | 1 line stub | Already emptied ("Removed"). No HTML references it. File can be deleted. |
| `functions/api/notify.js`, `schema.sql`, `wrangler.toml` | | D1 email subscription. Do not alter destructively. |

Versioned imports currently in use (bump together with any change):
`style.css?v=35` (both HTML), `robot.js?v=33` (both HTML), `./i18n.js?v=3` (inside `robot.js` line 8), `models/bt4_tr.glb?v=4` (line 274).

## 3. Mode switch and mobile flag (lines 11–12)

- `PLAY = body.dataset.mode === 'play'`.
- `MOBILE = innerWidth <= (PLAY ? 900 : 760)`, **evaluated once at load**. Rotating or resizing across the threshold does nothing until reload. Test by setting window size first, then loading.

## 4. Renderer and scene (lines 61–215)

- `WebGLRenderer({antialias:true, powerPreference:'high-performance'})`, `NeutralToneMapping`, sRGB output, PCFSoft shadows. Pixel ratio `min(dpr, MOBILE ? 1.5 : 2)`.
- `PerspectiveCamera(fov = MOBILE ? 32 : 24, near 0.05, far 80)`. Camera is added to the scene (line ~212) so the moon sprite can be its child.
- `scene.background` and `scene.environment` are both set per lighting preset. No `scene.fog` is used; "fog" is geometry (below).
- Helpers: `canvasTex(draw,w,h)` (CanvasTexture, sRGB), `radialTex(stops,size)`.
- Lights: `key` DirectionalLight (shadow caster, map 2048 / 1024 mobile, frustum ±2.6 × −1.6..3), `rim` DirectionalLight at (−3.5, 3.2, −4.5), `hemi` HemisphereLight. Lines 141–150.
- Ground: `floor` (CircleGeometry r9, transparent via radial alphaMap, renderOrder −2), `pool` (additive radial glow, y 0.002), `shadowCatcher` (ShadowMaterial, y 0.003, r4). Lines 152–167.
- **Low fog** (lines 169–190, pumpkin only): `fogLayers` = 3 desktop / 2 mobile 16×16 planes at y 0.05 + 0.13·i, purple blob texture (`fogTex`, seeded `rnd`), opacity 0.5 − 0.12·i, rotating slowly in the loop (line ~682).
- **Moon** (lines 191–214, pumpkin only): additive-looking Sprite, child of camera at distance 40, `placeMoon()` positions it top-left from FOV and aspect. Called from `resize()`.

## 5. LIGHTS and applyLight (lines 88–235)

`LIGHTS[name]` schema (new presets must follow it):

```
bg:    [[stop, '#hex'], …]          // 1024² radial gradient texture → scene.background
envBg: '#hex'                       // background of the env scene
env:   [[w, h, [x,y,z], '#hex', k], …]  // softbox planes (MeshBasicMaterial colour × k), lookAt(0,1,0)
key:   ['#hex', intensity, height]  // DirectionalLight, azimuth from keyAngle (default 0.7 rad)
rim:   ['#hex', intensity]
hemi:  [sky, ground, intensity]
floor: '#hex'   pool: 'rgba(r,g,b,a)'   shadow: opacity   exposure: toneMappingExposure
```

- Presets: `pumpkin` (default, line 91), `studio`, `showroom`, `dusk`, `spot`.
- `envFor(name)` builds a tiny scene of planes and runs `pmrem.fromScene(env, 0.03)`. Cached in `envCache`. First use of a preset costs one PMREM pass.
- `applyLight(name)` (line 217): sets background, environment, key/rim/hemi colour+intensity, floor colour, pool texture and scale (spot = 0.8), shadow opacity, `fogGroup.visible = moon.visible = (name === 'pumpkin')`, `toneMappingExposure`, `body.dataset.light`, then `placeKey()`. Called once at line 235 with `'pumpkin'`. In play, called from the light swatch handler.
- `placeKey()`: key position = (sin(keyAngle)·4, keyHeight, cos(keyAngle)·4). `keyAngle` comes from the play slider `#plAngle` (0–360°, default 40°).
- `setAccent(hex)` (line 345): recolours `modules[*].accent` (all four, including the eye and core which start toxic green), `accentGlow`, and sets CSS `--accent`. Only play calls it (glow swatches).

## 6. Materials (lines 236–267)

`M` object: `shell, glass, graphite, chrome, steel, rubber, pcb, gold, lens, hose, visor`; derived `M.shell2` (0xb9bcc1), `M.pack` (0x8f949b), and `M.tr` created lazily from the GLB.

- `M.shell`: Physical, 0xeeede9, rough 0.4, clearcoat 0.8, transparent, DoubleSide.
- `M.lens` and `M.visor` carry `emissive: GREEN (0x8cff3a)` at 0.9 and 0.35.
- `M.tr` = the GLB's own `tr_shell` material (textured, AI-generated look). Forced DoubleSide, transparent, rough 0.34, metal 0.12, envMapIntensity 1. Pushed into `FADE` and `SHELLS`.
- `MATMAP` (line 254) maps GLB material names → `M` entries. Unknown names fall back to `M.graphite`. A trailing `.001` is stripped.
- `accentGlow` = shared emissive accent (orange). Modules 0 and 1 get their own `accent` material per module (green); modules 2 and 3 get `accentHex`.
- `FADE` = materials whose opacity follows X-ray. `SHELLS` = materials that get an X-ray twin mesh and `userData.shell = true`.
- `xrayMat` (line 257): ShaderMaterial, additive fresnel rim, colour 0xa77bff, opacity from `uOpacity` (`cur.x`). Each shell mesh gets a child twin scaled 1.006, renderOrder 10, visible only when `cur.x > 0.01`.

## 7. GLB contents (derived from the pipeline; verify)

**Verify with** (browser console on any page; `__bot` exposes only some state, so use a fresh loader):

```js
const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
const {DRACOLoader}=await import('three/addons/loaders/DRACOLoader.js');
const g=await new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/')).loadAsync('models/bt4_tr.glb');
g.scene.traverse(o=>console.log(o.type,o.name,o.material?.name??'',JSON.stringify(o.userData)));
```

Expected structure (`BT4` root, Y-up metres, height 1.86, feet at y=0):

- **Shell pieces (20)**, node `<piece>_shell`, all material **`tr_shell`** (one 2048 JPEG texture, ~140k tris total after decimation). Pieces and teardown `order`: `faceplate` 0, `chest_front` 1, `pelvis_front` 2, `uarmL/R` 4/4.5, `chest_back` 5, `farmL/R` 6/6.5, `thighL/R` 7/7.5, `calfL/R` 8.5/9, `pelvis_back` 9.5, `helmet` 10, `waist` 12.5, `neck` 13.5, `handL/R` 17, `footL/R` 24.5. Pieces classify by face-centre height and x; see `classify()` in `split_trellis.py`.
- **The visor is not a separate mesh.** The dark oval on the face is baked into the `tr_shell` texture on `faceplate_shell`. The `visor` sphere from `build_bt4.py` was a child of the old faceplate and is excluded by the `KEEP` list in `split_trellis.py`, so `M.visor` and `M.glass` are probably unused by this GLB (unverified).
- **Limb bones (8)**: `uarm|farm|thigh|calf` × `L|R` + `_bone` (graphite), each with `_rod0`, `_rod1` (chrome) children. Orders 18–21.5.
- **Modules** (empties with `userData.module`):
  - `mod0` (module 0, order 11, "visor/vision"): `m0_body` graphite, `m0_ring0..2` accent, **`m0_lens` material `lens`**, `iris_piv0..9` → `iris0..9` steel blades. Sits behind the faceplate shell, so it is hidden at normal opacity.
  - `mod1` (module 1, order 12, "core"): **`core_gear`** (48 teeth, steel), **`core_gear2`** (24 teeth, chrome), `m1_hub`, `m1_ring` accent, `m1_shaft`, `m1_block`, `m1_hose0..5` accent/hose.
  - `mod2` (module 2, order 13, "memory"): `mem_board0..3` (empty; child `mem_pcb`, `mem_chip{k}{c}` gold, `mem_led` accent).
  - `mod3` (module 3, order 5.5, "radar"): `m3_mast`, `radar_dish` (empty; `dish_bowl` material `shell`, `dish_strut0..3`, `dish_tip` accent). Repositioned onto the backpack's upper corner.
- **Other parts**: `chest_frame_inner` 18, `waist_core` 19, `pelvis_core` 20, joints `shoulder|elbow|hip|knee|ankle` × `L|R` (orders 21–24; torus ring children), `backpack` 6 (material `pack`; children `pack_door`, `pack_door_rim`, `pack_hinge±1`, `pack_vent0..4`, `pack_plate`, `pack_led`, `pack_bolt±`, `pack_port`, `pack_cable*`).
- Part count: 20 shells + 8 bones + 4 modules + 3 cores + 10 joints + 1 backpack = **46**. Each part node carries `userData = {order, off:[x,y,z], spin:[x,y,z]}` (glTF extras). Modules also carry `module: 0..3`.
- Materials expected: `tr_shell`, `graphite`, `chrome`, `steel`, `pack`, `accent`, plus from the old build `shell`, `pcb`, `gold`, `hose`, `lens`.
- **Do not re-export or recompress the GLB** (structure.md).
- **Head geometry mismatch (unverified).** `mod0` was authored for the old Blender head (centre y 1.75, front at z≈0.115). `split_trellis.py` does not move `mod0` to match the TRELLIS head, so the eye hardware may sit off-centre or partly outside the shell. Measure `faceplate_shell` with `Box3.setFromObject` and compare with `modPos[0]` before placing any eye effect.
- **Node naming.** In `split_trellis.py` each shell object is named `<piece>_shell` and its mesh data `<piece>`. So the face node should be `faceplate_shell` (unverified until the console dump). Use `byName('faceplate_shell')` for anything that must follow the face during teardown.

## 8. Loading and per-node setup (lines 268–343)

1. `robot` group added to scene. `GLTFLoader` + `DRACOLoader` (decoder from jsDelivr, three 0.170.0). Progress sets CSS var `--p` on `#loadBar`.
2. Traverse 1 (line ~280): every node with `userData.module !== undefined` becomes `modules[i] = {i, group, accent, glow}`. `accent` is a per-module emissive standard material (green for 0,1; `accentHex` for 2,3), emissive 0.2.
3. Mesh loop (288–313): strip `.001`, pick `MATMAP[name]` (default graphite); `tr_shell` initialises `M.tr`; modules' `accent` meshes get the module's own material; set castShadow (not glass) / receiveShadow; push to `pickables`; if material ∈ `SHELLS`, mark `userData.shell`, push to `shells`, add X-ray twin.
4. Traverse 2 (316–322): nodes with `userData.order` become `parts[]` entries `{obj, order, off:V3, spin:V3, e}`; base position and rotation cached on `userData.base/baseRot`.
5. Module helpers: `iris[]` (iris0–9, base x cached), `spinners` (core_gear +1, core_gear2 −2, with base quaternion; their non-accent materials are cloned and given green emissive 0.45), `memBoards`, `dishNode`/`dishQ0`. `modPos[i]` = world position of each module group, captured once at load with `robot.updateMatrixWorld(true)`.

## 9. State model (lines 353–361)

- `goal` = where the camera wants to be, `cur` = what is drawn. Fields: `az, el, dist, tx, ty, tz, ox, oy, x (xray 0..1), u (teardown 0..1)`.
- Each frame `cur` eases toward `goal` with `1 − exp(−dt·r)`: rate 3 for camera, 4 for x-ray, 5 for teardown.
- `selW[0..3]`: per-module selection weight (story: from scroll blend; play: 1 for `playSel`).
- `heroW` (hero keyframe weight, adds a slow ±0.45 rad idle sway), `autoSpin` (play auto-rotate), `drag/dragAz/dragEl/idle` (pointer rotation offsets).

## 10. Story mode: scroll timeline (lines 362–441)

- `KF` (364–376): `hero, m0, m1, m2, m3, xray, tear0, tear1, live (unused), play, specs`. Fields `az, el, dist, tgt[3], ox, oy, x, u, sel`. Module keyframes aim at `mp(i)` = `modPos[i]`. m2 (memory) uses `x: 0.85` so the belly is visible. m3 views from behind (`az ≈ 0.82π`).
- `MOBILE` (377–381): `ox=0`, `oy = hero 0.06 else 0.2`, `dist ×1.5` for module keyframes else ×1.2. Text sits in the lower half.
- `keyEls` = `[data-key]` in document order: hero, m0..m3, xray, teardown (`tear0`), the `<span class="key" data-key="tear1" style="top:150vh">` inside teardown, playTeaser (`play`), specs. `measureKeys()` stores absolute tops; run on load and resize.
- `sampleScroll()` (386–401): find segment i with `keyTops[i] ≤ scrollY`, `s = smoothstep(progress)`, linearly blend all numeric fields into `goal`, blend `selW` and `heroW`. Called every frame (no scroll listener).
- Teardown section is `min-height:250vh` with a `position:sticky` child; `u` runs 0→1 between `tear0` and `tear1`. Counter `#tearCount` shows parts with `e > 0.5`.
- `updateChrome()` (415): top bar and rail switch to dark ink over the pale `#specs` section; rail buttons from `[data-rail]`.
- Notify form (424–441): validates, POSTs JSON `{email, lang, website}` to `/api/notify`; honeypot `website`; status text uses `data-i18n` keys `notify.*`.
- Rendering is skipped once `#specs` top ≤ 0 (`covered`, line 684).
- Pointer: horizontal drag rotates (`dragAz`), relaxes back after 2.5 s idle (`exp(−1.2·dt)`). Touch vertical swipe scrolls the page. Click on a module → `scrollIntoView` of its section.

## 11. Loop (lines 595–700)

Order inside `tick()` (603):
1. `dt = min(getDelta(), 0.05)`. Story: `sampleScroll(); updateChrome()`. Play: `playTick(dt)`, `selW`, and layout offsets from `dockH`.
2. Ease `cur` toward `goal`; drag relaxation (story only).
3. Camera (628–640): spherical around `(tx,ty,tz)`; `nar = clamp(1.6/aspect, 1, 1.5)` pulls back on narrow desktops; play multiplies distance by dock height and teardown amount. `camera.setViewOffset(w,h, −ox·min(nar,1.3)·w, oy·h, w,h)` shifts the robot off-centre without moving the target.
4. X-ray (642–649): `op = 1 − 0.95·cur.x` applied to every `FADE` material (and `M.visor.opacity = 0.94·op`); `depthWrite = op > 0.6`; `M.glass.transmission = 1 − 0.6·x`; `xrayMat.uOpacity = x`; shells stop casting shadows when `op ≤ 0.5`; twin meshes shown when `x > 0.01`.
5. Teardown (650–663): `span = maxOrder + 1.6`; per part `e = ease(clamp((u·span − order)/1.4, 0, 1))` with cubic ease-in-out; `position = base + off·e` with `+ sin(eπ)·0.06` Y arc; `rotation = baseRot + spin·e`. `loose` = count of `e > 0.5`, written to `#tearCount` / `#plParts` only when changed.
6. Modules (664–683): `gearAng += dt·coreSpeed` (`coreSpeed` is a constant 0.5 rad/s, never changed); gear quaternions; iris open amount eased (open if module 0 selected or `u > 0.3`; blades slide `x·(0.6+open·0.9)` and rotate); memory boards spread by `max(memPartE, 0.6·selW[2])`; radar dish spins at 0.7 rad/s; module emissive: story base 0.2, play base `0.45 + 0.3·sin(2.2t + 1.3i)` if pulse on (else 0.35), plus `selW·(1.1 + 0.15·sin 3t)`; `accentGlow` pulses in play; fog layers rotate.
7. Render (684–686) unless covered or zero-size.
8. Hotspot ring (687–699): projects the selected module to screen, positions `#hotspot`, fades in when selection weight > 0.6 and `u < 0.2`.
9. `requestAnimationFrame(tick)`. No pause when idle or when the tab is hidden (the browser throttles rAF in hidden tabs).

## 12. Play mode (lines 442–521, 536–582, 603–627)

- `HOME` = default camera goal. `focusModule(i)` (447): sets `playSel`, shows `#plCard` (`fillCard(i)`), aims camera at `modPos[i]`, dist 2.9 (3.4 mobile), module 2 forces X-ray ≥ 85 %, stops teardown demo if `u > 0.15`. `focusModule(-1)` returns to `HOME`.
- Controls: tabs toggle `.pl-panel[data-panel]`; `#lightSw` → `applyLight`; `#glowSw` → `setAccent`; `#plAngle` → `keyAngle`; `#plPulse` → `pulseOn`; `#plXray` and quick buttons → `setXray`; `#plTear` → `setTear`; `#plAuto` → `autoDemo` (cycle 11.5 s: 6 s apart, 1.5 hold, 3 s back, 1 rest); `#modChips` → `focusModule`; `#plSpin` toggles auto-rotate (0.18 rad/s after 2.5 s idle); `#plReset` resets everything.
- Dock height `dockH` (px) is measured and exposed as CSS `--dockH`; the 3D view re-centres in the space above the dock.
- Input: wheel and two-finger pinch zoom (`dist` clamp 1.6–11), drag orbit (el clamp −0.2…0.9), tap/click a module raycasts `pickables` (shell hits are ignored when `cur.x > 0.5`).
- **Performance hazard:** on `pointermove` over the canvas, `pickModule` raycasts every pickable mesh (~140k shell triangles, no BVH) just to set a cursor style. Throttle or replace with part-centre projection before adding more per-frame work.

## 13. i18n flow

- `i18n.js` holds `BOTS[0..3]` (`zh`/`en`: part, where, name, desc, safe) and `STR.zh` / `STR.en` (flat `section.element` keys). `t(k)` falls back to zh then the key. `bot(i)` returns a copy for the current language.
- Language: `?lang=` query → `localStorage['bt4-lang']` → `zh`.
- `applyLang()` sets `<html lang>` (`zh-Hant` / `en`), `data-lang`, document title (`doc.title` / `doc.playTitle`), fills `data-i18n` (text), `data-i18n-html` (innerHTML, trusted strings only), `data-i18n-ph`, `data-i18n-aria`, sets `aria-pressed` on `.lang button`, then dispatches `langchange` on `document`. A document-level click handler on `.lang button` calls `setLang()`.
- `robot.js` listens to `langchange` (line 55): story re-renders module sections `#m0..#m3` and `#specTable` (`renderStoryCopy`, escaping with `esc`), play re-renders chips and the open card. Any new dynamic copy must do the same. `applyLang()` is called at line 58, after the listener is attached.
- Rules: add paired `zh` and `en` keys. `BOTS` names stay neutral and generic. No third-party brand names.

## 14. CSS essentials

- Tokens (`:root`): `--bg #120a1c`, `--bg2 #0a0612`, `--ink #f2ece0`, `--accent #ff7a1a`, `--accent2 #7d3cff`, `--accent3 #8cff3a`, `--moon #f4e3b0`, `--glow2` purple glow, `--on-accent`.
- `.veil` (fixed, above canvas): top/bottom vignette plus a `::before` diagonal moonlight beam with `mix-blend-mode:screen`. This is a CSS layer on top of the WebGL image, so it tints what the robot looks like.
- Focus ring: orange outline plus purple outer shadow on `a, button, input`.
- Light-scheme flips for play are keyed on `body[data-light="showroom"|"dusk"|"spot"|"pumpkin"]`.
- `prefers-reduced-motion` disables CSS animation and transitions only. **The WebGL loop does not respect it.**
- Breakpoints: 1200, 1100, 900, 760 px.

## 15. Performance and mobile branches (all at load)

| Item | Desktop | `MOBILE` |
|---|---|---|
| Pixel ratio cap | 2 | 1.5 |
| Camera FOV | 24 | 32 |
| Shadow map | 2048 | 1024 |
| Fog layers | 3 | 2 |
| Moon placement and size | larger | smaller, higher |
| Keyframes | as authored | `ox=0`, robot in top half, dist ×1.2 to ×1.5 |
| Story breakpoint / play breakpoint | — | 760 / 900 px |

Not adaptive: no FPS governor, no idle pause, no `visibilitychange` handling, no `Page Visibility` pause of fog/gear updates.

## 16. Cache-busting rules

Bump the query string whenever the file changes: `style.css?v=` and `robot.js?v=` in **both** HTML files, `./i18n.js?v=` inside `robot.js`, `bt4_tr.glb?v=` in `robot.js`. Bump all that you touched in the same commit.

## 17. Known issues found while mapping (not yet fixed)

1. `#plRpm` in `play.html` is never written, so the "Core speed" readout stays 0 rpm. `coreSpeed` is a constant.
2. `play.html` has no pumpkin swatch although `pumpkin` is the default and `.sw-pumpkin` CSS exists. At load `press(lightSw,'light','pumpkin')` highlights nothing.
3. Glow swatches (`8cff3a`, `6fb7ff`, `ffae42`, `f4f4f0`) are pre-Halloween colours. `setAccent` also overwrites the toxic-green eye/core accent materials and the page `--accent`.
4. `i18n.js` `foot.disc` (zh line 65, en line 104) still says "Phantom Forge", a cancelled feature.
5. `index.html` meta description still says "Four trading bots engineered into one chassis" (trading copy; product.md forbids it).
6. `tools/asset-pipeline/造型設計.md` and `PROVENANCE.md` contain third-party platform names. PROVENANCE must stay honest, so this needs an owner decision (see requirements.md, open questions).
7. `window.__bot` debug hook at line 701 should be removed before submission.
8. `arrow` constant (line 14) is unused.
9. White shell reads peach and the visor shows no green: see `.kiro/specs/haunted-bt4/run1-diagnosis.md`.
10. `.veil` and the WebGL canvas can drift apart in look because the beam is CSS-only; adjust both when tuning colour.
11. `PROVENANCE.md` lines 25 and 37 still describe the removed live price panel and name its data provider. `market.js` is now a stub, so those lines are out of date, but PROVENANCE must not be rewritten. Add a dated note instead (owner decision).
12. `pickModule` is called on every `pointermove` over the canvas (around line 558), see section 12.
13. `i18n.js` has no `pl.l.pumpkin` key, and the glow swatch labels (`pl.g.*`) are pre-Halloween.

## 18. Extension points for new features (where to hook in)

- **Per-frame work** goes inside `tick()` between "Modules" (line ~664) and the render call (line ~684). `dt`, `time`, `cur`, `selW`, `heroW`, `parts[i].e` are all in scope there.
- **A new light preset** is one entry in `LIGHTS` plus a swatch button in `play.html` plus `pl.l.<name>` in both `STR` blocks. `applyLight` needs no change unless the preset toggles scene objects (it hard-codes `fogGroup.visible = moon.visible = name === 'pumpkin'`).
- **Anything that must follow a shell piece** during teardown: add it as a child of the piece's node. Teardown moves nodes with `userData.order`, so children inherit it.
- **Anything with emissive glow** should use `toneMapped:false` materials (as the moon does) or raise emissive on a material that is already toned; Neutral tone mapping compresses anything near white.
- **Global flash or pulse effects** can scale `key.intensity`, `rim.intensity`, `scene.environmentIntensity` (three 0.170 supports it) and `renderer.toneMappingExposure`. These are overwritten by `applyLight`, so store the base values and multiply.
- **Story chapters** are `<section data-key="...">` elements plus a `KF` entry. Adding a chapter means a new section, a new `KF` key, and checking `keyEls` order.
- **Reduced motion:** the WebGL loop ignores `prefers-reduced-motion` today. Any new motion must read `matchMedia('(prefers-reduced-motion: reduce)')` itself.
