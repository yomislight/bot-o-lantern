# Requirements: Haunted Bot Workshop (v1)

Deadline: 2026-12-04 07:00 JST. Working name "Haunted Bot Workshop".
Supersedes `.kiro/specs/haunted-bt4/` (carry-overs listed in R12).

Glossary: **Part** = a named GLB node (head, body, accessory, eyes). **Socket** = an empty on a body or head where a part attaches. **Recipe** = the set of choices that defines one bot. **Code** = the compact URL encoding of a recipe.

## R1 Part library
1. The GLB `public/models/parts.glb` SHALL contain every part as a separate named node.
2. The GLB SHALL contain heads: pumpkin, ghost, bat.
3. The GLB SHALL contain bodies: round robot, floating ghost, small bat body.
4. The GLB SHALL contain accessories: witch hat, cape, candy bucket, scarf, bolts.
5. The GLB SHALL contain an eyes part whose colour can be changed at runtime.
6. Each body SHALL expose sockets (empties) named `sock_head`, `sock_hat`, `sock_back`, `sock_neck`, `sock_hand`, `sock_side`.
7. Each head SHALL expose a `sock_hat` socket and a `sock_eyes` socket.
8. The GLB SHALL use untextured clay/vinyl materials only (no image textures).
9. The GLB SHALL be smaller than 2 MB.
10. All characters SHALL be original designs. Style: big head, rounded body, stubby limbs, large eyes, matte soft materials.

## R2 Builder
1. WHEN the builder page loads, THE SYSTEM SHALL show a live 3D preview of a default bot.
2. WHEN the user selects a head, body, accessory, main colour, eye colour or expression, THE SYSTEM SHALL update the preview within 200 ms.
3. THE SYSTEM SHALL attach any head or accessory to any body through sockets without manual adjustment.
4. THE SYSTEM SHALL offer at least 6 main colours and 6 eye colours from the Pumpkin Night palette family.
5. THE SYSTEM SHALL offer at least 4 expressions (for example happy, sleepy, spooky, surprised).
6. WHEN the user turns on Ghost Vision, THE SYSTEM SHALL show the bot in x-ray.
7. WHEN the user turns on Teardown, THE SYSTEM SHALL float the parts apart, and WHEN turned off SHALL reassemble them.
8. THE SYSTEM SHALL support lighting presets (existing `LIGHTS` schema).
9. WHILE the viewport is 375 px wide or more, THE SYSTEM SHALL keep all builder controls reachable by touch and keyboard.

## R3 Generate
1. WHEN the user presses Generate, THE SYSTEM SHALL produce a bot deterministically from the recipe.
2. THE SYSTEM SHALL encode the recipe as a Code in the URL (hash or query) of at most 24 characters.
3. FOR ALL valid recipes, decode(encode(r)) SHALL equal r.
4. IF a Code is malformed or has out-of-range values, THEN THE SYSTEM SHALL fall back to the default recipe and SHALL NOT throw.
5. THE SYSTEM SHALL generate a name and a one-line personality from the recipe.
6. THE local name generator SHALL return the same name and line for the same recipe and language.
7. WHERE Cloudflare Workers AI is available, THE SYSTEM SHALL request a name and personality from `/api/name`.
8. IF the AI request fails, times out after 4 s, or the device is offline, THEN THE SYSTEM SHALL use the local generator and SHALL show no error.
9. THE `/api/name` endpoint SHALL accept only a valid recipe, limit output length, and return plain text (no HTML).
10. WHEN the user presses Download, THE SYSTEM SHALL save a PNG card (canvas) with the bot render, name, line and site name.

## R4 Share view
1. WHEN a user opens a URL containing a valid Code, THE SYSTEM SHALL show that bot with its name and line.
2. THE share view SHALL offer "Make your own", which opens the builder.
3. THE share view SHALL set page title and description from the bot name.

## R5 Gallery (stretch)
1. WHERE the gallery is enabled, WHEN the user chooses Publish, THE SYSTEM SHALL store the Code, name and line in D1.
2. THE gallery SHALL list the 24 most recent bots.
3. IF the honeypot field is filled, THEN THE SYSTEM SHALL discard the submission silently.
4. THE system SHALL rate-limit publishing per client.

## R6 i18n
1. All new UI strings SHALL exist in both `zh` and `en`.
2. THE key sets of `STR.zh` and `STR.en` SHALL be identical.
3. Dynamic copy SHALL re-render on `langchange`.

## R7 Accessibility and motion
1. WHEN `prefers-reduced-motion: reduce` is set, THE SYSTEM SHALL disable idle sway, fog drift, teardown animation (jump to end state) and heartbeat pulse.
2. THE canvas stage SHALL have an `aria-label`. Status changes SHALL use a live region.
3. All controls SHALL have a visible focus ring.

## R8 Performance
1. THE builder SHALL render at 30 fps or better on a mid-range phone.
2. THE system SHALL pause rendering WHILE the tab is hidden.
3. THE pointer hover SHALL NOT raycast per move over high-poly meshes.

## R9 Visual
1. THE palette SHALL remain Pumpkin Night (`#120a1c`, `#ff7a1a`, `#7d3cff`, `#8cff3a`, `#f4e3b0`).
2. Every spooky effect (fog, moon, heartbeat core) SHALL serve a function.

## R10 Brand and provenance
1. No third-party brand names SHALL appear in the repository or the deployed site, except in PROVENANCE.md where honesty requires them.
2. PROVENANCE.md SHALL be extended only, never rewritten.
3. THE reference style SHALL be described in words only, never by naming a site or product.

## R11 Kiro usage (documented in README)
1. THE repo SHALL include spec, steering, two hooks (JS syntax check on save; brand-name scan), Blender MCP use, a custom agent profile `blender-3d`, and fast-check property tests run with node.
2. Property tests SHALL cover: Code round-trip, name determinism, i18n key parity.

## R12 Carry-overs from haunted-bt4
Ghost Vision x-ray, lighting presets, heartbeat core (as a glow pulse on the bot), reduced motion, i18n zh/en SHALL be kept. The BT-4 story page MAY remain as a legacy "founder bot" page only if it needs no extra work.

## R13 Legacy cleanup
1. `window.__bot` debug hook SHALL be removed before submission.
2. `market.js` SHALL be deleted.
