# Tasks: Bot-o-Lantern (v1)

Model tags: **haiku** = simple edit, **sonnet** = 3D/engine/logic. Deadline 2026-12-04 07:00 JST.
Order: vertical slice (pumpkin only) → other kinds → rarity and legendary shaders → stretch.

## Phase 0: setup (Nov 30 night)
- [x] 1. Steering `parts.md`: part/socket/material rules from design §2. `haiku` (R1)
- [x] 2. `.kiro/agents/blender-3d.json`. `haiku` (R12)
- [x] 3. Hooks `js-syntax.json`, `brand-scan.json`, `scripts/brand-scan.mjs`. `haiku` (R11, R12)
- [x] 4. Generate the pumpkin bot (image-to-3D), write `tools/asset-pipeline/split_bot.py`, split into head (hat socket), body (legs included), arms only if separate islands, and held items, with sockets; export one GLB per kind (`public/models/parts/`), log in PROVENANCE (dated). `sonnet` (R1)

## Phase 1: vertical slice, pumpkin parts (Dec 1)
- [x] 5. `bots.js`: recipe, `DEFAULT`, encode/decode, `traits(serial)` stub with pumpkin-only tables. `sonnet` (R5)
- [x] 6. `i18n.js`: `build.*`, `lab.*`, `claim.*`, `name.*` keys zh + en. `haiku` (R7)
- [x] 7. `workshop.js`: load GLB, `assemble`, sockets, colour and eye tint, expressions. `sonnet` (R2)
- [x] 8. Stitch animation (fly-in + seam ring), reduced-motion snap. `sonnet` (R2.2, R8)
- [x] 9. `build.html` + CSS: lab table, dock tabs, chips, lever, aria, live region. `haiku` (R2.6, R8.2)
- [x] 10. Lever, lightning, wake sequence, eyes track cursor (Build mode serial). `sonnet` (R3)
- [x] 11. Claim screen: step-out, serial, name, tagline, traits. `localName` generator. `sonnet` (R4.1, R4.2)
- [x] 12. `claim.js`: avatar PNG 512/1024 (transparent), cover card PNG with the authenticity check code (design §16). `sonnet` (R4.3, R16.1)
- [x] 13. Share link (`#s`, `#c`), share view, title/description, "Make your own". `sonnet` (R4.4–4.6)
- [x] 14. `embed.html` + copy-snippet field. `sonnet` (R6, R4.4)
- [x] 15. Property tests `tests/props.test.mjs` (build-code round-trip, serial→traits determinism, i18n parity), `node --test` passes. `sonnet` (R12.2) — written; run `cd tests && npm i && npm test` (not yet executed, no shell in the authoring session)

## Phase 1a: emotion and speech (Dec 1–2, after the vertical slice, before companion and overlay)
- [~] E1. `emotion.js` pure state machine: 7 states, `setEmotion`, `tick(dt)` returning a reused pose object, transitions, 12 s return-to-idle. `sonnet` (R17.1, R17.4, R17.5) — written 2026-11-30; tests in `tests/props.test.mjs` not yet run
- [~] E2. Procedural poses on `head`, `body`, `arm_L/R` nodes in `workshop.js`; eye-glow overlay (eye colour and glow uniforms, no new node); sprite pool of 12 with canvas icons (heart, candy, rain cloud, Zzz, smoke, bolt, `...`, `?`). `sonnet` (R17.2) — written, not yet checked in a browser
- [~] E3. Triggers: idle timer (25 s, then sleepy), click (happy, double click startled), lever wake and legendary claim (celebrate), Mood tab previews. Night check per minute NOT done (not in the 2026-11-30 brief). Reduced motion swaps poses for glow and icon only. `sonnet` (R17.3, R17.6) — written, not yet checked in a browser
- [~] E4. `speech.js` plus `i18n.js` keys `speech.encourage|comfort|remind|joke.1..12` in zh and en (original lines, no exclamation marks). Click shows a bubble with context pick, `textContent`, live region, `langchange` re-render. `sonnet` (R18.1, R18.2, R18.4) — written, tests not yet run
- [ ] E5. Optional `/api/persona` line set with 4 s timeout and local fallback. Stretch S1 covers the server side, so do this only after S1 starts. `sonnet` (R18.3)
- [ ] E6. Property tests in `tests/props.test.mjs`: speech key parity and line counts (design 12b.7), emotion state machine returns to idle within 12 s from every state (design 12b.8, R17.7). `node --test` passes. `sonnet` (R12.4)
- [ ] E7. Review the speech lines with the `dbs-ai-check` skill before commit. `haiku` (R18.2)

