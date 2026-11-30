> **SUPERSEDED (2026-11-30).** Replaced by `.kiro/specs/bot-workshop/`. Only these carry over: Ghost Vision x-ray, lighting presets, heartbeat core, reduced motion, i18n zh/en. Everything else here is history; do not implement it.

# Requirements — Haunted BT-4 "wow" features (proposal)

Status: proposal, not implemented. Written 2026-11-30 21:xx JST. Deadline: 2026-12-04 07:00 JST (about 3 days 9 hours from now).
Read first: `.kiro/steering/codebase.md` (engine map, line refs) and `.kiro/specs/haunted-bt4/run1-diagnosis.md` (why run 1 looks wrong).

## Goal

The Halloween edition should be more impressive than the original, not a recolour. The original works because the robot is real, the camera is choreographed by scroll, and every readout is tied to state. So each feature below makes the **robot itself** carry the Halloween idea, and each one has a job (frames the robot, guides the eye, or shows state). Costume Contest rule: spooky design must serve function.

## Guardrails (apply to every feature)

- G1. The system shall not add third-party brand or company names to any file in the repository.
- G2. The system shall keep three.js 0.170.0 from the existing importmap, add no npm packages, and add no web fonts.
- G3. The system shall not re-export or recompress `public/models/bt4_tr.glb`.
- G4. WHERE a new text string is shown, the system shall provide paired `zh` and `en` keys in `i18n.js`, and any dynamic copy shall re-render on `langchange`.
- G5. WHERE a new effect moves, flashes or pulses, the system shall read `matchMedia('(prefers-reduced-motion: reduce)')` and replace the motion with a static or slow-fade equivalent.
- G6. The system shall not produce more than 3 full-screen flashes in any one second, and shall not flash a saturated red area covering more than 25 % of the viewport (WCAG 2.3.1).
- G7. WHEN a file in `public/` that has a `?v=` query is changed, the same commit shall bump that query in every place listed in codebase.md section 16.
- G8. The 375 px wide mobile viewport shall remain usable, and mobile frame time shall stay at or below 22 ms on a mid-range phone (about 45 fps) in the hero and teardown scenes.

## Ranked list

Ranking is by (impact on first impression × function served) ÷ (effort + risk), with F1 first because it is a prerequisite for everything else. Effort: S ≈ under 2 h, M ≈ 2–5 h, L ≈ over 5 h.

| # | Feature | Effort | Perf/mobile risk | MVP |
|---|---|---|---|---|
| F1 | Pumpkin Night lighting and material repair | S | none | yes |
| F2 | Jack-o-lantern visor ("the Eye") | M | low | yes |
| F3 | Ghost Vision (X-ray as spectral scan) | M | low–medium | yes |
| F4 | Halloween copy rewrite, zh + en | S–M | none | yes |
| F5 | Waking sequence (intro) | M | low | yes |
| F6 | Pumpkin swatch and Halloween glow colours (play) | S | none | yes |
| F7 | Heartbeat core and live readout | S | none | yes |
| F8 | Mobile and idle performance pass | S–M | reduces risk | yes |
| F9 | Lightning chapter with silhouette shadow | M | medium | stretch 1 |
| F10 | Possessed parts (teardown that reacts to the cursor) | M | medium | stretch 2 |
| F11 | Flashlight séance (cursor-driven key light) | M | low | stretch 3 |
| F12 | Procedural WebAudio ambience (muted by default) | M | low | stretch 4 |

MVP total ≈ 18–22 h. That fits two working days (Dec 1–2), leaving Dec 3 for one or two stretch items, QA on real devices, PROVENANCE note and the submission, with a code freeze at Dec 3 22:00 JST.

---

## F1. Pumpkin Night lighting and material repair

- **Visitor sees:** a clean white robot with orange and purple only on its edges and on the floor, as in the pre-Kiro studio shots but in a night scene.
- **Function:** legibility. The product rule says the white robot must read clearly against the dark scene; run 1 broke that.
- **Code touched:** `LIGHTS.pumpkin` (robot.js 91–97); `.veil::before` in `style.css`; no GLB change. Numbers are in the diagnosis file.
- **Effort / risk:** S / none.
- **Beats the original because:** colour comes from light placement, not a tint, so the shell still looks like painted white ceramic while the scene is clearly Halloween.
- **Acceptance (EARS):**
  - F1.1 WHILE the hero keyframe is shown on the pumpkin preset, the shell shall render with mean sRGB luminance ≥ 170 and (R − B) ≤ 30 in the chest region.
  - F1.2 The pumpkin preset shall contain a neutral warm-white environment box of at least 40 % of total environment energy (area × intensity).
  - F1.3 The rim light intensity shall be lower than the key light intensity in the pumpkin preset.
  - F1.4 WHEN the user selects another preset in play, the system shall restore its previous appearance unchanged.

