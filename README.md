# DigitalMenu

Turn photos of a paper menu into a digital menu customers open by scanning a QR code.

1. **Snap**: take photos of each menu page with the camera, or upload them.
2. **Pick a style**: **Simple**, **2D Classic** or **3D & 360°**.
3. **Generate**: dishes, prices, sizes (Half/Full, S/M/L), veg/non-veg marks and descriptions are read from the photos automatically.
4. **Review and edit**: fix anything, then add dish photos, 360° videos and offers.
5. **Publish**: you get a public link and a QR code (PNG, print-ready SVG, or a printable table card).

Anyone with the link or QR code can view a published menu on any phone. They don't need an app or a login.

There is also a separate **Restaurant panel** module. The cafe or restaurant gets its own login and can manage its menu without your team: change prices, mark dishes sold out, add dishes and photos, and run offers.

---

## The three menu styles

| Style | What customers see | Needs |
|---|---|---|
| **Simple** | A clean, text-only list with dotted price lines. It feels like a printed menu and loads instantly. | Nothing extra |
| **2D Classic** | An elegant, photo-led menu. It opens on category cards where a photo fades into white. Inside are sticky category tabs, dish rows with a real photo, ribbons (Bestseller, Chef's Special, New, Vegan), price, kcal and prep time, and a bottom sheet with a large photo. It also has Veg/Non-veg, search, map, WhatsApp, share and "Call to order" buttons. | Real dish photos. Use "Auto-fill real photos" or upload your own. |
| **3D & 360°** | A dark, immersive menu with a rotating 3D plate in the hero and cards that tilt in 3D. Tapping a dish opens a **360° viewer**. | Best with dish photos and 360° media |

The 360° viewer picks the best source available for each dish:

1. **3D model** (`.glb`): real 3D with orbit and zoom.
2. **Photo spin**: record a 5–10 second video circling the dish, or turning it on a lazy susan. The browser cuts the video into 36 frames, and customers drag to spin it. You can also upload 12–72 photos taken around the dish.
3. **3D plate**: if the dish only has a normal photo, it is projected onto a 3D plate that customers can rotate.

You can switch between styles at any time. The dishes stay the same; only the design changes.

## Real food photos

Menus look appetising with real photos, so the editor has three ways to get them:

* **Auto-fill real photos**: one click finds a real photo for every dish that has none. You can also tick it on the Generate step, so a new menu gets photos straight after it is read.
* **Find real photo** on a dish: search and pick from 12 real photos.
* **Upload**: your own photo of the actual dish. This is always the best option.

| Source | Setup | Notes |
|---|---|---|
| **Pexels** | `PEXELS_API_KEY` (free at pexels.com/api) | Studio-quality photos, free for commercial use. Recommended. |
| **Wikimedia Commons** | nothing | Real photos under Creative Commons licences. The photographer and licence are stored and shown on the dish. Set `PHOTO_CONTACT` (your site or email) to get higher rate limits. |

Dishes without a photo show a neutral cloche icon. Fake food art is never generated.

## Reading the menu photos

| Engine | When it is used | Quality |
|---|---|---|
| **AI (Claude)** | When `ANTHROPIC_API_KEY` is set | Handles any layout, multiple columns, handwriting, sizes, veg symbols and descriptions |
| **Offline OCR** (Tesseract) | Always available, free, runs on your server | Good for clean printed menus with one dish per line. Expect to correct a few items. |

The AI engine uses the `claude-opus-5-5` model (change it with `CLAUDE_MODEL`). It returns structured output that is validated against a schema, and it has server-side refusal fallback turned on. Each extraction runs as a background job, and the UI shows its progress.

## Roles

| Role | Where | Can do |
|---|---|---|
| `admin` / `staff` (your company) | `/studio` | Create menus from photos, run extraction, choose the style, publish or unpublish, create restaurant logins, and everything the owner can do |
| `owner` (the restaurant) | `/panel` | Only their own menu: dishes, prices, sizes, tags, sold-out status, photos, 360° media, offers, details, branding, QR code and their password. They cannot change the style or publish. |
| Public | `/m/<slug>` | View published menus |

Create an owner login from **Studio → a menu → Publish & QR → Restaurant panel access**.
To turn off the owner module completely, set `ENABLE_OWNER_PANEL=false`.

## Offers

- **% off** or **flat amount off**, applied to the whole menu or to selected dishes. Customers see the original price struck through next to the new one.
- **Announcement only**, e.g. "Free dessert above ₹999".
- Optional coupon code, start and end date/time, and a pause switch. Scheduled and expired offers are hidden automatically.

---

## Run it

You need Node.js 22.13 or later. The database is Node's built-in SQLite, so there is no database server to install.

```bash
npm install
```

```bash
cp .env.example .env
```

Edit `.env` and set at least `ADMIN_PASSWORD`. Add `ANTHROPIC_API_KEY` if you want AI extraction.

```bash
npm run dev
```

* Web app (Vite, hot reload): http://localhost:5173
* API: http://localhost:4610 (change it with `PORT` in `.env`)

Sign in with `ADMIN_EMAIL` / `ADMIN_PASSWORD`. If you didn't set them, the defaults are `admin@digitalmenu.local` / `admin123` (change these).

Optional demo restaurant, built from a real Indian hotel menu (7 categories, 27 dishes) with real food photos and offers. It is served at `/m/demo-spice-garden` and needs internet access for the photos:

```bash
npm run seed:demo
```

### Production

```bash
npm run build
```

```bash
npm start
```

The server then serves the app, the API, uploaded images and the public menus from one port. Restart it after every `npm run build`.

Or with Docker:

```bash
docker build -t digitalmenu .
```

```bash
docker run -p 3000:3000 -v digitalmenu-data:/data -e PUBLIC_BASE_URL=https://menu.example.com -e ADMIN_PASSWORD=... digitalmenu
```

**Before printing QR codes, set `PUBLIC_BASE_URL`** to your real domain, because that URL is what the QR code contains. Use HTTPS: phone browsers only allow the live camera on secure origins. Over plain HTTP the app falls back to the phone's own camera picker.

### Tests

```bash
npm run test:smoke
```

This boots the server against a temporary database and walks through the whole flow: login, upload a photo, OCR extraction, editing, owner permissions, offers, publishing, the public menu and the QR codes.

---

## Project layout

```
server/
  index.js            Express app, static files, SPA + share-preview meta tags
  config.js           env/config
  db.js               SQLite schema + helpers (node:sqlite)
  auth.js             sessions (JWT cookie), password hashing, role guards
  uploads.js          image normalisation (sharp), file storage
  extract/            menu-photo → structured menu
    claude.js         AI vision extraction (structured output)
    ocr.js, parse.js  offline Tesseract OCR + line heuristics
    index.js          background jobs, saving results
  routes/
    menus.js          studio + shared content API (/api/menus)
    panel.js          restaurant-owner module (/api/panel)
    public.js         public menu JSON + QR codes (/api/public)
client/src/
  pages/studio/       Dashboard, NewMenu, MenuProject (photos → style → generate → edit → publish)
  pages/panel/        OwnerPanel (separate module)
  pages/PublicMenu.jsx
  templates/          SimpleMenu, Menu2D, Menu3D + templates.css
  components/         CameraCapture, MenuEditor, OffersEditor, Dish360Viewer, ShareCard, …
  lib/                api, pricing/offers, three.js plate scene, video→frames
scripts/              seed-demo, smoke-test, make-sample-menu
```

Data, meaning `data/digitalmenu.db` and `data/uploads/`, is kept outside git. Back up `DATA_DIR`.

## Possible next steps

- Ordering from the table or WhatsApp ordering from the menu
- Menu translations (multi-language toggle)
- Scan and view analytics per menu and per dish
- Several branches under one restaurant, and several menus (breakfast/dinner) per restaurant
- Moving to Postgres and object storage (S3) when you scale. The DB access is isolated in `server/db.js` and the file storage in `server/uploads.js`.
