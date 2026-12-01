# Requirements: Bot-o-Lantern (v1)

Deadline: 2026-12-04 07:00 JST. Pitch: "Give your AI bot a body."
Supersedes `.kiro/specs/haunted-bt4/` (carry-overs in R12).

Glossary: **Part** = named GLB node. **Socket** = empty where a part attaches. **Recipe** = the choices that define one bot. **Build code** = compact URL encoding of a recipe. **Serial** = number 0..9999 shown as `Bot-o-Lantern #0042`; it maps deterministically to a recipe. **Trait** = one recipe field. **Tier** = common / rare / legendary.

Users: people who publish AI bots (bot marketplaces, chat-app bots, support bots), indie devs, small brands and streamers who need a distinctive mascot but cannot do 3D.

## R1 Part library
1. Source art SHALL be image-to-3D bots (pumpkin, ghost, bat), split by `tools/asset-pipeline/split_bot.py` into `part_head` (with hat socket), `part_body` (with legs), `part_arm_L` and `part_arm_R` only if the arms are separate islands, and held items. Sockets: `sock_head`, `sock_hat`, `sock_eyes`, `sock_hand`, plus arm sockets where arms are separate.
2. Heads, bodies and held items SHALL be swappable across kinds. The witch hat SHALL be an optional accessory.
3. Eye-glow colour SHALL be recoloured in the browser (named tintable material). The characters' main colour SHALL NOT be recoloured: every character keeps its original texture, so there is no palette tint (2026-12-01, see R19.5).
4. Legendary finishes SHALL be shader variants: golden (pumpkin), holographic (ghost), glow-in-the-dark (bat).
5. Parts SHALL ship in `public/models/` GLBs totalling under 4 MB (Draco, one shared texture atlas per kind allowed).
6. All characters SHALL be original. Style: chunky clay/vinyl toy, big head, stubby limbs, big eyes, soft matte.

## R2 Assembly table (step 1)
1. WHEN the page loads, THE SYSTEM SHALL show a lab table with a default bot.
2. WHEN the user picks a costume, a wardrobe item, an eye colour, a finish or an expression, THE SYSTEM SHALL update the preview within 200 ms, attaching a newly worn item with a stitch animation (R19).
3. THE SYSTEM SHALL attach any wardrobe item through the character's own anchors without manual adjustment.
4. THE SYSTEM SHALL offer three costumes per character, a wardrobe slot list per character as defined in R19.2, at least 6 eye glow colours and 4 expressions from the Pumpkin Night family.
5. Ghost Vision (x-ray) and lighting presets SHALL remain available. Teardown is dropped.
6. Controls SHALL be reachable by touch and keyboard at 375 px width.

## R3 Power on = Generate (step 2)
1. WHEN the user pulls the lever (click, drag or keyboard Enter/Space), THE SYSTEM SHALL play lightning, then wake the bot: eyes light and follow the cursor (or a slow idle look on touch).
2. The lever SHALL be the only Generate action. It SHALL work in two modes: **Build** (current recipe) and **Random summon** (random serial).
3. WHEN a summon rolls a legendary trait, THE SYSTEM SHALL play a distinct reveal (longer strike, finish shader shown).
4. WHEN Build mode is used, THE SYSTEM SHALL assign the next free serial for this browser and store it in `localStorage`.

## R4 Claim (step 3)
1. THE bot SHALL step out showing serial, name, tagline, tier and trait list.
2. Name and tagline SHALL be deterministic from the recipe and language (local generator). No free text goes to AI.
3. THE SYSTEM SHALL offer MVP downloads: transparent PNG avatar at 512 and 1024 px; landscape cover card PNG with name, tagline, serial, tier and traits.
4. THE SYSTEM SHALL offer a share link (`#s=<serial>` or `#c=<build code>`) and a one-line embed snippet (`<iframe>` of `embed.html`, which shows the live 3D bot).
5. IF a link or code is malformed or out of range, THEN THE SYSTEM SHALL use the default recipe and SHALL NOT throw.
6. THE share view SHALL show the bot with its card and a "Make your own" CTA, and set page title and description from the bot name.
7. WHEN the bot steps out on the claim screen, its head SHALL pop up and settle (about 1 s, one small overshoot). Reduced motion: snap to the end state.

## R5 Traits, serial and rarity
1. FOR ALL serials 0..9999, `traits(serial)` SHALL be deterministic (seeded PRNG, no `Math.random`).
2. Each trait value SHALL have a tier. Bot tier = highest tier among its traits.
3. Over many serials, tier frequencies SHALL stay within tolerance of the target weights (design §5).
4. FOR ALL valid recipes, `decode(encode(r))` SHALL equal r. Build code SHALL be at most 24 characters.
5. Tier SHALL be shown on the card and on the claim screen.
6. THE product SHALL have no accounts, payments, trading or ownership claims. Serials are display identifiers only.