## F2. Jack-o-lantern visor ("the Eye")

- **Visitor sees:** the black visor ignites with a carved toxic-green glow (a jack-o-lantern face: two angled eye slits and a thin grin line, drawn in a restrained geometric style, not cartoon). It brightens as the page scrolls into the first module chapter, and it flickers like a candle only at low amplitude.
- **Function:** state indicator for module 01 (vision). Brightness and iris-like narrowing show whether the vision module is selected. It also pulls the eye to the head on the hero shot.
- **Code touched:** new overlay mesh parented to `faceplate_shell` after load (around robot.js 342); per-frame update in `tick()` near the module block (664–683) using `selW[0]`, `cur.u`, `heroW`; reuse `GREEN` (line 17). Measure `faceplate_shell` first (codebase.md section 7, head mismatch). Remove or fix dead `M.visor` expectations.
- **Effort / risk:** M / low (one small additive mesh, `toneMapped: false`).
- **Beats the original because:** the original face was an inert black oval. This turns the face into the page's focal point and a live indicator, using the robot's own head.
- **Acceptance (EARS):**
  - F2.1 WHEN the model has loaded, the system shall create the eye overlay as a child of `faceplate_shell` so it moves with the teardown of that part.
  - F2.2 WHILE `selW[0]` rises from 0 to 1, the eye intensity shall rise from its idle level to its peak, with no step change larger than 10 % per frame.
  - F2.3 WHILE the eye is idle, its flicker amplitude shall not exceed 15 % of intensity and its frequency shall not exceed 3 Hz.
  - F2.4 IF reduced motion is requested, THEN the eye shall hold a constant intensity and change only through a 0.6 s fade on selection.
  - F2.5 WHILE X-ray is above 0.5, the eye shall remain visible.
  - F2.6 The eye overlay shall cover less than 3 % of the canvas area at hero framing.
  - F2.7 IF `faceplate_shell` is not found in the loaded model, THEN the system shall fall back to the bounding box of the head pieces and log a console warning.

## F3. Ghost Vision (X-ray becomes a spectral scan)

Status: done (gear trails not built; not in acceptance).
- **Visitor sees:** the X-ray chapter turns the shell into a pale violet ghost: a fresnel rim, a scan band that sweeps from head to feet, internals (gears, rings, memory boards) glowing from inside in their module colours, and faint trails behind the rotating gears.
- **Function:** shows what is inside and which module is which. The scan band doubles as a progress cue for the X-ray chapter.
- **Code touched:** `xrayMat` shader (robot.js 257–267) gets a vertical scan uniform and a noise-free banding term; X-ray block in `tick()` (642–649); module accent materials raised when `cur.x` rises; spinner emissive (329–335). Colour from `--accent2`.
- **Effort / risk:** M / low–medium (one extra uniform on the existing twin meshes; no new geometry).
- **Beats the original because:** the original X-ray was a cool blue fade. This one reads as a ghost, changes what you can see per module, and costs the same draw calls.
- **Acceptance (EARS):**
  - F3.1 WHILE `cur.x` > 0.01, the twin meshes shall render a fresnel rim plus a scan band whose height follows `time` or scroll progress.
  - F3.2 WHILE `cur.x` > 0.5, the emissive intensity of module accent materials shall be at least 1.5× their story baseline.
  - F3.3 WHEN `cur.x` returns to 0, the system shall restore the original opacity, depthWrite and shadow settings exactly.
  - F3.4 The effect shall add no new draw calls beyond the existing twin meshes.
  - F3.5 IF reduced motion is requested, THEN the scan band shall be static at mid-height.

## F4. Halloween copy rewrite (zh + en)

