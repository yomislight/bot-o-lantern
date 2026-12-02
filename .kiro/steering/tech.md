# Tech — Haunted BT-4

## Runtime constraints

- **No build step.** Plain static HTML + ES modules. Everything in `public/` is served as-is by Cloudflare Pages.
- **three.js 0.170.0** via jsDelivr CDN, declared in an importmap in every HTML page. Do not change the version or CDN without testing.
- **Cloudflare Pages + Pages Functions + D1**, free tier. Functions live in `functions/api/` and export named `onRequest*` handlers.
- No npm, no bundler, no TypeScript compilation at deploy time.
- Bump the `?v=` query on `robot.js`, `style.css` and `i18n.js` imports whenever they change.

## Key source files

| File | Role |
|------|------|
| `public/robot.js` | 3D engine. Shared by story mode (`index.html`) and play mode (`play.html`). Reads `data-mode` on `<body>` to branch. Imports from `i18n.js`. |
| `public/i18n.js` | Single source of truth for all copy. Exports `STR`, `BOTS`, `t()`, `bot()`, `applyLang()`, `setLang()`, `getLang()`. |
| `public/style.css` | Single stylesheet. No CSS preprocessor. Colour tokens live in `:root`. |
| `public/index.html` | Story mode: scroll-driven camera, `data-mode="story"`. |
| `public/play.html` | Play mode configurator, `data-mode="play"`. Tabs: lighting / x-ray / teardown / modules. |
| `public/market.js` | Live price panel. **Must be removed.** No third-party brand names anywhere. |
| `functions/api/notify.js` | D1 email subscription endpoint. |
| `schema.sql` | D1 schema. Extend, never destructively alter. |
| `wrangler.toml` | Cloudflare Pages config. D1 binding `DB`. |

## three.js engine conventions

- `LIGHTS` in `robot.js` defines the lighting presets: `studio`, `showroom`, `dusk`, `spot`, plus `pumpkin` (Halloween default on the home page). New presets follow the same schema.
- Materials use `THREE.MeshPhysicalMaterial` / `THREE.MeshStandardMaterial`. Match the existing `M` object pattern.
- `accentHex` defaults to `0xff7a1a`. Eye/visor and core glow use toxic green `0x8cff3a`.
- Fog and moon must stay cheap on mobile (the `MOBILE` branch lowers pixel ratio and widens FOV).
- GLB files load with `GLTFLoader` + `DRACOLoader` (Draco decoder from jsDelivr).
- `applyLang()` fires `langchange` on `document`; dynamic copy re-renders must listen to it.

## Desktop app (macOS)

- `desktop/mac/` is a native Swift shell for the desktop pet (R21). **System frameworks only: Swift, AppKit, WebKit, ServiceManagement, Carbon.** No Swift packages, no third-party code, no Objective-C, no Xcode project: `desktop/mac/build.sh` calls `swiftc` directly (arm64 and x86_64, macOS 13 target, `lipo`, ad-hoc `codesign`).
- The web side stays plain ES modules: the desk page is `companion.html?desk=1`, with `public/companion-desk.js` loaded by dynamic import only in that mode. The no-build-step rule for `public/` is unchanged; `build.sh` only copies `public/` into the app bundle.
- JS and Swift talk through one `WKScriptMessageHandler` named `bol` and `window.bolDesk` (design §21.3). Add a message in both places and in that table.
- Swift sources are type-checked on save by `.kiro/hooks/swift-typecheck.json`. Authoring sessions without a shell cannot compile, so Swift changes are marked unverified until Claude Code runs `build.sh`.

## CSS conventions

- Tokens: `--bg`, `--bg2`, `--ink`, `--mute`, `--accent` (orange), `--accent2` (purple), `--accent3` (green), `--moon`.
- Buttons and CTAs are orange with a purple hover glow. Focus rings must be visible.

## Accessibility

- All interactive elements keyboard-reachable with visible focus.
- `aria-label` on canvas stage; live regions for async state changes.
- Existing `data-i18n-aria` pattern on elements with dynamic labels.
- Mobile viewport supported (375 px minimum).

## Security

- No secrets in `public/`. D1 credentials are Cloudflare-managed bindings.
- Honeypot field (`name="website"`) on forms; silently discard submissions where it has a value.
- Escape untrusted values with the existing `esc()` helper before inserting into the DOM.