## Phase 1b: companions, overlay, check code (Dec 1–2, after the vertical slice)
- [x] 15a. `checkCode(recipe, serial)` in `bots.js` (SHA-256, base32, 6 chars, salt). Property tests: same input same code, any single trait change alters it. `sonnet` (R16.2–16.3) — changed to HMAC-SHA-256 with a server secret, 8 chars: pure `canonical`/`base32`/`signCheck` in `bots.js`, `functions/api/sign.js` and `verify.js`. Needs `SIGN_SECRET` (`wrangler pages secret put SIGN_SECRET`).
- [x] 15b. `verify.html?s=&c=` and `?b=`: "Authentic" / "Not matching", never throws, live region. `sonnet` (R16.4–16.5) — `verify.html?s=&b=&c=`, plus a "can't check right now" state.
- [x] 15c. "Take it home" button; Document PiP window running `workshop.js` in companion mode: blink, look while pointer inside, doze after 60 s, night glow. `sonnet` (R14.1–14.3)
- [x] 15d. `companion.html` pop-up fallback with the same behaviour and the one-line note. `sonnet` (R14.4)
- [ ] 15e. `overlay.html?b=&size=`: transparent renderer, bob, mic analyser on click (off by default), mic stops on off. `sonnet` (R15.1–15.5)
- [ ] 15f. i18n keys `companion.*`, `overlay.*`, `verify.*` in zh and en, identical key sets. `haiku` (R7)
- [ ] 15g. Stretch: pomodoro 25/5 with in-window nudge. `haiku` (R14.5)

## Phase 1c: showcase landing + dissect (Nov 30 night, owner-approved)
- [x] 15h. Move the legacy BT-4 home to `bt4.html` (unchanged), point `play.html` back-link at it. `haiku`
- [x] 15i. `workshop.js` shared API: `exploded(v)`, `setLabels(el)` (leader lines, copy from i18n `dx.*`), `setXray(v)`, `setLab()` light levels, `setView()`/`viewFor()` scroll camera, `setEyeGlow`, `sleepNow`, `setStage`, gold finish (`finish: 1`). Arms split into their own slots. `sonnet`
- [x] 15j. i18n: `land.*`, `dx.*`, `doc.landingTitle` in zh and en. `haiku` (R7)
- [x] 15k. New `index.html` + `landing.css` + `landing.js`: pinned canvas, hero lights-on, chapters 01–05, closing CTA, chapter rail, reduced-motion static frames, 375 px layout. `sonnet`
- [x] 15l. `build.html`: Dissect control, Ghost Vision toggle, click-bot or Esc reassembles. `sonnet`
- [x] 15m. Bump `?v=` (workshop 4, i18n 8, build.js 3). `haiku`
- [ ] 15n. Browser pass (not done: authored without a shell): hero dark, wake threshold, label placement at 375 px, gold look, `node --test`. `sonnet`