- **Visitor sees:** the same short, premium voice, now with a night theme. Examples (zh / en): hero sub "感測、執行、記憶、動作，夜裡也各司其職。" / "Vision. Core. Memory. Motion. Awake after dark."; X-ray title "外殼之下，每一件都還醒著。" / "Beneath the shell, every part is awake."; teardown body "繼續向下，零件依序離身。" / "Keep scrolling. Parts leave the body in sequence."; play CTA "進入試玩" / "Enter Play". No exclamation marks, no puns on tombstones or candy.
- **Function:** frames the story for judges in one line and keeps the product facts (module roles, safeguards) intact.
- **Code touched:** `STR.zh` / `STR.en` in `i18n.js`; fix `foot.disc` (lines 65, 104, "Phantom Forge"); `index.html` meta description (trading copy); page `<title>` keys. `BOTS` names stay neutral.
- **Effort / risk:** S–M / none.
- **Beats the original because:** the original copy was about the product only; this adds a voice that connects the scroll story to the theme without changing facts.
- **Acceptance (EARS):**
  - F4.1 Every new or changed key shall exist in both `STR.zh` and `STR.en`.
  - F4.2 The system shall contain no exclamation marks in `STR` values.
  - F4.3 The strings `Phantom Forge` and the trading wording in the meta description shall not appear in `public/`.
  - F4.4 WHEN the language is switched, all themed copy shall update without reload.
  - F4.5 `BOTS` module names shall remain "Vision / Core / Memory / Motion" equivalents.

## F5. Waking sequence (intro)

- **Visitor sees:** the loader bar finishes, the scene is dark, the eye ignites with two quick flickers, fog thickens at the feet, and the camera settles from its current wide start (`cur.dist 11`) to the hero framing in about 3 s. A "skip" is simply scrolling or touching.
- **Function:** doubles as the loading-complete signal and as the first demonstration that the eye is the page's state light.
- **Code touched:** initial `cur` values (robot.js 356); the call at the end (`loader.done`, line ~698); eye intensity from F2; fog opacity multiplier in the loop (line ~682). Depends on F2.
- **Effort / risk:** M / low.
- **Beats the original because:** the original loader faded straight to the hero. This gives a 3-second first impression that shows the robot is alive.
- **Acceptance (EARS):**
  - F5.1 WHEN the model and decoder have loaded, the system shall run the sequence once per page load, on `index.html` only.
  - F5.2 WHEN the user scrolls, drags or touches during the sequence, the system shall finish it immediately.
  - F5.3 IF reduced motion is requested, THEN the sequence shall be replaced by a 0.6 s fade of the eye.
  - F5.4 The sequence shall not delay first interaction by more than 3.2 s.

## F6. Pumpkin swatch and Halloween glow colours (play page)

Status: done.
- **Visitor sees:** a "Pumpkin Night" swatch, highlighted at load, as the first lighting choice; glow swatches replaced by Pumpkin, Witch purple, Toxic green and Moon.
- **Function:** fixes a visible bug (the default scene has no swatch, so nothing is highlighted) and makes the glow control match the palette.
- **Code touched:** `play.html` lightSw and glowSw; `i18n.js` (`pl.l.pumpkin`, `pl.g.*`); `setAccent` (robot.js 345) so it can leave the eye and core green (take an option); `.sw-pumpkin` CSS already exists.
- **Effort / risk:** S / none.
- **Beats the original because:** the configurator becomes a Halloween configurator, not the old one with a dark background.
- **Acceptance (EARS):**
  - F6.1 WHEN `play.html` loads, the pumpkin swatch shall have `aria-pressed="true"`.
  - F6.2 WHEN a glow colour is chosen, the system shall recolour the radar, memory and shared accents but keep module 01 and 02 in toxic green unless "Toxic green" is chosen.
  - F6.3 Every swatch shall have an `en` and `zh` label.

## F7. Heartbeat core and live readout

Status: done.
- **Visitor sees:** the chest core pulses with a two-beat heartbeat envelope, and the play readout "Core speed" shows a live value instead of a dead 0 rpm. Selecting module 02 raises the beat slightly.
- **Function:** fixes the dead `#plRpm` readout and makes the core readable as a state light (idle, selected, released).
- **Code touched:** `coreSpeed` (robot.js line 19, 665), module glow block (664–683), write `#plRpm` when changed; later drives F12.
- **Effort / risk:** S / none.
- **Beats the original because:** the original readout was static; the heartbeat adds life with data that is actually driven by the animation.
- **Acceptance (EARS):**
  - F7.1 The core glow shall follow a lub-dub envelope of 60–72 bpm at idle.
  - F7.2 WHILE module 02 is selected, bpm shall rise by 10–20 %.
  - F7.3 The system shall update `#plRpm` only when its rounded value changes.
  - F7.4 IF reduced motion is requested, THEN the glow shall be constant.

