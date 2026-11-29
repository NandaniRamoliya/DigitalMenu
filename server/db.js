import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DATA_DIR } from './config.js';

export const db = new DatabaseSync(path.join(DATA_DIR, 'digitalmenu.db'));
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','staff','owner')),
  restaurant_id INTEGER REFERENCES restaurants(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- One restaurant = one digital menu.
CREATE TABLE IF NOT EXISTS restaurants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  tagline TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  currency TEXT NOT NULL DEFAULT '₹',
  logo TEXT,
  cover TEXT,
  template TEXT NOT NULL DEFAULT '2d' CHECK (template IN ('simple','2d','3d')),
  theme TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  published_at TEXT,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS menu_photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  restaurant_id INTEGER NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  file TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  restaurant_id INTEGER NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  restaurant_id INTEGER NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price REAL,
  variants TEXT NOT NULL DEFAULT '[]',   -- [{label, price}]
  tags TEXT NOT NULL DEFAULT '[]',       -- ['veg','non-veg','spicy','bestseller','new','chef-special']
  image TEXT,                            -- main dish photo
  frames TEXT NOT NULL DEFAULT '[]',     -- ordered photos around the dish for the 360 spin viewer
  model TEXT,                            -- optional .glb 3D model
  available INTEGER NOT NULL DEFAULT 1,
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS offers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  restaurant_id INTEGER NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT 'text' CHECK (kind IN ('percent','flat','text')),
  value REAL NOT NULL DEFAULT 0,
  item_ids TEXT NOT NULL DEFAULT '[]',   -- empty = applies to whole menu (banner only for 'text')
  code TEXT NOT NULL DEFAULT '',
  starts_at TEXT,
  ends_at TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS extraction_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  restaurant_id INTEGER NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running','done','failed')),
  engine TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'replace',
  progress TEXT NOT NULL DEFAULT '',
  error TEXT,
  summary TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  finished_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_items_restaurant ON items(restaurant_id, category_id, position);
CREATE INDEX IF NOT EXISTS idx_categories_restaurant ON categories(restaurant_id, position);
`);

// Additive migrations for databases created by earlier versions.
function addColumn(table, column, ddl) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (!cols.includes(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`);
}
addColumn('categories', 'description', "TEXT NOT NULL DEFAULT ''");
addColumn('categories', 'image', 'TEXT');
addColumn('items', 'calories', 'INTEGER');
addColumn('items', 'prep_time', 'INTEGER'); // minutes
addColumn('items', 'image_credit', 'TEXT'); // attribution for photos found online

// Jobs left "running" by a crash/restart can never finish.
db.prepare(`UPDATE extraction_jobs SET status='failed', error='Server restarted during extraction'
            WHERE status='running'`).run();

export const one = (sql, ...params) => db.prepare(sql).get(...params);
export const all = (sql, ...params) => db.prepare(sql).all(...params);
export const run = (sql, ...params) => db.prepare(sql).run(...params);

export function tx(fn) {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

const parseJson = (v, fallback) => {
  try { return v ? JSON.parse(v) : fallback; } catch { return fallback; }
};

export function serializeItem(row) {
  return {
    id: row.id,
    categoryId: row.category_id,
    name: row.name,
    description: row.description,
    price: row.price,
    variants: parseJson(row.variants, []),
    tags: parseJson(row.tags, []),
    image: row.image,
    imageCredit: row.image_credit || null,
    calories: row.calories ?? null,
    prepTime: row.prep_time ?? null,
    frames: parseJson(row.frames, []),
    model: row.model,
    available: !!row.available,
    position: row.position,
  };
}

export function serializeOffer(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    kind: row.kind,
    value: row.value,
    itemIds: parseJson(row.item_ids, []),
    code: row.code,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    active: !!row.active,
  };
}

export function serializeRestaurant(row) {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    tagline: row.tagline,
    address: row.address,
    phone: row.phone,
    currency: row.currency,
    logo: row.logo,
    cover: row.cover,
    template: row.template,
    theme: parseJson(row.theme, {}),
    status: row.status,
    publishedAt: row.published_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Whole menu: restaurant + categories (with items) + offers. */
export function loadMenu(restaurantId, { publicOnly = false } = {}) {
  const r = one('SELECT * FROM restaurants WHERE id = ?', restaurantId);
  if (!r) return null;
  const cats = all('SELECT * FROM categories WHERE restaurant_id = ? ORDER BY position, id', r.id);
  const items = all('SELECT * FROM items WHERE restaurant_id = ? ORDER BY position, id', r.id).map(serializeItem);
  let offers = all('SELECT * FROM offers WHERE restaurant_id = ? ORDER BY id DESC', r.id).map(serializeOffer);
  if (publicOnly) offers = offers.filter(isOfferLive);
  return {
    ...serializeRestaurant(r),
    categories: cats.map((c) => ({
      id: c.id,
      name: c.name,
      description: c.description || '',
      // Category card photo: its own image, else the first dish photo in it.
      image: c.image || items.find((i) => i.categoryId === c.id && i.image)?.image || null,
      ownImage: c.image || null,
      position: c.position,
      items: items.filter((i) => i.categoryId === c.id),
    })),
    offers,
  };
}

export function isOfferLive(o, now = new Date()) {
  if (!o.active) return false;
  if (o.startsAt && new Date(o.startsAt) > now) return false;
  if (o.endsAt && new Date(o.endsAt) < now) return false;
  return true;
}

export function touchRestaurant(id) {
  run(`UPDATE restaurants SET updated_at = datetime('now') WHERE id = ?`, id);
}
