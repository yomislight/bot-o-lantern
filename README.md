# Bot-o-Lantern

Your AI already has a brain. Bot-o-Lantern gives it a body. Build a 3D desktop companion bot on the web, then send it to your Mac.

- **Live site:** https://bot-o-lantern.pages.dev
- **Mac app download:** https://github.com/yomislight/bot-o-lantern/releases/latest
- **Demo video:** https://youtu.be/Morj6H7M8AY
- **Category:** Costume Contest (Kiroween 2026)

The site is free and needs no account.

## What you can do

**Pick one of seven characters.** There is one for every night of the week: Monday pumpkin, Tuesday ghost, Wednesday bat, Thursday mummy, Friday black cat, Saturday skeleton, Sunday zombie. The lab marks tonight's character. Every character keeps its own original texture.

**Dress it in the lab** (`public/build.html`):

- Finish: jelly, vinyl, glow, gold, holo or ghost.
- Outfit: three named costumes per character, or single items for head, face, neck, hand and back. Each character has its own wardrobe.
- Eyes: six glow colours and three intensities (soft, normal, bright).
- Pull the lever. Lightning strikes and the bot wakes up. Its eyes then follow your cursor.
- Or use random summon, which rolls a serial number and builds the bot from it.

**Claim it.** The claim page gives the bot a serial (`Bot-o-Lantern #0042`), a name and a tagline. You can take:

- a transparent PNG avatar, 512 or 1024 pixels;
- a landscape cover card;
- a share link;
- a signed check code. The server signs the bot with a secret key, and `public/verify.html` checks the code;
- a live embed: one iframe line that shows the bot on any page (`public/embed.html`).

**Take it home as a Mac desktop companion.** The Mac app shows the bot on your desktop:

- the window is transparent, always on top and draggable, and the bot can hide (⌥⌘B);
- Treat (candy), Pet (heart) and Trick (a short cycle of tricks) change its fullness and mood;
- Ghost Vision lets you see through the bot's shell;
- the app is in English by default, with Chinese as an option;
- on a Mac, "Open in Mac app" on the claim page sends the bot to the app. On other systems, "Take it home" opens the bot in a small browser window.

The app is ad-hoc signed and not notarized, so the first launch needs one extra step. See [desktop/mac/README.md](desktop/mac/README.md).

## How Kiro was used

Kiro built this project from specs, not from one-off prompts. Everything is in `.kiro/`, so you can check it.

**Specs** (`.kiro/specs/`)

- `bot-workshop/` is the spec the product was built from. Each round is one requirement block in `requirements.md` (R1 to R30), a section in `design.md` with the decisions and risks, and a phase in `tasks.md` with small tasks to tick off. The order is always requirements, then design, then tasks, then code. Rounds came from the owner's tests and from bugs found in checks. Tasks that need a browser or a Mac stay unticked until they are checked.
- `phantom-forge/` was a generator for product sites. The owner dropped it. It is kept for history and marked superseded.
- `haunted-bt4/` was a Halloween edition of an older robot page, written as a proposal. It was replaced when the owner chose a character you build and claim. Only a few ideas carried over (Ghost Vision, lighting presets, reduced motion, English and Chinese). The old robot pages are still in `public/` (`bt4.html`, `play.html`, `robot.js`).

**Steering** (`.kiro/steering/`)

- `product.md`: what the product is, the flow, the palette, the owner's decisions, and the rules that never change (no third-party brand names, no accounts, no payments).
- `tech.md`: runtime limits (no build step, three.js 0.170.0 from a CDN, Cloudflare Pages), CSS and accessibility rules, and the Mac app rules (system frameworks only). Its older parts still describe the BT-4 pages.
- `structure.md`: the folder layout and the files that must not change. Its layout diagram is the older BT-4 one; the Mac app section is current.
- `codebase.md`: a map of the older BT-4 engine, kept for the legacy pages. It does not describe the Bot-o-Lantern code.
- `parts.md`: rules for the 3D parts (node names, sockets, file size). It is loaded only when a part file, the split script or the workshop code is open.

**Agent hooks** (`.kiro/hooks/`). Each runs a command when you save a matching file:

