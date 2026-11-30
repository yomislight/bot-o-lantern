# Requirements: Bot-o-Lantern (v1)

Deadline: 2026-12-04 07:00 JST. Pitch: "Give your AI bot a body."
Supersedes `.kiro/specs/haunted-bt4/` (carry-overs in R12).

Glossary: **Part** = named GLB node. **Socket** = empty where a part attaches. **Recipe** = the choices that define one bot. **Build code** = compact URL encoding of a recipe. **Serial** = number 0..9999 shown as `Bot-o-Lantern #0042`; it maps deterministically to a recipe. **Trait** = one recipe field. **Tier** = common / rare / legendary.

Users: people who publish AI bots (bot marketplaces, chat-app bots, support bots), indie devs, small brands and streamers who need a distinctive mascot but cannot do 3D.

## R1 Part library
1. Source art SHALL be image-to-3D bots (pumpkin, ghost, bat), split by `tools/asset-pipeline/split_bot.py` into `part_head`, `part_body`, `part_arm_L`, `part_arm_R`, `part_leg_L`, `part_leg_R`, each with sockets (head, arms, legs, `sock_hat`, `sock_hand`, `sock_eyes`).
2. Heads, bodies and held items SHALL be swappable across kinds. The witch hat SHALL be an optional accessory.
3. Main colour and eye-glow colour SHALL be recoloured in the browser (named tintable materials).
4. Legendary finishes SHALL be shader variants: golden (pumpkin), holographic (ghost), glow-in-the-dark (bat).
5. Parts SHALL ship in `public/models/` GLBs totalling under 4 MB (Draco, one shared texture atlas per kind allowed).
6. All characters SHALL be original. Style: chunky clay/vinyl toy, big head, stubby limbs, big eyes, soft matte.

## R2 Assembly table (step 1)
1. WHEN the page loads, THE SYSTEM SHALL show a lab table with a default bot.
2. WHEN the user picks a head, body, held item, main colour, eye colour or expression, THE SYSTEM SHALL update the preview within 200 ms, attaching the part with a stitch animation.
3. THE SYSTEM SHALL attach any head, body or item through sockets without manual adjustment.
4. THE SYSTEM SHALL offer at least 6 main colours, 6 eye colours and 4 expressions from the Pumpkin Night family.
5. Ghost Vision (x-ray), Teardown and lighting presets SHALL remain available.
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
1. WHEN `prefers-reduced-motion: reduce` is set, THE SYSTEM SHALL skip lightning flash, stitch tween, idle sway, fog drift and teardown tween (jump to end state). The lever SHALL still work.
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
1. Each bot SHALL print a check code on its cover card: 6 characters from the base32 alphabet (A–Z, 2–7).
2. THE check code SHALL be the first 6 base32 characters of SHA-256 over a canonical string of the serial and every trait field in fixed order, prefixed by a site salt.
3. FOR ALL valid recipes, the same input SHALL give the same code, and a change to any single trait field SHALL change the code (property test).
4. `verify.html?s=<serial>&c=<code>` SHALL show "Authentic" when the recomputed code matches and "Not matching" otherwise. `verify.html?b=<build code>` SHALL accept a build code in place of `s`. Malformed input SHALL show "Not matching" and SHALL NOT throw.
5. THE check code SHALL NOT be described as proof of ownership or origin. It catches typos and edited copies; the salt is public, so anyone who can run the page can make a valid code.

## Stretch (in this order)
- S1 Persona prompt: Workers AI turns the bot's purpose (enum or short validated text, length-capped, plain output) into name, personality and a system-prompt snippet; 4 s timeout, local fallback, no error shown.
- S2 Wake-up clip: canvas `MediaRecorder` WebM of the wake sequence.
- S3 GLB download and phone AR.
- S4 D1 gallery wall with tier filter (honeypot, rate limit, `esc()` on output).

## Roadmap note (README only)
Halloween is the first costume pack.