## Phase 1i: desktop pet for macOS (Dec 1 night, owner-approved)
Spec: R21, design §21. Authored in a session without a shell, a compiler or a Mac. A task is marked [x] only when its code is written; nothing is compiled or run until 1i-12.
- [x] 1i-1. Spec and steering: R21, design §21, this phase, `structure.md` and `tech.md`. `sonnet` (R21)
- [x] 1i-2. Swift: `Settings.swift`, `SchemeHandler.swift`, `WebBridge.swift`. `sonnet` (R21.2, R21.9, R21.10, R21.11)
- [x] 1i-3. Swift: `PetPanel.swift`, `HotKey.swift`, `StatusMenu.swift`, `AppDelegate.swift` (click-through timer, drag, deep links, login). `sonnet` (R21.1, R21.4 to R21.10)
- [x] 1i-4. `Info.plist`, `build.sh`, `desktop/mac/README.md`, `.gitignore` entry. `sonnet` (R21.12)
- [x] 1i-5. Pure helpers in `companion-core.js` (`exceedsDrag`, `normRects`, `sameRects`, `isDeskCode`, `deskLink`, `isMacPlatform`, `deskSize`) and their property tests in `tests/props.test.mjs`. `sonnet` (R21.7, R21.13, R21.15)
- [x] 1i-6. `workshop.js`: `gazeAt(x, y)` and `botScreen(out)`. `sonnet` (R21.4, R21.5)
- [x] 1i-7. `companion.html`, `companion.css`, `companion.js`: transparent desk page, size, DESK branches. `sonnet` (R21.3, R21.14)
- [x] 1i-8. `companion-desk.js`: toolbar, More menu, drag, hit rects, `window.bolDesk`, `?mock=1`. `sonnet` (R21.5 to R21.7)
- [x] 1i-9. `i18n.js` `desk.*` keys (zh and en) and the lab button "Open in Mac app" (`build.html`, `build.js`). `sonnet` (R21.11, R21.13)
- [x] 1i-10. Hook `swift-typecheck.json`; `brand-scan.mjs` and its hook cover `desktop/**`. `haiku` (R21.15)
- [x] 1i-11. Bump `?v=` of every changed web module and its importers or loaders (design 21.11). `haiku`
- [ ] 1i-12. Build, run and screenshot (Claude Code): `desktop/mac/build.sh --run`, `swiftc -typecheck`, transparent corners, click-through, drag, toolbar, hotkey, status menu, deep links, login item, size change, two displays, macOS 13.0 to 13.2 import-map check, `node --check` on changed `.js`, `cd tests && npm test`, `node scripts/brand-scan.mjs`, `?perf=1` programs +0 in the lab. Not done in the authoring session. `sonnet`

Follow-up from the owner's test (2026-12-01): R21.17 to R21.27, design 21.13 and 21.14. Also authored without a shell; 1i-12 covers these too.
- [x] 1i-13. Spec: R21.17 to R21.27, design 21.13 and 21.14, these tasks. `sonnet` (R21.17 to R21.27)
- [x] 1i-14. Swift: `sendEvent` makes the panel key on a mouse down, `becomesKeyOnlyIfNeeded` off, reopen shows the bot; `debugLog` / `BOL_DEBUG` logging; `pet` message and its UserDefaults storage; `debug` and `pet` in `pushState`. `sonnet` (R21.17, R21.19, R21.20)
- [x] 1i-15. `companion-core.js`: `decayPet`, `feedPet`, `canFeed`, `patPet`, `moodFace`, `needDue`, `pickOf`, `createStroke`, `PET_LINES`; property tests. `sonnet` (R21.20 to R21.24, R21.27)
- [x] 1i-16. `workshop.js`: `botScreen` height fix, `chomp()`. `sonnet` (R21.18, R21.22)
- [x] 1i-17. `companion-desk.js`: `press()` (pointerup plus click guard), bot rect with 8 px padding, debug log forwarding. `sonnet` (R21.17 to R21.19)
- [x] 1i-18. `companion-desk.js`, `companion.js`, `companion.css`: Feed / Pet / mood face / More toolbar, menu bars and pomodoro item, candy sprite, feed, pet, stroke, needs, persistence. `sonnet` (R21.20 to R21.24)
- [x] 1i-19. `i18n.js`: `pet.*` lines, new and removed `desk.*` keys, emoji on all 48 `speech.*` lines (zh and en); tests updated. `sonnet` (R21.25, R21.26)
- [x] 1i-20. Bump `?v=` of every changed module and its importers or loaders (design 21.14). `haiku`

Follow-up 2 (2026-12-01, owner test: the face): R21.28 to R21.30, design 21.15.
- [x] 1i-21. Spec: R21.28 to R21.30, design 21.15, these tasks. `sonnet`
- [x] 1i-22. `companion-core.js`: `TRICKS`, `pickTrick`, `trickPet`, `PET_LINES.trick`; property test for the picker; `pet.*` key counts. `sonnet` (R21.29, R21.30)
- [x] 1i-23. `i18n.js`: `desk.treat`, `desk.trick`, `pet.trick.1-6` (zh and en); `desk.feed` removed. `sonnet` (R21.28, R21.29)
- [x] 1i-24. `companion-desk.js`, `companion.css`: toolbar Treat / Pet / Trick / More, face next to the Mood label in the menu, the five tricks. `sonnet` (R21.28, R21.29)
- [x] 1i-25. `desktop/mac/README.md` feature list; bump `?v=` (design 21.15). `haiku`

