# NoteB

An online shop for notebooks, planners and vision boards, with a 3D studio where clients build their own piece by piece.
Sells in Algeria with cash on delivery, in Arabic, French and English.

## What is inside

**For clients**
- 3D studio: size, binding, cover, words, drawings, photos, foil, page stack, elastic, ribbon, charm, pen, corners and more. The model comes apart into layers and opens so pages can be turned.
- Vision board studio: pin photos, quotes, notes, lights and shapes on a real board.
- Ready-made shelf: every product turns, opens and comes apart in 3D, and takes a name, a charm or another elastic.
- Gift box: up to four books, a card and a ribbon, packed in 3D.
- Checkout with 69 wilayas, home or pickup office, order tracking, returns, account with saved designs.

**For the owner** (`/admin`)
- Overview, orders, workshop board, returns, products, parts and stock, clients, discount codes, settings.
- Print files for each custom order: cover with bleed, foil plates, inside sheets, a making guide, and all inner pages.
- New products are designed in the same 3D studio.

## Run it

Needs Node 22.18 or newer.

```
npm install
npm run build
ADMIN_EMAIL=you@example.com ADMIN_PASSWORD=a-long-password npm start
```

Open http://localhost:4000, and http://localhost:4000/admin for the back office.
If no password is given, the first start prints a random one. The two admin values are only read the first time.

| Variable | Meaning | Default |
| --- | --- | --- |
| `PORT` | Port | 4000 |
| `DATA_DIR` | Folder for the database and photos. **Back this folder up.** | `data` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | First back office account | random password |
| `NODE_ENV=production` | Cookies only over https | off |
| `TRUST_PROXY=1` | Set when a proxy such as Nginx sits in front | off |

To go live, use any host that runs Node and keeps a folder between restarts, with https in front.

## Work on it

- `npm run dev` for the pages, with `npm start` in a second terminal for the shop's rules.
- `npm test` and `npm run typecheck`.
- `npm run build:preview` makes a version with no server and made-up orders, kept in the browser.
- Texts: `src/words.txt`, one line each: English, French, Arabic.
- Prices and stock: in the back office. First-run values are in `shared/catalog.ts` and `shared/seed.ts`. Delivery prices in `shared/seed.ts` and the settings are estimates.
- 3D props (charms, pen, pins): `blender/build_models.py`, run with Blender's Python (`pip install bpy`). Books, boards and boxes are built in `src/engine`.
- Product pictures come from the 3D models: `node tools/render-products.mjs`.

| Folder | What it holds |
| --- | --- |
| `shared/` | Shop rules, used by the server and the preview |
| `server/` | Web server and SQLite storage |
| `src/engine/` | 3D models and motion |
| `src/art/` | Patterns, drawings, page layouts, print files |
| `src/studio/`, `src/shop/`, `src/admin/` | The screens |

## What clients can make themselves

- **Covers** (`src/art/maker.ts`): from photos, or from a name, a mood and favourite things. `PHOTO` and `WORDS` hold the layouts, `MOODS` the colours and fonts. Add a layout there and it appears in the studio and, for names, on the home page.
- **Drawings** (`src/art/ink.ts`) are kept as strokes, so they print sharp at any size and can be stamped in foil.
- **Patterns** (`src/art/tile.ts`), **pages** (`own` in `src/art/pages.ts`, blocks in `shared/catalog.ts`) and **boards** (`boardIdeas` in `src/art/maker.ts`).
- **Photo looks and cut-outs** (`src/art/photo.ts`) run on the client's own device and cost nothing per use. The cut-out loads about 3 MB the first time. It uses the small U-2-Net model (Apache-2.0, github.com/xuebinqin/U-2-Net) with TensorFlow.js (Apache-2.0). `tools/convert-cutout.py` makes its two files in `public/models`.