## F8. Mobile and idle performance pass

- **Visitor gets:** smooth scrolling on phones and a cool laptop when the tab sits idle.
- **Function:** protects every other feature; judges may open the site on a phone.
- **Code touched:** `pickModule` on `pointermove` (robot.js ~558), throttle to 100 ms or desktop-only; loop (595+): skip render when `document.hidden`; reduce render rate to 30 fps when no input for 10 s and no scroll; lower DPR cap to 1.25 on `MOBILE`; reuse the existing 1024 shadow map; make `MOBILE` re-evaluate on `resize` for fog and shadow only. Remove `window.__bot` (line 701) and unused `arrow` (line 14).
- **Effort / risk:** S–M / reduces risk.
- **Beats the original because:** the original ran full speed forever and raycast 140k triangles on every mouse move.
- **Acceptance (EARS):**
  - F8.1 WHEN `document.hidden` is true, the system shall not call `renderer.render`.
  - F8.2 WHILE the pointer moves over the canvas, the system shall raycast at most once per 100 ms.
  - F8.3 WHILE no scroll, drag or selection change has occurred for 10 s, the system shall render at no more than 30 fps.
  - F8.4 The system shall not expose `window.__bot` in the shipped build.

## F9. Lightning chapter with silhouette shadow (stretch 1)

- **Visitor sees:** between the X-ray and teardown chapters a storm beat: one or two flashes, the robot lit white from behind, and a long hard shadow of its silhouette thrown across the floor, then back to orange night. A faint low thunder rumble if audio is on (F12).
- **Function:** chapter divider that also shows the robot's form as a silhouette and separates "inside" from "taking apart".
- **Code touched:** a time-limited event in `tick()` that scales `key`, `rim`, `scene.environmentIntensity` and `toneMappingExposure` from stored base values, and temporarily swings `keyAngle` and `keyHeight` low for a long floor shadow using the existing `shadowCatcher`; trigger from scroll position between `xray` and `tear0` keyframes; a `.veil` white overlay with limited alpha.
- **Effort / risk:** M / medium (photosensitivity, shadow map reuse). Do not add a second shadow-casting light.
- **Beats the original because:** adds a paced, scripted moment that the original page does not have, using only existing lights.
- **Acceptance (EARS):**
  - F9.1 WHEN the scroll position first crosses the trigger between `xray` and `tear0`, the system shall play the flash once.
  - F9.2 The flash shall contain at most 2 peaks, separated by at least 350 ms, and each peak shall last at most 120 ms (G6).
  - F9.3 IF reduced motion is requested, THEN the system shall skip the flash and show the silhouette lighting as a 1.5 s static swap.
  - F9.4 WHEN the event ends, key, rim, environment intensity, exposure and `keyAngle` shall equal their pre-event values.
  - F9.5 WHILE on `MOBILE`, the system shall skip the shadow swing and keep only the dimmed flash.

## F10. Possessed parts (stretch 2)

- **Visitor sees:** in teardown (story) and the separation slider (play), released parts hover and drift slowly, lean away from the cursor, and show their part name in a small label when pointed at ("Left forearm shell", "Core gear").
- **Function:** part inspection. The label teaches what each of the 46 parts is, and the lean makes the separation feel physical.
- **Code touched:** teardown loop (robot.js 650–663): add a per-part offset `e·(bob + repel)`; part centres projected to screen once per frame (46 projections, no raycast); label element and `STR` names for the 46 parts or a short generic naming rule from node names; hotspot style reuse (`.hotspot`).
- **Effort / risk:** M / medium (46 labels in two languages; must not use the 140k-triangle raycast).
- **Beats the original because:** the original teardown was a one-way animation; this makes it explorable.
- **Acceptance (EARS):**
  - F10.1 WHILE a part has `e > 0.5` and the pointer is within 120 px of its projected centre, the system shall displace the part up to 0.08 m away from the pointer.
  - F10.2 WHEN the pointer rests within 40 px of a released part, the system shall show its localized name.
  - F10.3 The system shall determine proximity by projecting part centres, not by raycasting `pickables`.
  - F10.4 IF the device has no hover (coarse pointer), THEN tapping a part shall show its label for 2 s and no repel shall apply.
  - F10.5 WHILE `cur.u` < 0.05, all offsets shall be zero.

