# Structure — Phantom Forge

## Repository layout

```
/
├── public/                   # Deployed static site (Cloudflare Pages build output)
│   ├── index.html            # BT-4 story mode (pre-Kiro baseline)
│   ├── play.html             # BT-4 play/configurator mode (pre-Kiro baseline)
│   ├── forge.html            # NEW: Phantom Forge generator UI
│   ├── preview.html          # NEW: standalone generated-site preview
│   ├── robot.js              # 3D engine — shared by all pages
│   ├── forge.js              # NEW: forge UI logic
│   ├── i18n.js               # All copy (zh + en); single source of truth
│   ├── style.css             # Single stylesheet
│   ├── market.js             # Live price panel — to be removed (no third-party brand names on any page)
│   └── models/
│       └── bt4_tr.glb        # BT-4 Draco-compressed model (2.9 MB)
├── functions/
│   └── api/
│       ├── notify.js         # D1 email subscription (pre-Kiro baseline)
│       ├── generate.js       # NEW: Workers AI site-spec generation
│       └── site.js           # NEW: D1 save/load for generated specs
├── tools/
│   └── asset-pipeline/       # Offline Blender/TRELLIS scripts — not deployed
├── schema.sql                # D1 schema (subscribers table + future tables)
├── wrangler.toml             # Cloudflare Pages + D1 + Workers AI bindings
├── PROVENANCE.md             # Disclosure of pre-Kiro work — keep honest
├── LICENSE                   # MIT
└── .kiro/
    └── steering/
        ├── product.md
        ├── tech.md
        └── structure.md
```

## Page modes

`robot.js` reads `document.body.dataset.mode` to branch behavior:

| `data-mode` | Page | Behavior |
|-------------|------|----------|
| `story` | `index.html`, `preview.html` | Scroll-driven camera; sections drive keyframes |
| `play` | `play.html` | Free orbit; tabbed control dock |
| `forge` | `forge.html` | Generator form + inline preview |

## i18n.js structure

All string keys live in `STR.zh` and `STR.en`. Add paired keys for every new UI string. The `BOTS` array is BT-4-specific and must use neutral generic module names — no third-party brand names. Phantom Forge uses a different data structure (`PARTS`) for generated part annotations, which should also live in `i18n.js` for any static labels.

Do not add product-specific data (trading copy, external brand references) to any page.

## Functions conventions

Each `functions/api/*.js` file exports `onRequestPost` (and optionally `onRequest` as a 405 fallback). Use the existing `notify.js` as the reference pattern:
- Parse `content-type` before reading body.
- Validate all inputs; return `{ ok: false, error: 'bad_request' }` with appropriate status codes.
- Never return whether a record already exists (enumeration risk).
- Use `request.cf?.country` for geo metadata only.

## What must not change

- `public/models/bt4_tr.glb` — do not re-export or recompress. It is the pre-Kiro baseline artifact.
- `PROVENANCE.md` — extend only; never rewrite or omit pre-Kiro entries.
- The importmap in every HTML `<head>` — three.js version stays at 0.170.0.
- The `esc()` helper signature in `robot.js` — other files depend on it via import.

## Naming conventions

- HTML files: lowercase, hyphenated (`forge.html`, `preview.html`).
- JS modules: same base name as the page they primarily serve (`forge.js` for `forge.html`).
- Functions: `functions/api/<verb-or-noun>.js`, kebab-case.
- i18n keys: `section.element` dot notation, e.g. `forge.title`, `forge.cta`, `forge.ph.name`.
- CSS custom properties: `--pf-*` prefix for Phantom Forge additions, to avoid collisions with existing variables.
