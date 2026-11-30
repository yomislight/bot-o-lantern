# Structure — Haunted BT-4

## Repository layout

```
/
├── public/                   # Deployed static site (Cloudflare Pages build output)
│   ├── index.html            # BT-4 story mode (Halloween edition)
│   ├── play.html             # BT-4 play/configurator mode (Halloween edition)
│   ├── robot.js              # 3D engine, shared by both pages
│   ├── i18n.js               # All copy (zh + en); single source of truth
│   ├── style.css             # Single stylesheet
│   ├── market.js             # Live price panel, to be removed (no third-party brand names)
│   └── models/
│       └── bt4_tr.glb        # BT-4 Draco-compressed model (2.9 MB)
├── functions/
│   └── api/
│       └── notify.js         # D1 email subscription
├── tools/
│   └── asset-pipeline/       # Offline Blender/TRELLIS scripts, not deployed
├── schema.sql                # D1 schema
├── wrangler.toml             # Cloudflare Pages + D1 bindings
├── PROVENANCE.md             # Disclosure of pre-Kiro work, keep honest
├── LICENSE                   # MIT
└── .kiro/
    ├── specs/phantom-forge/  # SUPERSEDED, kept for history
    └── steering/             # product.md, tech.md, structure.md
```

## Page modes

`robot.js` reads `document.body.dataset.mode`:

| `data-mode` | Page | Behavior |
|-------------|------|----------|
| `story` | `index.html` | Scroll-driven camera; sections drive keyframes |
| `play` | `play.html` | Free orbit; tabbed control dock |

## i18n.js structure

All string keys live in `STR.zh` and `STR.en`. Add paired keys for every new UI string. The `BOTS` array must use neutral generic module names, no third-party brand names. Do not add product-specific data (trading copy, external brand references) to any page.

## What must not change

- `public/models/bt4_tr.glb`: do not re-export or recompress.
- `PROVENANCE.md`: extend only; never rewrite or omit pre-Kiro entries.
- The importmap in every HTML `<head>`: three.js stays at 0.170.0.
- The `esc()` helper signature in `robot.js`.

## Naming conventions

- HTML files: lowercase, hyphenated.
- Functions: `functions/api/<verb-or-noun>.js`, kebab-case.
- i18n keys: `section.element` dot notation.