## F11. Flashlight séance (stretch 3)

- **Visitor sees:** a new play lighting scene, "Séance": almost dark, and the key light follows the cursor or finger so the robot is revealed only where you point.
- **Function:** inspection lighting: you light the part you want to read, replacing the angle slider with direct control.
- **Code touched:** new `LIGHTS.seance` entry and swatch (F6 pattern); in `playTick` map pointer to `keyAngle` and `keyHeight`; `applyLight` hides fog and moon for non-pumpkin scenes already.
- **Effort / risk:** M / low.
- **Beats the original because:** adds a lighting mode that is an interaction, not a preset.
- **Acceptance (EARS):**
  - F11.1 WHILE the séance scene is active, the key light direction shall follow the pointer with at most 150 ms of smoothing.
  - F11.2 IF no pointer movement occurs for 4 s, THEN the light shall drift on a slow orbit.
  - F11.3 The scene shall keep ambient light high enough that the silhouette stays visible (hemi ≥ 0.15).

## F12. Procedural WebAudio ambience (stretch 4)

- **Visitor hears (only if they turn it on):** low filtered wind, a heartbeat synced to the core, a soft click per released part, a thunder roll on F9. All synthesised with oscillators and noise buffers. No audio files, nothing copyrighted.
- **Function:** state feedback (heartbeat = core, click = part release).
- **Code touched:** new `audio.js` module imported by `robot.js` (no dependency); a mute button in the top bar (`index.html`, `play.html`, `style.css`); `STR` keys `snd.on/off`; calls from the F7 heartbeat, the teardown loop (when `loose` changes, line 662) and F9.
- **Effort / risk:** M / low (CPU small; autoplay policy handled by starting only on click).
- **Beats the original because:** the original was silent; sound is optional, so the page stays premium and quiet by default.
- **Acceptance (EARS):**
  - F12.1 The system shall start with audio muted and shall not create an `AudioContext` before the user presses the sound button.
  - F12.2 WHEN the user enables sound, the master gain shall ramp from 0 to at most 0.25 over 1 s.
  - F12.3 WHEN `document.hidden` becomes true, the system shall suspend the `AudioContext`.
  - F12.4 The button shall have `aria-pressed` and a translated label, and its state shall persist in `localStorage['bt4-sound']`.
  - F12.5 The system shall not fetch or embed any audio file.

---

## Recommended MVP (two days) and schedule

| When (JST) | Work |
|---|---|
| Dec 1 AM | F1 lighting repair, F6 pumpkin swatch, run the GLB console dump and paste real node names into codebase.md |
| Dec 1 PM | F2 the Eye (measure head first) |
| Dec 2 AM | F3 Ghost Vision, F7 heartbeat core |
| Dec 2 PM | F4 copy, F5 waking sequence, F8 performance pass |
| Dec 3 AM | Stretch 1 (F9 lightning) if the MVP is stable; QA on a real phone and a 1100 px window |
| Dec 3 PM | Stretch 2 or 3 only if time remains; PROVENANCE dated note; screenshots and demo video; freeze at 22:00 |
| Dec 4 before 07:00 | Final check on deployed build, submit |

Order matters: F1 → F2 → F3/F7 → F5. F5 and F12 depend on F2 and F7. Stop adding features after the Dec 3 freeze.

## Open questions for the owner

1. `PROVENANCE.md` lines 25 and 37 and `tools/asset-pipeline/造型設計.md` name third-party platforms. The brand rule and the honesty rule conflict. Proposed: leave PROVENANCE history intact, add a dated note that the price panel was removed, and reword `造型設計.md` only if it is not required for provenance.
2. `public/market.js` is a one-line stub with no references. Delete it (matches structure.md)?
3. Is audio (F12) acceptable for judges' review settings, given it is off by default?
4. Should the lightning flash (F9) ship at all, given the photosensitivity limits in G6? The proposal keeps it within the limits and skips it under reduced motion.