- `js-syntax.json`: runs `node --check` on a saved JavaScript file in `public/`, `functions/`, `tests/` or `scripts/`. It catches a syntax error at once, since there is no build step to catch it later.
- `brand-scan.json`: runs `scripts/brand-scan.mjs` when a file in `public/`, `functions/`, `tools/`, `tests/`, `desktop/`, or any Markdown, TOML or SQL file is saved. The scan looks for third-party brand names in the site, the Mac app and this README. `PROVENANCE.md` is the one place those names may appear.
- `swift-typecheck.json`: runs `swiftc -typecheck` on the Mac app sources when a `.swift` file is saved. It type-checks only. It does not build or run the app.

**Custom agent and MCP settings**

- `.kiro/agents/blender-3d.json` is an agent for the asset pipeline. It reads `parts.md` and `split_bot.py` first, can only read and inspect without asking, and is told never to re-export a GLB without stating the node list it expects.
- `.kiro/settings/mcp.json` sets up the Blender MCP server (pinned to one version, telemetry off), so the agent can look at a Blender scene.

**The 3D parts.** The characters were not generated by Kiro or by MCP. Their concept images and the image-to-3D step came from outside tools, and `PROVENANCE.md` lists them. Kiro wrote `tools/asset-pipeline/split_bot.py`, the Blender script that splits each character into a head and a body with sockets for hats, faces, hands and backs. Claude Code ran that script headless. The wardrobe props are three.js code written by Kiro (`public/wardrobe.js`), except one witch hat model.

**Headless runs.** Kiro worked through `kiro-cli` in headless mode, one round at a time. A round starts from a brief, and the work is written back into the spec files above. Kiro had no shell in those runs, so checks that need a browser, a GPU or a Mac were done afterwards by Claude Code and are ticked in `tasks.md` only when done.

**Property tests.** `tests/props.test.mjs` has 92 tests, written with `node:test` and [fast-check](https://github.com/dubzzz/fast-check) (a dev-only dependency; nothing in `tests/` is deployed). They check the rules that must hold for any input: build codes and serials round-trip, a serial always maps to the same bot, the wardrobe and costume tables stay consistent, the English and Chinese strings match key for key, and the Mac app's link and mask helpers behave.

## Roles

Built with Kiro. Claude Code assisted: pre-Kiro baseline, asset tool runs, checks, commits. [PROVENANCE.md](PROVENANCE.md) has the dated entries for every tool, model and asset, and a "roles at a glance" entry with measured numbers.

## Run it locally

You need Node.js. The site has no build step: `public/` is served as it is, and three.js loads from a CDN, so you need an internet connection.

```sh
npx wrangler pages dev public
```

The sign and verify endpoints (`/api/sign`, `/api/verify`) need a secret. Put it in a `.dev.vars` file at the repo root, which git ignores:

```
SIGN_SECRET=any-long-random-string
```

Without it, the lab and the pages work, but check codes are not signed or verified. On Cloudflare Pages the same value is set with `wrangler pages secret put SIGN_SECRET`.

Run the tests:

```sh
cd tests && npm install && npm test
```

The Mac app is a separate build. See [desktop/mac/README.md](desktop/mac/README.md) for the install steps, `build.sh` and the first-launch note.

## Project layout

| Folder | What is in it |
|---|---|
| `public/` | The site, served as it is: landing page, lab (`build.html`), claim and embed pages, verify page, companion page, the three.js workshop code, the 3D parts (`models/parts/`) and pre-rendered images (`img/`). It also holds the older BT-4 robot pages (`bt4.html`, `play.html`). |
| `functions/api/` | Cloudflare Pages Functions: `sign.js` and `verify.js` (check codes), `notify.js` (email sign-up, uses a D1 database). |
| `desktop/mac/` | The Mac desktop companion: a small Swift shell around the companion page. System frameworks only. |
| `tests/` | Property tests (`props.test.mjs`). Dev only, not deployed. |
| `tools/` | Offline tools, not deployed: `asset-pipeline/` (Blender and Python scripts, source images and models) and `wall/` (the page that renders the bot wall images). |
| `scripts/` | `brand-scan.mjs`, the brand-name scan that the hook runs. |
| `.kiro/` | Specs, steering, hooks, the custom agent and MCP settings. |

At the root: `wrangler.toml` (Cloudflare Pages settings), `schema.sql` (the D1 table), `PROVENANCE.md` and `LICENSE`.

## License

MIT. See [LICENSE](LICENSE).