## Phase 2: other kinds (Dec 2)
- [x] 16. Generate ghost and bat bots, split, export `public/models/parts/ghost.glb` and `bat.glb` (per kind), size < 4 MB, PROVENANCE entry. `sonnet` (R1)
- [x] 17. ~~Cross-kind fit (neck/base scale), 3×3 head/body grid check.~~ Superseded by Phase 1e: no cross-kind mixing. `sonnet` (R1.2)
- [x] 18. ~~Held items (bucket + two more) and witch hat accessory.~~ Superseded by Phase 1e: two procedural accessories per kind (leaf crown, candy bucket, bow, tiny crown, cape, fang glint). `sonnet` (R1.2)
- [ ] 19. Ghost Vision and lighting presets in the lab (Teardown dropped). `sonnet` (R2.5)

## Phase 3: rarity and legendary (Dec 3)
- [x] 20. Full trait tables, tiers, `traits(serial)` for all kinds. `sonnet` (R5.1–5.2) — done in 1e-1 (legendary = gold or holo finish, about 8%)
- [ ] 21. Random summon mode on the lever, serial display `#0042`, tier on claim and card. `sonnet` (R3.2, R5.5)
- [ ] 22. Golden shader first, then holographic, glow-in-the-dark. Legendary reveal sequence. `sonnet` (R1.4, R3.3)
- [x] 23. Rarity distribution property test within tolerance. `sonnet` (R5.3, R12.2) — written in 1e-6, not run yet
- [ ] 24. Landing hero rewrite ("Give your AI bot a body."), fix known copy issues (`foot.disc`, meta description). `haiku` (R11.1)
- [ ] 25. Remove `window.__bot`, delete `market.js`, pause on `visibilitychange`, bump all `?v=`. `haiku` (R13, R9)
- [ ] 26. Mobile check at 375 px, fps check, tune lighting. `sonnet` (R9, R2.6)

## Phase 4: finish (Dec 4 before 07:00)
- [ ] 27. README: pitch, "How Kiro was used", roadmap note "Halloween is the first costume pack". `haiku` (R12)
- [ ] 28. Run brand scan, `node --check`, `node --test`; fix findings. `haiku` (R11, R12)
- [ ] 29. Deploy to Cloudflare Pages, test share link, embed and PNG on a phone, record demo. `haiku`
- [ ] 30. Submit with a 1-line cut list. `haiku`

## Stretch (only after 28 passes, in order)
- [ ] S1. `/api/persona` Workers AI: name, personality, system-prompt snippet; local fallback. `sonnet`
- [ ] S2. Wake-up clip, canvas `MediaRecorder` WebM. `sonnet`
- [ ] S3. GLB download and phone AR. `sonnet`
- [ ] S4. D1 gallery wall with tier filter. `sonnet`

## Cut order if late
Stretch → glow shader → holo shader → bat kind → extra held items → legacy BT-4 link.

## Phase 1d: landing refresh (2026-11-30)

Done (untested, Claude Code to run): landing chapter 01 "Meet the specimens" (camera visits each whole character, specimen tag = name + trait line); chapter 02 "Make it yours" (wake early in the chapter, then 3 palettes x finishes: jelly / vinyl / glow, no part swapping); `workshop.js` `look` option and `setLook()` (MeshPhysicalMaterial, clearcoat 1, clearcoatRoughness 0.06, roughness 0.3 for jelly, key 3.6, pink and mint rim lights); "Build yours" white-to-lilac flash (600 ms, instant under reduced motion) before `build.html`; default language `en`. Versions bumped: i18n 9, workshop 5, landing.js/css 2, build.js 4, embed.js 3, verify.js 3.
Next run: bright pastel build lab (build.html); decide whether build/embed/claim use `look: 'jelly'` (they currently keep the original material response). Build lab item picker still lists cross-kind items ("Pumpkin prop" etc.) and needs the no-mixing rework. → Done in Phase 1e below.

## Phase 1e: bright pastel build lab, single character + DIY (2026-11-30, authored without a shell, nothing run)

