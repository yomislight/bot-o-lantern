---
inclusion: fileMatch
fileMatchPattern: "{public/models/parts/**,tools/asset-pipeline/split_bot.py,tools/asset-pipeline/source/**,tools/wall/**,public/workshop.js,public/bots.js,public/wall.js}"
---

# Bot part rules

From `.kiro/specs/bot-workshop/design.md` §2 and §3.

- One GLB per kind, in weekday order: `public/models/parts/pumpkin.glb`, `ghost.glb`, `bat.glb`, `mummy.glb`, `cat.glb`, `skeleton.glb`, `zombie.glb` (7 kinds, R22). Each under 4 MB, Draco compressed, aim about 2 MB. Kinds load on demand (`ensureKind`), so size matters per file, not in total. Do not re-export without stating the expected node list.
- Required nodes per kind: `part_head`, `part_body`. Optional: `part_arm_L`, `part_arm_R` (only if the arms are separate islands), `part_held`.
- Sockets are empties: `socket_head` and `socket_back` on the body, `socket_hand_R` and `socket_hand_L` on the body or arm, `sock_hat` and `sock_eyes` on the head. Read them by name, never by index.
- Extras on each node: `kind` (pumpkin, ghost, bat, mummy, cat, skeleton, zombie) and `slot` (head, body, arm_L, arm_R, held). Held items also carry `userData.socket`.
- Each body stores `neckScale` and each head stores `baseScale`. `assemble` uses them to fit a head to any body. Do not hand-tune a single pair.
- Tint: keep the base texture near white or grey. Main colour multiplies it through `tint_main`. Eyes use `tint_eye`, an emissive mesh or mask.
- Parts carry `userData.order` for the pop-up reveal. No teardown offsets.
- Hats and held items are primitives or small separate meshes, never baked into the head.
- No brand names in node or material names.
- Check every kind in the 3×3 head/body grid before calling a part done.

## Seven kinds (2026-12-01 night, R22)
- Order is fixed and is the weekday order, Monday to Sunday: `KINDS = ['pumpkin', 'ghost', 'bat', 'mummy', 'cat', 'skeleton', 'zombie']`. Never reorder it: the index is stored in the build code and the serial's trait draw.
- The four new kinds follow the same node and socket contract as the first three. `split_bot.py` takes the kind name as its fourth argument and rejects anything outside the seven. Sources: `tools/asset-pipeline/source/<kind>_jelly_concept.png` and `<kind>_jelly_trellis.glb`.
- Baked looks stay (no recolouring): mummy cream bandages with one glowing orange eye and a glowing orange chest core; cat glossy black with glowing green eyes, golden collar ring and a baked curly tail (no wings); skeleton glossy white skull with glowing blue sockets and a cyan heart; zombie lime head with stitches, one glowing purple eye, glowing yellow chest core.
- `EYE_MODE` (0 bright texels glow, 1 dark texels glow) and `ANCHOR_K.faceY` need an entry per kind. New kinds start from estimates (mummy 1, cat 0, skeleton 1, zombie 1) and are tuned on screenshots.
- Kinds load lazily (`createWorkshop({ kinds })`, `ensureKind(i)`). A page loads only the kinds it shows. Companion, embed and overlay load one. Compile a kind when it arrives so `programs +0 since load` holds.
- Bot wall: tile images are rendered from the live workshop by `tools/wall/render.html` (dev only) into `public/img/wall/<serial>.webp` and `public/img/kind/<kind>.webp`. A change to `traits`, `tierOf`, a wardrobe list or a costume makes them stale: re-render.