## R6 Embed
1. `embed.html?s=` or `?c=` SHALL render only the live bot (transparent or dark background), idle look-at-cursor, no controls, under 1 s to first frame on cached assets.

## R7 i18n
1. All UI strings SHALL exist in `zh` and `en`; key sets SHALL be identical.
2. Dynamic copy SHALL re-render on `langchange`.

## R8 Accessibility and motion
1. WHEN `prefers-reduced-motion: reduce` is set, THE SYSTEM SHALL skip lightning flash, stitch tween, idle sway, fog drift, head pop-up tween and emotion body motion (jump to end state). Emotions SHALL still change, shown only as glow, colour and icon changes (R17.6). The lever SHALL still work.
2. Canvas stage SHALL have `aria-label`; state changes SHALL use a live region; all controls SHALL show a focus ring.

## R9 Performance
1. 30 fps or better on a mid-range phone. Rendering SHALL pause while the tab is hidden.
2. Hover SHALL NOT raycast high-poly meshes per move.

## R10 Visual
1. Palette SHALL remain Pumpkin Night (`#120a1c`, `#ff7a1a`, `#7d3cff`, `#8cff3a`, `#f4e3b0`).
2. Every spooky element SHALL be a functional step: lab table = pick, lever and lightning = generate, bot stepping out = claim. Fog and moon stay only if they frame the bot.

## R11 Brand and provenance
1. No third-party brand names in the repository or site, except in PROVENANCE.md where honesty requires them. Style references in words only.
2. Bots are free display avatars: no accounts, payments, ownership or trading features, and no crypto vocabulary anywhere in the repo or site (brand-scan word list covers it).
3. PROVENANCE.md SHALL be extended only. Image-to-3D source bots and AI-assisted work get dated entries.

## R12 Kiro usage and carry-overs
1. README SHALL document spec, steering, hooks (JS syntax on save, brand scan), Blender MCP, `blender-3d` agent, property tests.
2. Property tests SHALL cover: serial to traits determinism, rarity distribution within tolerance, build-code round-trip, i18n key parity.
3. Carry over: Ghost Vision, lighting presets, reduced motion, i18n zh/en. BT-4 story page MAY stay as a legacy page at no extra cost.
4. Property tests SHALL also cover: speech line key parity (R18.2) and the emotion state machine returning to idle (R17.7).

## R13 Cleanup
`window.__bot` SHALL be removed; `market.js` SHALL be deleted.

## R14 Desktop companion (Take it home)
1. WHEN the user clicks "Take it home" on the claim screen, THE SYSTEM SHALL open the bot in a Document Picture-in-Picture window (always on top) from that same click, on Chrome and Edge.
2. THE companion SHALL blink at random 3–5 s intervals, turn its eyes toward the pointer while the pointer is inside its window, and doze (eyes mostly closed, no sway) after 60 s without pointer or key input.
3. WHILE the local time is between 20:00 and 05:59, THE companion SHALL raise eye glow.
4. IF Document Picture-in-Picture is unavailable, THEN THE SYSTEM SHALL open `companion.html` as a pop-up with the same behaviour and a one-line note that it stays on top only in supported browsers.
5. Stretch: pomodoro timer, 25 min work and 5 min break, started by the user. At the end of a session the bot shows a visible nudge. No notifications permission is requested.

## R15 Stream mascot
1. `overlay.html?b=<build code>` SHALL render the bot on a fully transparent background, with no floor, fog, moon, veil or controls.
2. THE overlay SHALL accept `size` in px, clamped to 120–800, default 320.
3. THE bot SHALL bob gently at all times.
4. WHEN the user turns on mic reaction (off by default, enabled by a click), THE SYSTEM SHALL read the microphone level with a WebAudio analyser and drive the mouth and eye glow.
5. IF the microphone is off or denied, THEN THE overlay SHALL keep bobbing and SHALL NOT show an error. Turning mic reaction off SHALL stop the audio track.