Recipe is now `{kind, palette, eye, finish, accessory, mood}` (kind 0..2, palette 0..5, eye = colour 0..5 × 3 + level 0..2, finish 0 jelly / 1 vinyl / 2 glow / 3 gold / 4 holo, accessory 0..2, mood 0..4). Build code version 2 (6 chars as before, old codes decode to null), check-code canonical prefix `bol2`. Old share links and old check codes stop working on purpose.
- [x] 1e-1. `bots.js`: new recipe, `PALETTES`, `EYE_COLORS`, `EYE_LEVELS`, `ACCESSORIES`, `STAGE`; `traits(serial)` rolls the whole recipe (legendary = gold or holo, 8%); `tierOf`; pure `cycleField` and `surprise` for the keyboard and Surprise me. `sonnet`
- [x] 1e-2. `workshop.js` rewrite: all three kinds built at load; five finish materials per mesh created once and compiled in a warm-up render; palette and eye are uniform writes; Ghost Vision is one shared material; six procedural accessories; five moods with a sprite icon; click hop and rapid-click startle; spring lever that fires past 85%; orbit, wheel and pinch zoom; gaze without raycasts; render loop stops when hidden or after 2 s idle; `?perf=1` overlay (fps, draw calls, programs since load); `theme: 'lab'` bright studio (ACES 1.1, pink and mint rims, porcelain props). `sonnet`
- [x] 1e-3. `build.html`, `build.css`, `build.js`: step 1 character cards on stage colours (pre-rendered thumbnails) plus random summon, step 2 DIY dock with six coloured categories, Undo, Surprise me, optional sound, keys 1-6 / arrows / Space / R / Z, step 3 lever, wake, claim; arrival: lights off for at least 300 ms, then on. `sonnet`
- [x] 1e-4. `i18n.js`: paired zh and en keys for steps, picker, categories, palettes, eyes, finishes, accessories, moods, tools, dissect lines. Cross-kind copy removed. `haiku`
- [x] 1e-5. `claim.js` cover card in the pastel look; `landing.js` and `embed.js` moved to the new recipe; versions bumped (bots 3, i18n 10, workshop 7, claim 2, build.js 5, build.css 3, landing.js 3, embed.js 4, verify.js 4). `sonnet`
- [x] 1e-6. `tests/props.test.mjs` rewritten for the new recipe: round trip, determinism, rarity mix over all 10 000 serials, `cycleField`, `surprise`, check code, i18n parity and option copy coverage. `sonnet`
- [ ] 1e-7. Run `cd tests && npm i && npm test` and fix whatever fails. `sonnet`
- [ ] 1e-8. Browser pass with `?perf=1` on `build.html` and `index.html`: about 60 fps on a laptop; `programs +0 since load` after clicking every option, kind and finish; draw calls; accessory placement per kind (positions are derived from part bounding boxes and the sockets, so tune the factors in `buildAccessories`); palette tint and finish looks on the bright stage; thumbnails; dissect cards; 375 px layout; reduced motion; lever feel. `sonnet`
- [x] 1e-9. Steering recipe text: `product.md` flow and MVP lines now describe the whole-character recipe `{kind, palette, eye, finish, accessory, mood}` (done 2026-11-30 night). `codebase.md` still maps the legacy BT-4 engine (`robot.js`); a Bot-o-Lantern section for `workshop.js` is still to write. `haiku`

## Phase 1f: approach A, palette, bloom, GLB accessories (2026-11-30 night, authored without a shell, nothing run)

Owner decision: approach A. Keep the bright pastel lab with three whole characters and in-character DIY. The "one base bot + helmets" kit (`public/models/kit`, `tools/asset-pipeline/prep_kit.py`) is parked and must not be wired.
- [x] 1f-1. Palettes tint `part_body` and arms only; optional `head: {hex, mix}` per palette (default none). Accessory GLBs are never tinted. `sonnet`
- [x] 1f-2. Selective-style bloom: `EffectComposer` + `UnrealBloomPass` + `OutputPass` (strength 0.6, radius 0.4, high threshold, emissive gain so only glowing parts pass it); half-res bloom on mobile; off with `?perf=lite`; composer compiled in the load warm-up. `sonnet`
- [x] 1f-3. GLB accessories from `public/models/acc/<id>.glb` (`wings_bat`, `hat_witch`, `lantern`, `bucket`), preloaded with the bots, hidden when missing. Catalogue: pumpkin leaf / bucket / witch hat, ghost bow / lantern / witch hat, bat wings / fang / bucket. `sonnet`
- [ ] 1f-4. Browser pass: tune `BLOOM.threshold` (`?bt=`), `SLOT_FRAC` and `HAT_SINK` in `workshop.js`; check programs +0, palette on all kinds, accessory placement with the real GLBs. `sonnet`

## Phase 1g: wardrobe (2026-12-01)

