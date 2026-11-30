# Tasks: Haunted Bot Workshop (v1)

Model tags: **haiku** = simple edit, **sonnet** = 3D/engine/logic. Deadline 2026-12-04 07:00 JST.

## Day 0 (Nov 30 night): setup
- [ ] 1. Update steering `product.md` (done in spec run) and add steering `parts.md` with node/socket/material rules from design §3. `haiku` (R10, R1)
- [ ] 2. Create `.kiro/agents/blender-3d.json` custom agent profile. `haiku` (R11)
- [ ] 3. Create hooks `js-syntax.json` and `brand-scan.json`, plus `scripts/brand-scan.mjs`. `haiku` (R11)
- [ ] 4. Blender: one test bot (body_robot + head_pumpkin + eyes) with clay material, render check of the cute look. `sonnet` (R1.10)

## Day 1 (Dec 1): part library
- [ ] 5. Blender: model 3 bodies with sockets. `sonnet` (R1.3, R1.6)
- [ ] 6. Blender: model 3 heads with `sock_hat`, `sock_eyes`. `sonnet` (R1.2, R1.7)
- [ ] 7. Blender: eyes set with lids. `sonnet` (R1.5)
- [ ] 8. Blender: 5 accessories with `userData.socket`, `fit`. `sonnet` (R1.4)
- [ ] 9. Blender: named materials, `order`/`off` extras, export Draco GLB, check size < 2 MB. `sonnet` (R1.8, R1.9)
- [ ] 10. Append the GLB generation to `PROVENANCE.md` (dated, extend only). `haiku` (R10.2)

## Day 2 (Dec 2): engine and builder
- [ ] 11. `recipe.js`: pack/unpack, `DEFAULT`, `decode` returns null on error. `sonnet` (R3.2–3.4)
- [ ] 12. `i18n.js`: add `build.*`, `name.*`, `card.*` keys in zh and en. `haiku` (R6)
- [ ] 13. `recipe.js`: `localName` seeded generator using i18n word lists. `sonnet` (R3.5, R3.6)
- [ ] 14. `tests/props.test.mjs` with fast-check (design §12), `node --test` passes. `sonnet` (R11.2)
- [ ] 15. Extract or copy lights, fog, moon, xray into `engine.js`. `sonnet` (R2.8, R12)
- [ ] 16. `workshop.js`: load GLB, `assemble(recipe)`, socket snapping, colour and eye tint. `sonnet` (R2.2, R2.3)
- [ ] 17. Expressions table and lid/eye pose. `sonnet` (R2.5)
- [ ] 18. `build.html` + CSS: stage, dock tabs, chips, buttons, aria and live region. `haiku` (R2.1, R2.9, R7.2)
- [ ] 19. Wire UI to recipe state, update URL hash on change. `sonnet` (R2.2, R3.2)
- [ ] 20. Ghost Vision toggle and Teardown (float apart / reassemble). `sonnet` (R2.6, R2.7)
- [ ] 21. Heartbeat glow and reduced-motion handling for all loops. `sonnet` (R7.1, R12)
- [ ] 22. Pause rendering on `visibilitychange`; click-only picking. `haiku` (R8.2, R8.3)

## Day 3 (Dec 3): generate, share, polish
- [ ] 23. Generate button: name + line display, localStorage cache. `sonnet` (R3.1, R3.5)
- [ ] 24. `functions/api/name.js` Workers AI with validation, caps; `AI` binding in `wrangler.toml`; client 4 s timeout and fallback. `sonnet` (R3.7–3.9)
- [ ] 25. Card PNG export and Download button. `sonnet` (R3.10)
- [ ] 26. Share view (hash with valid code), title/description, "Make your own" CTA. `sonnet` (R4)
- [ ] 27. Landing: change `index.html` hero to the workshop pitch with CTA to builder; move BT-4 story link to "founder bot" if cheap. `haiku` (R12)
- [ ] 28. Fix known copy issues: `foot.disc`, meta description, trading wording. `haiku` (R10.1)
- [ ] 29. Remove `window.__bot`, delete `market.js`, bump all `?v=`. `haiku` (R13)
- [ ] 30. Mobile check at 375 px, fps check, tune lighting for soft matte look. `sonnet` (R8.1, R2.9)
- [ ] 31. Stretch: D1 table, `functions/api/bots.js`, gallery section. `sonnet` (R5)

## Day 4 (Dec 4 before 07:00)
- [ ] 32. README "How Kiro was used" (spec, steering, hooks, MCP, agent, property tests). `haiku` (R11)
- [ ] 33. Run brand scan, `node --check`, `node --test`; fix findings. `haiku` (R10, R11)
- [ ] 34. Deploy to Cloudflare Pages, test a share link on a phone, record demo. `haiku`
- [ ] 35. Submit with a 1-line cut list noting anything dropped (gallery, scarf, bat head). `haiku`

## Cut order if late
Gallery (31) → `acc_scarf` → `head_bat` → AI naming (24, keep local) → legacy BT-4 link.