## R16 Authenticity check
1. Each bot SHALL print a check code on its cover card: 8 characters from the base32 alphabet (A–Z, 2–7). WHEN the signing API is unreachable (offline, `file://`), THE card SHALL omit the code and the claim screen SHALL show a small note.
2. THE check code SHALL be the first 8 base32 characters of HMAC-SHA-256 (WebCrypto) over a canonical string of the serial and every trait field in fixed order, keyed by a server-side secret (`env.SIGN_SECRET`). `POST /api/sign {serial, code}` returns `{check}`; `GET /api/verify?s=&b=&c=` returns `{ok}`. (Changed 2026-11-30 from a public SHA-256 salt.)
3. FOR ALL valid recipes, the same input SHALL give the same code, and a change to any single trait field SHALL change the code (property test, with a test secret).
4. `verify.html?s=<serial>&b=<build code>&c=<code>` SHALL show "Authentic" when the server recomputation matches and "Not matching" otherwise (`b` is optional for pure summons). Malformed input SHALL show "Not matching" and SHALL NOT throw. WHEN the API is unreachable, THE page SHALL say it cannot check right now.
5. THE check code SHALL NOT be described as proof of ownership or origin. It catches typos and edited copies. The signing endpoint is open, so anyone can obtain a valid code for any recipe through this site; the code shows the pair was not altered after signing, not who made it.

## R17 Emotion system (shared by builder preview, companion, overlay, embed)
1. THE system SHALL have these states: `idle` (breathe, blink, eyes follow cursor), `thinking` (head tilt, slow sway, `...` and `?` above head), `happy` (hop, nod, brighter eyes, hearts or candy particles), `sad` (head down, body shrinks, dim eyes, small rain cloud), `sleepy` (head droops, `Zzz`), `startled` (jump and shake, eye flash), `celebrate` (spin, purple smoke, small lightning).
2. Motion SHALL be procedural on the head, body and arm nodes, plus an eye-glow overlay and sprite particles. No rigging, no new runtime dependency.
3. Triggers: idle timer, local night (20:00–05:59), click, pomodoro events (companion), legendary summon, mic spikes (overlay only, R15.4).
4. THE emotion module SHALL be one pure state machine with `setEmotion(name)` and `tick(dt)`, used by all four surfaces.
5. Emotions SHALL be transient unless the trigger is a continuing state (`sleepy` from idle timer, `sad` while a pomodoro break is pending). Any state SHALL return to `idle` within 12 s without input.
6. WHEN reduced motion is set, body and head motion SHALL be replaced by glow, colour and icon changes. Particles are off.
7. Property test: from every state, with no input, the machine reaches `idle` within 12 s of simulated time.

## R18 Speech bubbles
1. WHEN the user clicks the bot, THE SYSTEM SHALL show a speech bubble with one line matching the bot's personality and current context (time of day, emotion, recent action).
2. Categories: `encourage`, `comfort`, `remind` (water, stretch, rest), `joke` (Halloween). Each category SHALL have at least 12 original lines in zh and in en, stored in `i18n.js`. Keys SHALL exist in both languages.
3. OPTIONAL: Workers AI generates extra lines from the bot persona (S1). Output is length-capped and plain. On timeout or error, the local library is used. No error is shown.
4. Bubble text SHALL re-render on `langchange`, and the bubble SHALL be announced via the live region.

