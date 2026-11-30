---
inclusion: fileMatch
fileMatchPattern: "{public/models/parts/**,tools/asset-pipeline/split_bot.py,public/workshop.js,public/bots.js}"
---

# Bot part rules

From `.kiro/specs/bot-workshop/design.md` §2 and §3.

- One GLB per kind: `public/models/parts/pumpkin.glb`, `ghost.glb`, `bat.glb`. Each under 4 MB, Draco compressed. Do not re-export without stating the expected node list.
- Required nodes per kind: `part_head`, `part_body`. Optional: `part_arm_L`, `part_arm_R` (only if the arms are separate islands), `part_held`.
- Sockets are empties: `socket_head` and `socket_back` on the body, `socket_hand_R` and `socket_hand_L` on the body or arm, `sock_hat` and `sock_eyes` on the head. Read them by name, never by index.
- Extras on each node: `kind` (pumpkin, ghost, bat) and `slot` (head, body, arm_L, arm_R, held). Held items also carry `userData.socket`.
- Each body stores `neckScale` and each head stores `baseScale`. `assemble` uses them to fit a head to any body. Do not hand-tune a single pair.
- Tint: keep the base texture near white or grey. Main colour multiplies it through `tint_main`. Eyes use `tint_eye`, an emissive mesh or mask.
- Parts carry `userData.order` for the pop-up reveal. No teardown offsets.
- Hats and held items are primitives or small separate meshes, never baked into the head.
- No brand names in node or material names.
- Check every kind in the 3×3 head/body grid before calling a part done.
