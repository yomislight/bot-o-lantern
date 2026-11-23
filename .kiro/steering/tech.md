# Tech — Phantom Forge

## Runtime constraints

- **No build step.** Plain static HTML + ES modules. Everything in `public/` is served as-is by Cloudflare Pages.
- **three.js 0.170.0** via jsDelivr CDN, declared in an importmap in every HTML page. Do not change the version or CDN without testing.
- **Cloudflare Pages + Pages Functions + D1 + Workers AI**, all free tier. Functions live in `functions/api/` and export named `onRequest*` handlers.
- No npm, no bundler, no TypeScript compilation at deploy time.

## Key source files

| File | Role |
|------|------|
| `public/robot.js` | 3D engine. Shared by story mode (`index.html`) and play mode (`play.html`). Reads `data-mode` on `<body>` to branch. Imports from `i18n.js`. |
| `public/i18n.js` | Single source of truth for all copy. Exports `STR` (key→string map), `BOTS` (module data array), `t()`, `bot()`, `applyLang()`, `setLang()`, `getLang()`. All new copy must go here. |
| `public/style.css` | Single stylesheet. No CSS preprocessor. |
| `public/index.html` | Story mode: scroll-driven camera, `data-mode="story"`. |
| `public/play.html` | Play mode configurator, `data-mode="play"`. Tabs: lighting / x-ray / teardown / modules. |
| `public/market.js` | Live price panel — **must be removed** from all pages. No third-party brand names are permitted anywhere in the repository or deployed site. |
| `functions/api/notify.js` | D1 email subscription endpoint. Pattern for all new API functions. |
| `schema.sql` | D1 schema. Extend, never destructively alter. |
| `wrangler.toml` | Cloudflare Pages config. D1 binding `DB`. Workers AI binding must be added as `AI`. |

## New files to add (Phantom Forge)

| File | Purpose |
|------|---------|
| `public/forge.html` | Generator UI ("summoning workshop"). `data-mode="forge"`. |
| `public/forge.js` | Forge UI logic: form → `/api/generate` → preview renderer. Imports `robot.js` and `i18n.js`. |
| `public/preview.html` | Standalone generated site preview (story mode variant). Loaded from `forge.html` or shareable URL. |
| `functions/api/generate.js` | Workers AI call. Accepts form data, calls `env.AI` (LLM), returns site spec JSON. |
| `functions/api/site.js` | Save/load generated site specs from D1. |

## three.js engine conventions

- `LIGHTS` object in `robot.js` defines the four presets: `studio`, `showroom`, `dusk`, `spot`. New lighting presets for generated sites must follow the same schema.
- Materials use `THREE.MeshPhysicalMaterial` / `THREE.MeshStandardMaterial`. Match the existing `M` object pattern when defining new materials.
- Accent color is controlled by `accentHex` (default `0x19c27f`). Generated palettes update this variable.
- GLB files are loaded with `GLTFLoader` + `DRACOLoader` (Draco decoder from jsDelivr). Keep the same CDN path.
- `applyLang()` fires `langchange` on `document`; all dynamic copy re-renders must listen to that event.

## Uploaded GLB feature contract

- X-ray and all lighting presets are guaranteed for every uploaded GLB.
- Teardown splits on existing named mesh nodes only; cap at 80 nodes. Do not attempt programmatic geometry splitting.
- When a GLB has only one mesh node, disable the teardown tab and display a clear explanatory message. Never fail silently.
- Part annotations beyond GLB node names are only available for the built-in BT-4 sample (46 curated parts). Uploaded models carry no pre-written annotations.

## Workers AI

- Binding name: `AI` (add to `wrangler.toml`).
- Use `@cf/meta/llama-3.1-8b-instruct` or equivalent free-tier model for site spec generation.
- Always validate and sanitize LLM output before using it in the DOM. Never `innerHTML` raw LLM output.
- Site spec JSON schema must be versioned (a `v` field) so old specs can still render.

## D1 schema additions

New tables go in `schema.sql`. Use `CREATE TABLE IF NOT EXISTS`. Never `DROP` or `ALTER` existing tables.

## Accessibility

- All interactive elements keyboard-reachable with visible focus.
- `aria-label` on canvas (`#stage`), live regions for async state changes (`aria-live`).
- Existing `data-i18n-aria` pattern on elements with dynamic labels.
- Mobile viewport supported (375 px minimum). The `MOBILE` branch in `robot.js` sets lower pixel ratio and wider FOV.

## Security

- No secrets in `public/`. Workers AI and D1 credentials are Cloudflare-managed bindings in `env`.
- Honeypot field (`name="website"`) on all forms — silently discard submissions where it has a value.
- Escape untrusted values with the existing `esc()` helper before inserting into the DOM.
- LLM output: strip HTML tags, enforce max lengths, validate against schema before rendering.