## R19 Wardrobe (2026-12-01, replaces the palette)
Glossary: **Slot** = one of head, face, neck, hand, back. **Item** = a prop worn in a slot. **Wardrobe** = the per-kind list of items for each slot. **Costume** = a named, fixed set of items for one kind.
1. THE recipe SHALL be `{kind, eye, finish, head, face, neck, hand, back, mood}` (build code version 3, six characters). THE recipe SHALL NOT contain a colour or palette field.
2. EACH kind SHALL have its own wardrobe, themed to the character. Index 0 of every slot list is `none`. A slot whose list is only `none` SHALL be hidden in the UI. Catalogue: pumpkin head (crow, star charm), face (monocle), neck (neckerchief, bow tie), hand (broom, wand, cane), back (cape); ghost head (nightcap, halo, party hat, bow, witch hat), neck (scarf, bell collar, bow tie), hand (candle, balloon), back (angel wings), no face items; bat head (top hat, goggles), face (sunglasses), neck (vampire collar, flight scarf, bow tie), hand (tomato juice, flashlight, ice cream), no back items.
3. EACH kind SHALL have three named costumes (pumpkin: Scarecrow, Pumpkin Wizard, Pumpkin Gentleman; ghost: Pajama Ghost, Little Angel, Party Ghost; bat: Vampire Count, Night Pilot, Shy of the Sun). WHEN the user picks a costume, THE SYSTEM SHALL wear exactly that costume's items, set every other slot to `none`, and keep kind, eye, finish and mood. WHEN the worn items equal a costume exactly, THE SYSTEM SHALL show that costume as selected, and otherwise show "Mix your own".
4. WHEN the user picks an item in one slot, THE SYSTEM SHALL change only that slot. Picking `none` SHALL take the item off. Keyboard cycling of a slot SHALL stay inside the kind's own list.
5. THE SYSTEM SHALL NOT recolour or tint any character. Every character keeps its original texture. Items are procedural three.js clay-style props, except the witch hat (`public/models/acc/hat_witch.glb`). Eye glow and finish stay shader uniforms.
6. Props baked into the base meshes (pumpkin: witch hat and candy bucket in the right hand; ghost: lantern in the right hand; bat: wings and big ears) SHALL stay. Wardrobe slots SHALL work around them: the pumpkin's head slot decorates its baked hat and is labelled "Hat charm", the bat has no back slot, and the `hand` slot is the character's LEFT hand on all three kinds.
7. Items SHALL move with their part: head and face items with `part_head`, neck, hand and back items with `part_body`. WHEN the user dissects the bot, THE SYSTEM SHALL carry each item with its part and SHALL list each worn item in the dissect notes.
8. THE claim screen and cover card SHALL list the worn items by slot and, when the outfit is exactly a costume, its name. A serial SHALL roll its outfit deterministically: half of all serials get a whole costume, the rest a free mix of slots. Tier: legendary stays gold or holo finish; rare means a score of three or more, counting each worn item, the glow-in-the-dark finish and the brightest eye level (design §19.4).
9. THE wardrobe tabs (costume, hat, face, neck, hand, back) and every item chip SHALL be reachable by keyboard and by touch at 375 px width, with a visible focus ring. Tabs for hidden slots SHALL NOT be shown.
10. WHEN reduced motion is set, newly worn items SHALL snap into place without the stitch animation (R8.1).
11. ALL wardrobe copy (slot labels, item names, costume names, tab labels) SHALL exist in zh and en with identical key sets (R7), contain no exclamation marks and no third-party brand names.
12. Old build codes (versions 1 and 2) and old check codes SHALL stop working on purpose; THE SYSTEM SHALL open the default bot for them (R4.5).
13. Property tests SHALL cover: for every kind and costume, `applyCostume` gives a valid recipe and `costumeOf(applyCostume(r, c)) === c`, and every costume item exists in the kind's wardrobe (design property 9); every wardrobe item, costume and visible slot has zh and en copy (design property 10).

## R20 Judging polish (2026-12-01)
Seven small changes found in a review before judging. Design §20, tasks 1h-1 to 1h-7.
1. (A) THE claim screen SHALL show, above the action buttons and under the label "As your bot's face" (zh "當作你的 bot 頭像"), a generic chat-window preview: a round avatar taken from the same 2D snapshot canvas as the avatar PNG, the bot's name, a visitor bubble ("hi!") and one reply bubble from the bot's speech lines (R18.2) in the current language. THE preview SHALL NOT use any third-party name, logo or layout, SHALL NOT create a new WebGL program, SHALL re-render on `langchange`, and SHALL fit at 1280x800 and 375 px wide with the action buttons still reachable (the claim panel scrolls if needed).
2. (B) AT scroll 0 on the landing, THE pumpkin's eyes SHALL read as two lit eyes in the dark scene, with a slow breathing pulse (no pulse under `prefers-reduced-motion`). THE rest of the bot SHALL stay dark until the scroll lights it (landing story, task 15k).
3. (C) WHEN the lever is pulled (click, drag, Enter or Space) in the lab, THE page SHALL go dark: a full-page night overlay above the CSS background and below the UI SHALL fade in to about 75 % during the charge, flicker in sync with the lightning strike and fade out on wake. THE 3D canvas SHALL NOT be covered. Reduced motion: no flicker, a short fade in and out. Lab only.
4. (D) ON the landing, THE floating mood icons SHALL stay below the fixed header at every scroll position (checked at 1440x900 in chapter 03 and in the outro).
5. (E) THE landing SHALL NOT link to `bt4.html` or `play.html`, and SHALL NOT carry the `land.foot.legacy` strings. The two files stay in the repo.
6. (F) IN dissect mode at 1280x800, label cards SHALL stay clear of the POWER ON button and its hint line. THE mood icon SHALL sit above the tallest worn item (worn-fit box), not at a fixed height above the head.
7. (G) AT about 800 px wide, THE landing outro heading, eyebrow and call to action SHALL be readable over the 3D scene, as the other chapters are at that width.
8. No change in this requirement SHALL add a dependency, a font, a shader program after warm-up (`programs +0 since load`) or a third-party brand name.

## Stretch (in this order)
- S1 Persona prompt: Workers AI turns the bot's purpose (enum or short validated text, length-capped, plain output) into name, personality and a system-prompt snippet; 4 s timeout, local fallback, no error shown.
- S2 Wake-up clip: canvas `MediaRecorder` WebM of the wake sequence.
- S3 GLB download and phone AR.
- S4 D1 gallery wall with tier filter (honeypot, rate limit, `esc()` on output).

## Roadmap note (README only)
Halloween is the first costume pack.