Owner decision 5 (`product.md`): the palette is gone, characters keep their original texture, and customisation is a per-character wardrobe with three named costumes each. Recipe v3 `{kind, eye, finish, head, face, neck, hand, back, mood}`, build code version 3, check-code prefix `bol3`. Spec: R19, design §19. Runs 1 to 3 are split so each ends with a testable state; the site is not shippable between 1g-1 and 1g-3 because `workshop.js`, `build.js`, `landing.js`, `claim.js` and `embed.js` still import the removed palette names.
- [x] 1g-1. (run 1, 2026-12-01) Spec (`product.md` decision 5 and recipe text, R19 and amended R1.3 and R2.2 to R2.4, design §19, this phase), `bots.js` recipe v3 with wardrobe, costumes, traits, tier, `cycleField`, `surprise`, `i18n.js` wardrobe copy (palette and accessory copy removed), `tests/props.test.mjs` for v3 with properties 9 and 10. Authored without a shell; Claude Code runs `node --check` and `cd tests && npm test`. `sonnet` (R19.1 to R19.5, R19.11, R19.13)
- [x] 1g-2. (run 2, 2026-12-01, authored without a shell; run and checked by Claude Code) `public/wardrobe.js`: procedural clay props for the 27 item ids plus the `hat_witch.glb` loader; `workshop.js` anchors, stitch in and out, dissect carries items, palette tint code and uniforms removed, accessory code removed, warm-up builds every item. `sonnet` (R19.5 to R19.7, R19.10)
- [x] 1g-3. (run 3, 2026-12-01) `build.html`, `build.css`, `build.js` dock: costume tab, one tab per visible slot, chips, keyboard and 375 px layout; landing chapter 02 rewritten around costumes (`land.2.b`, `land.t.common`, `landing.js` looks); `claim.js` traits list and cover card show items and costume name; `embed.js` and `companion.js` use the new recipe; bump `?v=` everywhere. Also `tierOf` rare threshold raised to score >= 4 (design §19.4, test targets 52.06 / 39.94 / 8.00). Authored without a shell; Claude Code runs `node --check`, the tests and the browser pass. `sonnet` (R19.8, R19.9, R2)
- [x] 1g-4. (Claude Code) Screenshot pass and fit tuning: item placement per kind in `FIT`, baked props (pumpkin hat and bucket, ghost lantern, bat wings) not clipped by items, dissect, `programs +0`, 375 px, reduced motion. Decide the tier rule (design §19.4 open decision) and fix the tier targets in the rarity test if it changes. `sonnet` Done, as reported by Claude Code: `node --check` and the tests pass (46/46). All 9 costumes were shot headless in `companion.html` (front, sad, thinking, exploded) with no console errors. `FIT` was tuned in two passes (sizes and positions, cape and vampire collar shapes, glass and wing materials), and the camera now fits what is worn. The lab was checked at 1280x800 and 375 px (tabs, costume chips, Mix your own, keys, dissect labels, claim traits, `programs +0 since load`). Holo and gold finishes show no patchy tint. Tier rule decided: rare = score >= 4.

## Phase 1h: judging polish (2026-12-01)

Spec: R20, design §20. Authored in a session without a shell, so `node --check` and `cd tests && npm test` are run by the owner or Claude Code. A task is marked [x] only after its code is written.
- [x] 1h-1. A: claim chat preview (`build.html`, `claim.js`, `build.css`, `i18n.js`). `sonnet` (R20.1)
- [x] 1h-2. B: landing hero eyes glow in the dark at scroll 0, breathing pulse (`landing.js`, `workshop.js`). `sonnet` (R20.2)
- [x] 1h-3. C: lab power-on night overlay (`build.html`, `build.js`, `build.css`). `sonnet` (R20.3)
- [x] 1h-4. D: landing mood icons stay below the header (`workshop.js`). `sonnet` (R20.4)
- [x] 1h-5. E: remove the `bt4.html` footer link and `land.foot.legacy` strings (`index.html`, `i18n.js`). `haiku` (R20.5)
- [x] 1h-6. F: dissect labels clear of POWER ON; mood icon above the worn-fit box (`workshop.js`, `build.js`). `sonnet` (R20.6)
- [x] 1h-7. G: outro readable at about 800 px (`landing.css`, `landing.js`). `sonnet` (R20.7)
- [ ] 1h-8. Run `node --check` on every changed `.js`, `cd tests && npm test`, and a browser pass (1280x800, 375 px, about 800 px; `?perf=1` programs +0; reduced motion). Not run in the authoring session (no shell, no browser). `sonnet`
