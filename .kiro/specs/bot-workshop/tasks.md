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

## Phase 1j: seven kinds + bot wall (2026-12-01 night)

Spec: R22 and R23, design §22 and §23. Owner-approved on the night of 2026-12-01 (the owner is asleep; Claude Code directs). Authored in a session without a shell, a browser or Blender: a task is marked [x] only when its code is written, and nothing is run until 1j-15. Order matters: 1j-2 and 1j-3 first (everything imports `bots.js`), then copy, then engine, then pages. Keep each edit small; append, do not rewrite whole files.
- [x] 1j-1. Spec: R22, R23, amended R1.1, R1.5, R19.1 to R19.3, design §22 and §23, this phase, steering `parts.md` and `product.md`. `sonnet` (R22, R23)
- [x] 1j-2. `bots.js` data: `KINDS` (7, weekday order), `STAGE` (7), `FIELDS` kind `[7, 3]`, `WARDROBE` and `COSTUMES` for mummy, cat, skeleton and zombie exactly as R22.6 and R22.7, `VERSION` 4, canonical prefix `bol4`, `traits` `pick(7)`, header comment (kind 0..6). No re-measuring yet. `haiku` (R22.1, R22.4 to R22.7) Done 2026-12-01 night (authored without a shell; the rarity comment above `tierOf` now says common and rare are stale until 1j-15).
- [x] 1j-3. `bots.js` logic: `kindOfWeekday`, `weekdayOfKind`, `tonightKind(date)` (design §22.2) and `wallSerials()` with the exact rules of design §23.2, cached, exported. `sonnet` (R22.1, R23.3) Done; also exports `WALL_PER_KIND` and `WALL_MIN_LEGENDARY`. `wallSerials()` returns a copy of its cached array.
- [x] 1j-4. `i18n.js` kind copy, zh and en, identical keys: `build.kind.<mummy|cat|skeleton|zombie>`, `land.sp.*`, `name.pre.*` and `name.suf.*` (six each), `dx.spec.head|body|arms.*`, `costume.<kind>.<id>` (12), `item.pith_helmet|pirate_hat|eyepatch|chef_hat|spatula|fish`, `pick.tonight|loading|err`; `pick.sub` and `land.1.b` say seven. Use the lines in design §22.8, write the name lists, no exclamation marks. Check `item.*` has no orphan. `haiku` (R22.8) Done (not run: `i18n.js` is not version-bumped yet, that is 1j-14).
- [x] 1j-5. `split_bot.py` argument guard and usage strings accept the four new kinds (design §22.4); `companion.css` gradient per new kind and `build.css` backdrop layer per new kind, from the `STAGE` values; the `build.css` comment that counts characters. `haiku` (R22.2, R22.4) Done. Also in `split_bot.py` (owner request via Claude Code, 2026-12-01 night): env `TRI_BUDGET` (default 40000), `DRACO=1` (Draco export kwargs), `MAX_MB` (default 2.5, the 512 px retry threshold), documented in the header; the new kinds are split from the raw GLB with `DRACO=1 TRI_BUDGET=200000 MAX_MB=4`. The four `<i class="bd" data-k="3..6">` layers were added to `build.html` so the new backdrop CSS has elements (`setBackdrop` in `build.js` is generic).
- [x] 1j-6. `wardrobe.js`: builders `pith_helmet`, `pirate_hat`, `eyepatch`, `chef_hat`, `spatula`, `fish` (design §22.3), bowtie colour for the four new kinds, `FIT[kind][id]` for every item of the four new kinds (seeded from the same id's existing entry, new props fresh, all marked first estimates), `ANCHOR_K.faceY` for the four kinds. Check that every id in `WARDROBE` has a builder. `sonnet` (R22.6) Done, not run. Every id of the four new wardrobes has a builder and a `FIT` entry (checked by reading). `wardrobe.js` is not version-bumped yet (1j-14).
- [x] 1j-7. `workshop.js` lazy loading (design §22.6): `opts.kinds`, per-kind `loadKind`, kept Draco loader, `rigAt`, `ensureKind`, `kindState`, events `kindloading|kindprogress|kindready|kindfail`, arrival build and compile (`warmRig`, `bloomAdd`), pending recipe for a kind that is not ready (last request wins), `ws.thumbnail(kind, size)`, `thumbnails` for ready rigs only, `EYE_MODE` entries for the four kinds (design §22.5), overlay line for arrival programs, `debugInfo.kinds`. `sonnet` (R22.9, R22.10) Done, not run. As built: `arrive(rig)` (hook gain, `bloomScan(rig.group, [rig])`, per-finish and Ghost Vision compile, then one proper frame so the warm-up frame never shows) replaces the planned `warmRig`/`bloomAdd`; arrival programs are subtracted from `programsSinceLoad` and shown as `arrivals +N` (`window.__perf.arrivalPrograms`). Also `ws.kindProgress(i)`. If the first batch fails the default kind is tried, and only then does `createWorkshop` throw. The landing still calls `createWorkshop` without `kinds`, so it loads the pumpkin first and the rest lazily with no loader bar until 1j-9.
- [x] 1j-8. Lab and other surfaces (`build.html`, `build.js`, `build.css`, `companion.js`, `embed.js`): seven picker cards with pre-rendered images (`img/kind/<kind>.webp`), weekday caption and the Tonight badge, layouts at 1280, 800 and 375 px (design §22.7), no `ws.thumbnails` call at boot, `createWorkshop` with `kinds: [recipe.kind]` (lab: the recipe's kind), `ensureKind` before step 2, share link and summon load their kind, hover and focus prefetch, `#kindLoad` slim bar and live-region lines, failure path. `companion.js` and `embed.js` load one kind only. `sonnet` (R22.10, R22.12, R22.13) Done, not run. `wall.day.0..6` were added to `i18n.js` early for the card captions (1j-11 adds the rest of `wall.*`). Keys 1 to 7 pick a kind in step 1. The images do not exist yet: a missing image hides itself and the card shows its stage colour.
- [x] 1j-9. Landing chapter 01 (`index.html`, `landing.js`, `landing.css`): seven rows with weekday ("Mon · Pumpkin"), `--len` 600, seven-way kind selection and camera tables, `createWorkshop` with `kinds: [0]`, prefetch of the next kind, `#kindLoad` bar, narrow layout shows only the active row. `sonnet` (R22.11)
- [x] 1j-10. Wall section: `#wall` in `index.html`, new `public/wall.js` (columns, tiles, Tonight, narrow order, shuffle, `langchange`), wall styles in `landing.css` at 1280, 800 and 375 px (design §23.4, §23.5), `landing.js` fade variable, `setPaused`, rail entry and progress `06` (design §23.6). `sonnet` (R23.1, R23.2, R23.5, R23.6, R23.7, R23.9)
- [x] 1j-11. `i18n.js` wall copy: `wall.*` and `wall.day.0..6`, `wall.dayl.0..6` exactly as design §23.8, zh and en identical. `haiku` (R23.8)
- [x] 1j-12. `tools/wall/render.html` (design §23.3): renders the 35 wall serials and the seven picker images through the workshop's `snapshot` and POSTs each PNG data URL to `/save?name=`. Page only; the dev server is not part of this task. `sonnet` (R23.4)
- [x] 1j-13. `tests/props.test.mjs`: update the shape, option-table, single-item and hidden-slot tests for seven kinds; properties 11 to 14 (design §22.11) and 15 to 18 (design §23.9); placeholders for the re-measured rarity targets (§22.9) that 1j-15 fills in. `sonnet` (R22.15, R23.10)
- [x] 1j-14. Bump `?v=` on every changed module import and its loaders (design §22.13), search the repo for old pinned build codes, "three characters" and `3` kind assumptions, and read the new copy once against the brand-scan rules (no brands, no film titles, no exclamation marks; the script itself runs in 1j-15). `haiku` (R22.16)
Notes on 1j-9 to 1j-14 (authored without a shell or a browser; nothing run):
- 1j-9: `#c1` has seven rows ("Mon · Pumpkin"), `--len:600`; `landing.js` picks the kind with `floor(p * 7)`, camera tables `AZ1` and `PULL1` (first estimates for the four new kinds), `createWorkshop({ kinds: [0] })`, prefetch of the next kind only while the state is `idle` (no retry loop after a failure), `#kindLoad` bar, and rows other than the active one are hidden at 760 px and under.
- 1j-10: `public/wall.js` (new, `?v=1`), `#wall` section in `index.html`, wall CSS at the end of `landing.css`, `--wall` fade on `#stage`, `ws.setPaused` at full fade, rail entry and progress `06` in `landing.js`. Narrow order is tonight first, then the following nights.
- 1j-11: all `wall.*` keys (24 with the weekday names).
- 1j-12: the page sets `window.__wallDone = true` and `window.__wallSummary = { ok, saved, failed, skipped }`. Names: the serial, or `kind-<kind>`. Query `?only=wall|kinds|<serial>`, `?size=`, `?settle=` (ms, default 450, to let the eyes ease to awake before the snapshot).
- 1j-13: the five failing tests are fixed (shape 26 bits and kind `[7, 3]`, wardrobe sanity and hidden slots, `bol4`, rarity). Rare and common keep the three-kind numbers with a tolerance of 0.08 and print the measured shares, so 1j-15 can set `TARGET` and put `RARE_COMMON_TOL` back to 0.02. Legendary is asserted to be exactly 8.00 %. New tests: properties 11 to 14 and 15 to 18 (image checks are skipped until `public/img/wall` and `public/img/kind` exist).
- 1j-14: bumped `bots.js` 6, `i18n.js` 19, `workshop.js` 21, `wardrobe.js` 3, `claim.js` 5, `companion-desk.js` 4, `build.js` 18, `build.css` 8, `landing.js` 16, `landing.css` 5, `companion.js` 11, `companion.css` 5, `embed.js` 17, `verify.js` 12, `robot.js` 41, and their importers and loaders. `wall.js` stays `?v=1` (new). The repo search found no pinned old build codes and no "three characters" copy left in `public/`.

- [x] 1j-15. Claude Code: (a) make the four concept images and image-to-3D sources, run `split_bot.py` for each kind, check node contract and sockets, sizes under 4 MB, PROVENANCE dated entry. (b) Browser pass at 1280x800, 800 px and 375 px: lab picker (seven cards, Tonight badge, loader on a slow kind switch, no blank stage), landing chapter 01 (seven kinds in turn), every costume of the four kinds (front, sad, dissect), landing wall. (c) Tune `FIT` per item, `ANCHOR_K.faceY`, `EYE_MODE` per kind, landing camera tables. (d) Check `?perf=1`: `programs +0 since load` after showing every kind in the lab and on the landing, arrival programs listed; companion and embed fetch one kind GLB. (e) Dev server for `/save`, render the 35 wall tiles and 7 picker images with `tools/wall/render.html`, convert to webp, check weights (wall under 1.2 MB). (f) Re-measure the tier shares over serials 0..9999, fill design §22.9 and the test targets, update the comment in `bots.js`. (g) `node --check` on every changed `.js`, `cd tests && npm test`, `node scripts/brand-scan.mjs`. (h) Record what was measured under each task above. `sonnet` (R22.2, R22.9, R22.10, R22.17, R23.4, R23.12)

Results of 1j-15, reported by Claude Code (2026-12-01 night; Claude Code does not write into `.kiro`, so Kiro recorded them):
- **Assets.** All four GLBs were split from the raw image-to-3D output with `DRACO=1 TRI_BUDGET=200000 MAX_MB=4`: mummy 2.02 MB (head 122k and body 78k triangles), cat 1.93 MB, skeleton 1.35 MB, zombie 1.67 MB. Sources are in `tools/asset-pipeline/source/<kind>_jelly_*`. PROVENANCE has its dated entry.
- **Two split problems** needed extra rules, now in the real `split_bot.py` behind `SKIP_CUT_EXTRAS=1` (off by default, documented in the header, in `pick_head`'s loop before the bbox test): (1) a piece whose bbox min z is at or under the cut plus `CAP_TOL` is cut through (an arm or shoulder coming up from below) and is skipped, because the zombie's raised hands were joining the head; (2) a piece inside the head's x and y range, nowhere below the head's bottom, joins the head, because the mummy's bandage tuft went to the body, which made the body bbox the full height of the bot and every body-anchored prop twice too big. Commands: mummy and zombie `SKIP_CUT_EXTRAS=1 DRACO=1 TRI_BUDGET=200000 MAX_MB=4`, the zombie also `HEAD_MAXW=0.62` (it picks the narrowest cut, z 0.42); cat and skeleton without `SKIP_CUT_EXTRAS`.
- **Rarity with seven kinds** over serials 0..9999: legendary 8.00 %, rare 43.64 %, common 48.36 %, whole costumes 50.30 %. Rare moved +3.7 points (limit 6), so the rule is unchanged. `TARGET` and `RARE_COMMON_TOL` (back to 0.02) are set in the tests; design §22.9 and the comment above `tierOf` carry the numbers.
- **`FIT` tuned** from screenshots (`wardrobe.js`): mummy flashlight; skeleton pirate hat, eyepatch (scale 0.8 so the patch covers the dark socket), ice cream, tomato juice; zombie chef hat, spatula, flashlight, balloon (its hands are raised about 0.27 body heights above `socket_hand_L`). `EYE_MODE` and `faceY` estimates were kept: they look right.
- **Wall.** 35 tiles (440 KB) and 7 picker images (112 KB) rendered with `tools/wall/render.html` and converted to webp. 71 tests pass, brand scan clean.
- **Browser pass** at 1280x800 and 375x812: wall, tonight column, swipe strip with no horizontal page scroll, share links, chapter 01 visits seven kinds with prefetch, `programs +0 since load, arrivals +4`.
- [x] 1j-16. `BUILDERS.eyepatch` (`wardrobe.js`): at the skeleton's scale the two straps stuck out into the air past the skull. The patch is unchanged; the straps are now two short curves that follow a head of about 0.62 units radius and end within about 0.6 units of the patch (one towards the ear, one across the brow). `wardrobe.js` is `?v=4`, and `workshop.js` 22, `build.js` 19, `landing.js` 17, `embed.js` 18, `companion.js` 12 follow (with their HTML loaders and `tools/wall/render.html`). Not seen on a screen: Claude Code checks the strap length on the skeleton. `sonnet` (R22.6)

## Phase 1k: owner review fixes (2026-12-02)

Spec: R24, design §24. Owner feedback on the landing page, morning of 2026-12-02. Authored without a shell or a browser: a task is marked [x] when its code is written; Claude Code runs the checks in 1k-7.
- [x] 1k-1. Spec: R24, design §24, this phase. `sonnet` (R24)
- [x] 1k-2. `workshop.js`: the first `setView` snaps and applies the camera at once, the view branch of the loop also applies when `camDirty` is set, `resetView` snaps the view in view mode (design §24.1). `sonnet` (R24.1) Done, not run. The real cause was that the view branch of the loop ignored `camDirty`, so nothing applied the snapped view until a goal moved.
- [x] 1k-3. `i18n.js`: rewrite the landing copy (`land.*`, `hero.label`, `hero.sub`, `wall.b`, the seven `land.sp.*`) in zh-Hant and en with identical keys, by the rules of R24.2 and design §24.2. `haiku` (R24.2) Done. `land.c2` is now "Dress-up"; `land.1.t`, `land.2.t`, `land.h1`, `land.sub`, `land.cta` and `land.free` are new; `land.end.t`, `land.foot.a`, `land.t.common` and `land.t.rare` were already plain and stay.
- [x] 1k-4. `landing.css` (and `index.html` if the markup needs it): re-set the hero type, six-column copy block, headline, lede, actions on one baseline (design §24.3). `sonnet` (R24.3) Done, not seen. Scoped to `#c0`; no markup change.
- [x] 1k-5. Cute names: `kind.nick.<kind>` (14 strings) in `i18n.js`; show them in chapter 01 rows (`index.html`, `landing.css`), wall column headers (`wall.js`, `landing.css`) and picker cards (`build.html`, `build.css`). `sonnet` (R24.4) Done, not seen. Names: 噗噗 Pom, 咻咻 Wibble, 啾啾 Skoot, 捲捲 Wrappy, 墨墨 Miso, 嘻嘻 Jangle, 糊糊 Mush.
- [x] 1k-6. `tests/props.test.mjs`: nickname property and copy lint (R24.5); bump `?v=` on every changed module import and loader. `haiku` (R24.5, R24.6) Done (properties 19 and 20; versions in design §24.5). The desktop pet files keep their old import versions on purpose.
- [x] 1k-7. Claude Code: `node --check` on every changed `.js`, `cd tests && npm test`, brand scan; browser pass: first frame of the landing at 1280x800, 1440x900 and 375x812 (bot on the right on desktop, centred on a phone, no jump on the first scroll, also after a resize); hero headline lines and lede at those widths; chapter 01 rows, wall headers and picker cards with nicknames in zh and en; re-render the wall tiles only if a tile changed (nothing in this phase should change them). `sonnet` Claude Code, 2026-12-02: passed at 1280x800, 1440x900, 375x812 and after a resize; nicknames in zh and en on rows, wall headers and picker cards; header link wrap at 375 px moved to 1m.

## Phase 1l: Halloween week, finishes, eyes, lab night (2026-12-02)

Spec: R25, design §25. Owner feedback round 2. Authored without a shell or a browser. FIT values in `wardrobe.js` and the desktop pet files are not touched (Claude Code is tuning FIT); only the `?v=` strings in `companion.js` and `companion-desk.js` change.
- [x] 1l-1. Spec: R25, design §25, this phase. `sonnet` (R25)
- [x] 1l-2. `i18n.js`: chapter 01 title and body (`land.1.t`, `land.1.b`), the wall title echo, `fin.5` ghost, `fin.locked` removed. `haiku` (R25.1, R25.3.8) Done. The wall title keeps the owner's "Seven nights, thirty-five bots." (the echo was optional).
- [x] 1l-3. `bots.js`: finish 5 and its data, `LEGENDARY_FINISHES`, `isSummon`, `tierOf(recipe, serial)`, `traits` odds, `EYE_LEVELS`, `wallSerials` with serials passed to `tierOf`; `wall.js` passes the serial. `sonnet` (R25.2.3, R25.3) Done, not run. `wallSerials()` has a fourth rule (finish mix per column, design §25.4 and the header comment).
- [x] 1l-4. `workshop.js`: new eye mask and emission (mode 0 and mode 1, `uEyeBand`), glow finish, ghost finish, `FIN` entries and uniforms; `emotion.js` and the Zzz overlap fix. `sonnet` (R25.2, R25.3.2, R25.3.3, R25.5) Done, not run or seen. The ghost finish is a transparent variant of the bot shader (fresnel alpha and rim light, purple tint, eyes opaque), not the `ghostMat` ShaderMaterial, because the eyes have to keep glowing through it.
- [x] 1l-5. `build.js`: finish tab first and open first, keys follow, all six finishes pickable, `tierOf` with the serial in `updateSpec` and `botInfo`. `sonnet` (R25.3.1, R25.3.4) Done, not run.
- [x] 1l-6. `build.html`, `build.css`: the moonlit Halloween night (design §25.5), dark page tokens with light card scopes, phone and reduced-motion rules. `sonnet` (R25.4) Done, not seen.
- [x] 1l-7. `tests/props.test.mjs`: update the tier, finish and cut tests, add the summon-only legendary property and the `EYE_LEVELS` check; placeholders for the re-measured percentages. `sonnet` (R25.3.4, R25.3.6) Done. `RARE_COMMON_TOL` is back to 0.08 with the pre-ghost targets until 1l-9 measures them.
- [x] 1l-8. Bump `?v=` on every changed module import and loader, including the strings in `companion.js` and `companion-desk.js` (design §25.7). `haiku` (R25.6) Done (list in design §25.7).
- [x] 1l-9. Claude Code: `node --check`, `cd tests && npm test`, brand scan; measure the tier shares (stop and report if rare moved more than 6 points) and fill design §25.4, the `bots.js` comment and the test targets; browser pass: all six eye colours and three levels on all seven kinds awake and asleep; the six finishes on two kinds, glow in a dimmed lab, ghost with eyes; the lab night at 1280x800, 800 px and 375 px (contrast of header, status text and dock, no horizontal scroll, reduced motion, picker, claim card, dissect labels); one Zzz when sleepy; `programs +0 since load`; re-render the wall tiles (finishes changed the odds). `sonnet` Partly done (Claude Code, 2026-12-02): `node --check` clean, 77 tests pass (17b waits for the wall tiles to be re-rendered), brand scan clean. Tier shares measured: legendary 8.00 %, rare 46.24 %, common 45.76 % (rare +2.6 points, under the limit, rule unchanged; recorded in design §25.4 and the `bots.js` comment). Screen check at 1280x800, lab, pumpkin: eye colours clearly coloured, ghost and gold right, sky, moon, string lights and picker cards good. Found: glow blown out, the 3D stage still daytime, silhouettes hidden behind the floor (1l-10 to 1l-12). Still to check after those: the finish row on a second kind, the dimmed lab, 800 px and 375 px, reduced motion, the claim card and dissect labels, one Zzz, `programs +0 since load`, and the wall tiles re-render.
- [x] 1l-10. Glow finish: emission 0.3 modulated by the texture's luminance, mix 0.55 (R25.8, design 25.9). `workshop.js`. `sonnet` Done, not seen. Factor `0.25 + 0.75 * lum`, so the body's emission is at most 0.3 and the eyes (0.5 x level) stay above it.
- [x] 1l-11. Night stage in the live lab: `THEMES.lab` colours, black contact shadow, the stage-colour `pool` (R25.9). `workshop.js`. `sonnet` Done, not seen. The `pool` is created at load (lab only), is one of the `props`, and takes `STAGE[kind]` in `switchRig`.
- [x] 1l-12. Silhouettes above the floor: `.ground` band and a higher `.hills` (R25.10). `build.html`, `build.css`. `sonnet` Done, not seen.
- [x] 1l-13. Bump `?v=` (design §25.10), then Claude Code checks 1l-10 to 1l-12 on a screen at 1280x800 and 1440x900 (glow under bloom and in a dimmed lab, the stage, the houses above the floor), that thumbnails and the claim card did not change, and `programs +0 since load`. `haiku` then `sonnet` The bump is done. The screen check is for Claude Code and is still open.

Ghost Vision in the desktop pet (owner, 2026-12-02): R25.11 to R25.14, design §25.11. Authored without a shell; `node --check`, `cd tests && npm test` and the brand scan are for Claude Code.
- [x] 1l-14. Spec: R25.11 to R25.14, design §25.11, these tasks. `sonnet`
- [x] 1l-15. `companion-desk.js`: the `dkGhost` menu item, `setGhost`, `chooseTrick` and `trickReset` keep the user's state, persistence (`bol-ghost`, the `ghost` field of `pet`, `set({ghost})`). `sonnet` (R25.11 to R25.13)
- [x] 1l-16. Swift: `Settings.ghostVision`, `ghost` in the `pet` message and in `pushState`, the status menu item and `L10n`. `sonnet` (R25.13)
- [x] 1l-17. Bump `?v=` (`companion-desk.js` 6, `companion.js` 15, `companion.html`). `haiku`
- [x] 1l-18. Spec: R25.15 to R25.17, design §25.12 (what the code shows about the weak sparkle), these tasks. `sonnet`
- [x] 1l-19. `workshop.js`: `sparkle()` (12 star sprites made at load, burst, longer flash), bloom layer, `flashLen`. `sonnet` (R25.16) Not seen.
- [x] 1l-20. `companion-core.js`: `TRICK_ORDER`, `nextTrick`; test in `tests/props.test.mjs`. `companion-desk.js`: the fixed cycle (ghost first, ghost skipped while the user's Ghost Vision is on), the burst on every press, ghost 1.6 s. `sonnet` (R25.15, R25.16)
- [x] 1l-21. Bump `?v=` (design §25.12). `haiku`
- [ ] 1l-22. Claude Code: `node --check`, `cd tests && npm test`, brand scan; in `companion.html?desk=1&mock=1` (and the app) press Trick five times: ghost, spark, spin, glow, startle, with a burst each time and on a light and a dark desktop; check the burst size and spread, reduced motion (no burst), `programs +0 since load` (`?perf=1` in the lab), and that the lab's Surprise-me flash still lasts 0.4 s. `sonnet`

Follow-ups from Claude Code's screen check (`companion.html?desk=1&mock=1`, 400x520, 2026-12-02): tests 79 pass, the order works; three visual problems (R25.18 to R25.20, design §25.13).
- [x] 1l-23. Flash sprite: the sparkle's flash is a head-sized glow (alpha at most 0.5), not the 1.6-unit disc. `workshop.js` (`setFlash`, `flashScale`, `flashAlpha`, `flashHead`). `sonnet` Not seen.
- [x] 1l-24. White-out: the sparkle's key and exposure pop are mild (0.3 and 0.08 instead of 1.2 and 0.35); the lab's `pulse()` keeps its numbers. `workshop.js`. `sonnet` Not seen.
- [x] 1l-25. Glints: a crisp four-point sparkle texture (128 px, thin needles and a small core), 0.04 to 0.08 bot heights, quick pop and twinkle, HDR 1.5. `workshop.js`. `sonnet` Not seen.
- [x] 1l-26. Bump `?v=` (`workshop.js` 27, `companion.js` 17, `build.js` 24, `landing.js` 22, `embed.js` 23, `tools/wall/render.html`). `haiku`
- [ ] 1l-27. Claude Code: look again at the five presses on a light and a dark desktop (no disc, the bot readable at the peak, stars not blobs) and at the lab's Surprise-me flash. `sonnet`
- [x] 1l-28. Sparkle flash behind the head: in `flashHead` mode the glow sits behind the head (z offset `-max(0.15, head depth x 0.7)`), so the head occludes it (the flash sprite keeps `depthTest`), 1.9x the head size, alpha 0.3, colour 1 (no HDR push); `pulse()` and the lab are unchanged. Cause (Claude Code, read from the code): the head-centred glow was `+0.1` in front of the head, 1.5x its size, alpha 0.5, HDR 1.2 and on the bloom layer, so it painted a white blob with a pink halo over the face about 150 ms after the spark press. `workshop.js` 28 (importers `companion.js` 18, `build.js` 25, `landing.js` 23, `embed.js` 24, `tools/wall/render.html`). `sonnet` Not seen.
- [x] 1l-29. Ghost Vision and the head halo: the head-mode flash sprite is not drawn (opacity 0) while `xr` or `xrGoal` is above 0.05 or the ghost finish (5) is active, so it no longer shows through the translucent shell as a flat disc on the forehead on the first (ghost) press; the star glints stay. `workshop.js` 29 (importers `companion.js` 19, `build.js` 26, `landing.js` 24, `embed.js` 25, `tools/wall/render.html`). `sonnet` Not seen.

## Phase 1m: landing legibility (2026-12-02)

Spec: R26, design §26. Found in Claude Code's browser pass of 1k-7. The code was authored without a shell or a browser; Claude Code runs the checks (1m-6). The landing and the header only; the desktop pet files change by one `?v=` string.
- [x] 1m-1. Spec: R26, design §26, this phase. `sonnet` (R26)
- [x] 1m-2. Header link never wraps: `land.ctaTop` (zh 實驗室, en The lab) in `i18n.js` and in the header link of `index.html`; `.top-link` nowrap and no shrink; tighter header at 400 px and under (`landing.css`). `sonnet` (R26.1) Not seen.
- [x] 1m-3. Copy over the floor, wider than 760 px: a blurred local scrim behind every `.chap .copy` (the hero included), a light text shadow on `.ch-body`, `.sub` and `.rows li`, lighter inactive rows and `.sp-kind` (`landing.css`). `sonnet` (R26.2) Not seen.
- [x] 1m-4. Test: property 21 (`land.ctaTop` exists, en at most 8 characters, zh at most 4) at the end of `tests/props.test.mjs`. `haiku` (R26.3)
- [x] 1m-5. Bump `?v=`: `landing.css` 7; `i18n.js` 22 in its nine importers (design §26.4). `haiku` (R26.4)
- [x] 1m-6. Claude Code: `node --check` on every changed `.js`, `cd tests && npm test`, `node scripts/brand-scan.mjs`; browser check of the header at 360 and 375 px in zh and en (one line, no horizontal overflow, link visible), and of chapter 01 and the hero at 1280x800 and 1440x900 (copy readable where it crosses the floor disc: body about 4.5:1, inactive rows about 3:1; the scrim looks like a soft shadow, not a card). Tune the scrim strength (0.7) and the blur (24 px) if needed. `sonnet` (Claude Code, 2026-12-02 14:13: node --check clean, tests 80/80, brand scan clean, header one line at 360 and 375 px, chapter 01 and the hero readable at 1280x800 and 1440x900. The version cascade in 1m-7 was done afterwards; Claude Code re-checks it and ticks this task.) Claude Code, 2026-12-02: node --check clean, tests 80/80, brand scan clean; header one line with no page overflow at 360 and 375 px in zh and en; hero and chapter 01 readable at 1280x800 and 1440x900; after the cascade a plain reload loads one i18n.js on the landing, the lab and companion.html?desk=1.
- [x] 1m-7. Version cascade (found in the re-check: the header read "LAND.CTATOP" because a cached `landing.js?v=24` imported `i18n.js?v=21`; a partly cached page could load two i18n copies). Every importer of a changed module gets the new string (design §26.4): `workshop.js` 30 in `landing.js`, `build.js`, `embed.js`, `companion.js` and `tools/wall/render.html`; `companion-desk.js` 8 in `companion.js`; `build.js` 27 in `build.html`; `companion.js` 20 in `companion.html`; `embed.js` 26 in `embed.html`; `landing.js` 25 and `wall.js` 5 in `index.html`; `robot.js` 44 in `play.html` and `bt4.html`; `verify.js` 15 in `verify.html`. Checked by grep: no old string remains under `public/` or `tools/wall/`. `.claude/handoff/tune/index.html` still imports `workshop.js?v=22` (not deployed, not used by the site; left as it is). `haiku` (R26.4)

## Phase 1n: eye intensity, embed copy button (2026-12-02)

Spec: R27, design §27. From the owner's test of 2026-12-02. The code was authored without a shell or a browser; Claude Code runs the checks (1n-8).
- [x] 1n-1. Spec: R27, design §27, this phase. `sonnet` (R27)
- [x] 1n-2. Eye intensity: `eyeLevelGain` in `bots.js`; `uEyeA` and `uEyeE` shared uniforms, shader use and `setRecipe` write in `workshop.js` (design §27.1). `sonnet` (R27.1) Not seen.
- [x] 1n-3. Embed field: input and copy button in one row, hint line, `flashEmbedCopy` and the click handler (`build.html`, `build.css`, `build.js`). `sonnet` (R27.2) Not seen.
- [x] 1n-4. Copy: `claim.copy`, `claim.embedCopyAria`, `claim.embedHint` in zh and en (`i18n.js`). `haiku` (R27.2)
- [x] 1n-5. Tests at the end of `tests/props.test.mjs`: `eyeLevelGain`, claim copy keys. `haiku` (R27.3)
- [x] 1n-6. Full version cascade (design §27.4). Checked by grep afterwards: every `?v=` in `public/` and `tools/wall/` matches the table. `haiku` (R27.4)
- [x] 1n-7. Bookkeeping: 1m-6 ticked with Claude Code's note. `haiku`
- [ ] 1n-8. Claude Code: `node --check`, `cd tests && npm test`, `node scripts/brand-scan.mjs`; in the lab with `?perf=1`: Soft, Normal and Bright on all six finishes, on a mode 0 kind (pumpkin) and a mode 1 kind (ghost or skeleton), awake and asleep: Soft clearly dimmer, Bright clearly brighter, Normal as before; `programs +0 since load`; Ghost Vision unchanged; re-render the wall tiles whose recipe has Soft or Bright eyes; the claim screen's embed row at 1280 and 375 px in zh and en (button visible, no overflow, "Copied" for 1.5 s, the hint wraps); the landing hero eyes and the desktop pet still look right. Tune the two constants in `eyeLevelGain` if a finish still shows no difference. `sonnet`

## Phase 1o: pet glow box, embed page, one claim action (2026-12-02)

Spec: R28, design §28. From the owner's test of the desktop pet and the claim screen, and a bug Claude Code found on the embed page. The code was authored without a shell or a browser; Claude Code runs the checks (1o-10).
- [x] 1o-1. Spec: R28, design §28, this phase. `sonnet` (R28)
- [x] 1o-2. Pet glow box: a last composer pass behind `opts.desk` (`workshop.js`), `deskMask`, `DESK_FEATHER_PX`, `DESK_CUT` (`companion-core.js`), `companion.js` passes `desk` in desk mode (design §28.1). `sonnet` (R28.1) Not seen.
- [x] 1o-3. Embed page: `renderNow(snap)` in `workshop.js`; `embed.js` draws its own first frame and redraws on timers, `visibilitychange` and `resize` (design §28.2). `sonnet` (R28.2) Not seen.
- [x] 1o-4. Claim screen: `.claim-primary`, the closed `<details class="claim-more">`, the delegated click handler, Mac button and miss timer, focus (`build.html`, `build.js`). `sonnet` (R28.3) Not seen.
- [x] 1o-5. Claim screen styles: the big button, the details summary, the phone's pinned bar on `.claim-primary` (`build.css`). `sonnet` (R28.3) Not seen.
- [x] 1o-6. Copy: `desk.hint` (new text, no README), `desk.get`, `desk.miss`, `claim.more` in zh and en (`i18n.js`); `MAC_APP_URL = null` in `companion-core.js`. `haiku` (R28.3)
- [x] 1o-7. Tests at the end of `tests/props.test.mjs`: `deskMask`, the claim copy. `haiku` (R28.4)
- [x] 1o-8. Full version cascade (design §28.5). Checked by grep: every `?v=` in `public/` and `tools/wall/` matches the table. `haiku` (R28.5)
- [x] 1o-9. Bookkeeping: none this round. `haiku`
- [x] 1o-9a. Round R28b (A2), pet box on a real GPU: desk bloom radius 0 and black tint for levels 3 and 4, bloom at CSS-px size, the linear soft knee in the mix pass behind `uDesk`/`uKnee` (`workshop.js`); `DESK_KNEE`, `deskKnee` (`companion-core.js`); `companion.js` passes `knee` (design §28.7). `sonnet` (R28.8) Authored without a shell or a browser; the numbers behind it were measured by Claude Code. Not seen.
- [x] 1o-9b. Round R28b (B2), embed margin: pure `fitFrame` and `EMBED_MARGIN` (`companion-core.js`); `wornFit` returns `box`; the embed branch in `placeCamera`; `switchRig` clears `fit.box` (`workshop.js`) (design §28.8). `sonnet` (R28.9) Not seen.
- [x] 1o-9c. Round R28b (C2), claim at 375 px: `setTopInset`, the `claimM` branch with a view offset, `STEP_Z`, `claim()` marks the camera dirty (`workshop.js`); `applyInsets` passes the top bar's bottom (`build.js`) (design §28.9). `sonnet` (R28.10) Not seen.
- [x] 1o-9d. Round R28b spec: R28.8 to R28.12, design §28.7 to §28.12, this list. `sonnet` (R28.8 to R28.12)
- [x] 1o-9e. Round R28b tests at the very end of `tests/props.test.mjs`: `deskKnee`, the desk bloom source checks, `fitFrame`, the embed and claim source checks (design §28.10). `sonnet` (R28.11)
- [x] 1o-9f. Round R28b version cascade (design §28.11): `companion-core` 7, `workshop` 33, `companion-desk` 11, `build` 30, `companion` 23, `embed` 29, `landing` 28, and the HTML files and `tools/wall/render.html`. `sonnet` (R28.11) Checked by grep.
- [x] 1o-9g. Round R28c (B3), embed with nothing worn, found in Claude Code's real-GPU check of R28b: `switchRig` sets the bare box instead of clearing `fit.box`; the embed branch of `placeCamera` falls back to `R.bareBox`; `debugInfo().fitBox` (`workshop.js`) (design §28.13); a source-level wiring test at the end of `tests/props.test.mjs` and the R28.9 wiring test updated; version cascade (design §28.14): `workshop` 34, `build` 31, `companion` 24, `embed` 30, `landing` 29, and the HTML files and `tools/wall/render.html`. `sonnet` (R28.13) Not seen. The cause was not confirmed by reading (see §28.13); Claude Code reads `ws.debugInfo().fitBox` on the bare embed.
- [x] 1o-9h. Round R28c (D2), no code: two absolute local paths with the owner's user name removed from `.kiro/specs/haunted-bt4/run1-diagnosis.md` (line 3) and `.kiro/steering/codebase.md` (line 19), each rewritten as "the owner's pre-Kiro project folder"; a search of all of `.kiro/` for `/Users/`, `/home/`, `C:\Users` and `file:///` found no other. `haiku`
- [ ] 1o-10. Claude Code: `node --check`, `cd tests && npm test`, `node scripts/brand-scan.mjs`; (A) the desk page `companion.html?b=hCAABg&desk=1&mock=1&size=l` over a solid #3a2466 and over a light background: corners and edges equal the background exactly, the halo fades inside the canvas, also during a Trick press, at night and with Ghost Vision on; (B) `embed.html` at 320x400 and 1280x800 with two kinds, with and without `?c=`: the whole bot with what it wears, centred, awake, eyes following the cursor, in a visible and in a background tab; (C) the claim screen as macOS and with the platform forced non-Mac, in zh and en, at 1280 and 375 px: one big button with focus, the closed details with every other action, the embed row, the miss line after 1.5 s when no app opens (and not when the real app opens), no horizontal overflow, the primary button reachable on the phone sheet; `?perf=1` in the lab: `programs +0 since load`. Tune `DESK_FEATHER_PX` and `DESK_CUT` if the halo is clipped. Round R28b adds: (A2) the awake desk pet on a real GPU at device pixel ratio 2 over #3a2466 (and 1 if possible): every pixel 20 CSS px or more inside each canvas edge and more than about 40 px from the bot within 3/255 of the background in every channel, the halo next to the head still visible, with night glow, eye level Bright, glow finish (2), ghost finish (5), the Trick flash and sizes s, m, l; `programs +0 since load`; tune `DESK_KNEE`, level 2's tint if needed; (B2) the embed at 320x400, 300x300, 400x320 and 1280x800 (`?c=gdUzAw` and no code): hat, staff, held item and feet inside the frame with at least 6% of the frame on every side; (C2) the claim screen at 375x812 right after it opens (sheet not scrolled): the whole bot with the wizard hat below the top bar, no overlap with the back row, the step label or the reaction chips, and the wide claim layout unchanged. `sonnet`
