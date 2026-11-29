import { Router } from 'express';
import { customAlphabet } from 'nanoid';
import { all, loadMenu, one, run, serializeItem, serializeOffer, serializeRestaurant, touchRestaurant, tx } from '../db.js';
import { hashPassword, publicUser, requireMenuAccess, requireStudio } from '../auth.js';
import { imageUpload, modelUpload, removeFile, removeRestaurantFiles, saveImage, saveRaw } from '../uploads.js';
import { availableEngines, startExtraction } from '../extract/index.js';
import { TAGS } from '../extract/schema.js';
import { menuUrl } from './public.js';
import { downloadPhoto, getAutofillJob, photoSource, searchPhotos, startAutofill } from '../photos.js';

const router = Router();
const suffix = customAlphabet('abcdefghijkmnpqrstuvwxyz23456789', 5);

const TEMPLATES = ['simple', '2d', '3d'];
const httpError = (status, message) => Object.assign(new Error(message), { status });
const str = (v, max = 200) => (v === undefined ? undefined : String(v ?? '').trim().slice(0, max));
const priceOf = (v) => (v === '' || v === null || v === undefined ? null : Number.isFinite(Number(v)) ? Math.round(Number(v) * 100) / 100 : null);
const cleanVariants = (v) => (Array.isArray(v) ? v : [])
  .map((x) => ({ label: str(x?.label, 40), price: priceOf(x?.price) }))
  .filter((x) => x.label && x.price !== null)
  .slice(0, 8);
const cleanTags = (v) => [...new Set((Array.isArray(v) ? v : []).filter((t) => TAGS.includes(t)))];
const isStudio = (u) => u.role === 'admin' || u.role === 'staff';
const intOrNull = (v) => (v === '' || v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Math.max(0, Math.round(Number(v))));

function slugify(name) {
  const base = String(name).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'menu';
  if (!one('SELECT 1 FROM restaurants WHERE slug = ?', base)) return base;
  let slug;
  do slug = `${base}-${suffix()}`; while (one('SELECT 1 FROM restaurants WHERE slug = ?', slug));
  return slug;
}

const restaurantOr404 = (id) => {
  const r = one('SELECT * FROM restaurants WHERE id = ?', id);
  if (!r) throw httpError(404, 'Menu not found');
  return r;
};
const itemOr404 = (rid, iid) => {
  const it = one('SELECT * FROM items WHERE id = ? AND restaurant_id = ?', iid, rid);
  if (!it) throw httpError(404, 'Dish not found');
  return it;
};
const categoryOr404 = (rid, cid) => {
  const c = one('SELECT * FROM categories WHERE id = ? AND restaurant_id = ?', cid, rid);
  if (!c) throw httpError(404, 'Category not found');
  return c;
};

function fullMenu(req, id) {
  const menu = loadMenu(id);
  const photos = all('SELECT id, file FROM menu_photos WHERE restaurant_id = ? ORDER BY position, id', id);
  const owners = all(`SELECT * FROM users WHERE role = 'owner' AND restaurant_id = ?`, id).map(publicUser);
  return { ...menu, photos, owners, url: menuUrl(req, menu.slug) };
}

/* ------------------------------------------------------------------ studio only */

router.get('/engines', requireStudio, (_req, res) => res.json(availableEngines()));

router.get('/', requireStudio, (req, res) => {
  const rows = all(`
    SELECT r.*, (SELECT COUNT(*) FROM items i WHERE i.restaurant_id = r.id) AS item_count,
                (SELECT COUNT(*) FROM menu_photos p WHERE p.restaurant_id = r.id) AS photo_count
    FROM restaurants r ORDER BY r.updated_at DESC`);
  res.json({
    menus: rows.map((r) => ({ ...serializeRestaurant(r), itemCount: r.item_count, photoCount: r.photo_count, url: menuUrl(req, r.slug) })),
  });
});

router.post('/', requireStudio, (req, res) => {
  const name = str(req.body?.name, 100);
  if (!name) throw httpError(400, 'Restaurant name is required');
  const template = TEMPLATES.includes(req.body?.template) ? req.body.template : '2d';
  const { lastInsertRowid } = run(
    `INSERT INTO restaurants (slug, name, tagline, address, phone, currency, template, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    slugify(name), name, str(req.body?.tagline) || '', str(req.body?.address, 300) || '', str(req.body?.phone, 40) || '',
    str(req.body?.currency, 4) || '₹', template, req.user.id,
  );
  res.status(201).json({ menu: fullMenu(req, Number(lastInsertRowid)) });
});

router.delete('/:id', requireStudio, (req, res) => {
  restaurantOr404(req.params.id);
  run('DELETE FROM restaurants WHERE id = ?', req.params.id);
  removeRestaurantFiles(req.params.id);
  res.json({ ok: true });
});

router.post('/:id/photos', requireStudio, imageUpload.array('photos', 30), async (req, res) => {
  restaurantOr404(req.params.id);
  if (!req.files?.length) throw httpError(400, 'No images received (JPG, PNG, WEBP or HEIC)');
  let pos = one('SELECT COALESCE(MAX(position), -1) + 1 AS n FROM menu_photos WHERE restaurant_id = ?', req.params.id).n;
  for (const f of req.files) {
    const file = await saveImage(req.params.id, 'menu', f.buffer);
    run('INSERT INTO menu_photos (restaurant_id, file, position) VALUES (?, ?, ?)', req.params.id, file, pos++);
  }
  touchRestaurant(req.params.id);
  res.status(201).json({ photos: all('SELECT id, file FROM menu_photos WHERE restaurant_id = ? ORDER BY position, id', req.params.id) });
});

router.delete('/:id/photos/:photoId', requireStudio, (req, res) => {
  const p = one('SELECT * FROM menu_photos WHERE id = ? AND restaurant_id = ?', req.params.photoId, req.params.id);
  if (!p) throw httpError(404, 'Photo not found');
  run('DELETE FROM menu_photos WHERE id = ?', p.id);
  removeFile(p.file);
  res.json({ ok: true });
});

router.post('/:id/extract', requireStudio, (req, res) => {
  restaurantOr404(req.params.id);
  const running = one(`SELECT id FROM extraction_jobs WHERE restaurant_id = ? AND status = 'running'`, req.params.id);
  if (running) return res.status(202).json({ jobId: running.id });
  const jobId = startExtraction(Number(req.params.id), {
    engine: req.body?.engine,
    mode: req.body?.mode === 'append' ? 'append' : 'replace',
  });
  res.status(202).json({ jobId });
});

router.get('/:id/extract/:jobId', requireStudio, (req, res) => {
  const job = one('SELECT * FROM extraction_jobs WHERE id = ? AND restaurant_id = ?', req.params.jobId, req.params.id);
  if (!job) throw httpError(404, 'Job not found');
  res.json({ job: { ...job, summary: job.summary ? JSON.parse(job.summary) : null } });
});

router.post('/:id/publish', requireStudio, (req, res) => {
  restaurantOr404(req.params.id);
  const count = one('SELECT COUNT(*) AS n FROM items WHERE restaurant_id = ?', req.params.id).n;
  if (!count) throw httpError(400, 'Add at least one dish before publishing');
  run(`UPDATE restaurants SET status = 'published', published_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`, req.params.id);
  res.json({ menu: fullMenu(req, req.params.id) });
});

router.post('/:id/unpublish', requireStudio, (req, res) => {
  restaurantOr404(req.params.id);
  run(`UPDATE restaurants SET status = 'draft', updated_at = datetime('now') WHERE id = ?`, req.params.id);
  res.json({ menu: fullMenu(req, req.params.id) });
});

/** Creates (or resets the password of) a restaurant-owner login for the owner panel. */
router.post('/:id/owners', requireStudio, (req, res) => {
  restaurantOr404(req.params.id);
  const email = str(req.body?.email, 120)?.toLowerCase();
  const password = String(req.body?.password || '');
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) throw httpError(400, 'Valid email required');
  if (password.length < 8) throw httpError(400, 'Password must be at least 8 characters');
  const existing = one('SELECT * FROM users WHERE email = ?', email);
  if (existing && (existing.role !== 'owner' || Number(existing.restaurant_id) !== Number(req.params.id))) {
    throw httpError(409, 'That email is already used by another account');
  }
  if (existing) {
    run('UPDATE users SET password_hash = ?, name = ? WHERE id = ?', hashPassword(password), str(req.body?.name, 80) || existing.name, existing.id);
  } else {
    run(`INSERT INTO users (email, name, password_hash, role, restaurant_id) VALUES (?, ?, ?, 'owner', ?)`,
      email, str(req.body?.name, 80) || '', hashPassword(password), req.params.id);
  }
  res.status(201).json({ owners: fullMenu(req, req.params.id).owners });
});

router.delete('/:id/owners/:userId', requireStudio, (req, res) => {
  run(`DELETE FROM users WHERE id = ? AND role = 'owner' AND restaurant_id = ?`, req.params.userId, req.params.id);
  res.json({ ok: true });
});

/* ------------------------------------------- shared: studio + restaurant owner panel */

router.get('/:id', requireMenuAccess, (req, res) => {
  restaurantOr404(req.params.id);
  res.json({ menu: fullMenu(req, req.params.id) });
});

router.patch('/:id', requireMenuAccess, (req, res) => {
  const r = restaurantOr404(req.params.id);
  const b = req.body || {};
  const next = {
    name: str(b.name, 100) || r.name,
    tagline: str(b.tagline) ?? r.tagline,
    address: str(b.address, 300) ?? r.address,
    phone: str(b.phone, 40) ?? r.phone,
    currency: str(b.currency, 4) || r.currency,
    theme: b.theme && typeof b.theme === 'object' ? JSON.stringify({
      primary: str(b.theme.primary, 20), accent: str(b.theme.accent, 20), font: str(b.theme.font, 40), dark: !!b.theme.dark,
    }) : r.theme,
    template: r.template,
  };
  // Changing the menu style is a studio (company) decision.
  if (isStudio(req.user) && TEMPLATES.includes(b.template)) next.template = b.template;
  run(`UPDATE restaurants SET name=?, tagline=?, address=?, phone=?, currency=?, theme=?, template=?, updated_at=datetime('now') WHERE id=?`,
    next.name, next.tagline, next.address, next.phone, next.currency, next.theme, next.template, r.id);
  res.json({ menu: fullMenu(req, r.id) });
});

router.post('/:id/brand/:kind', requireMenuAccess, imageUpload.single('image'), async (req, res) => {
  const r = restaurantOr404(req.params.id);
  const kind = req.params.kind === 'cover' ? 'cover' : 'logo';
  if (!req.file) throw httpError(400, 'No image received');
  const url = await saveImage(r.id, 'brand', req.file.buffer);
  removeFile(r[kind]);
  run(`UPDATE restaurants SET ${kind} = ?, updated_at = datetime('now') WHERE id = ?`, url, r.id);
  res.json({ menu: fullMenu(req, r.id) });
});

// Categories
router.post('/:id/categories', requireMenuAccess, (req, res) => {
  restaurantOr404(req.params.id);
  const name = str(req.body?.name, 80);
  if (!name) throw httpError(400, 'Category name required');
  const pos = one('SELECT COALESCE(MAX(position), -1) + 1 AS n FROM categories WHERE restaurant_id = ?', req.params.id).n;
  const { lastInsertRowid } = run('INSERT INTO categories (restaurant_id, name, position) VALUES (?, ?, ?)', req.params.id, name, pos);
  touchRestaurant(req.params.id);
  res.status(201).json({ category: { id: Number(lastInsertRowid), name, position: pos, items: [] } });
});

router.patch('/:id/categories/:cid', requireMenuAccess, (req, res) => {
  const c = categoryOr404(req.params.id, req.params.cid);
  run('UPDATE categories SET name = ?, description = ? WHERE id = ?', str(req.body?.name, 80) || c.name,
    req.body?.description !== undefined ? str(req.body.description, 120) : c.description, c.id);
  touchRestaurant(req.params.id);
  res.json({ ok: true });
});

router.delete('/:id/categories/:cid', requireMenuAccess, (req, res) => {
  const c = categoryOr404(req.params.id, req.params.cid);
  for (const it of all('SELECT image, frames, model FROM items WHERE category_id = ?', c.id)) deleteItemFiles(it);
  run('DELETE FROM categories WHERE id = ?', c.id);
  touchRestaurant(req.params.id);
  res.json({ ok: true });
});

router.post('/:id/categories/:cid/image', requireMenuAccess, imageUpload.single('image'), async (req, res) => {
  const c = categoryOr404(req.params.id, req.params.cid);
  if (!req.file) throw httpError(400, 'No image received');
  const url = await saveImage(req.params.id, 'dish', req.file.buffer);
  removeFile(c.image);
  run('UPDATE categories SET image = ? WHERE id = ?', url, c.id);
  touchRestaurant(req.params.id);
  res.json({ menu: fullMenu(req, req.params.id) });
});

router.delete('/:id/categories/:cid/image', requireMenuAccess, (req, res) => {
  const c = categoryOr404(req.params.id, req.params.cid);
  removeFile(c.image);
  run('UPDATE categories SET image = NULL WHERE id = ?', c.id);
  res.json({ menu: fullMenu(req, req.params.id) });
});

/** Body: { categories: [catId...], items: { [catId]: [itemId...] } } */
router.post('/:id/reorder', requireMenuAccess, (req, res) => {
  const rid = req.params.id;
  tx(() => {
    (req.body?.categories || []).forEach((cid, i) => run('UPDATE categories SET position = ? WHERE id = ? AND restaurant_id = ?', i, cid, rid));
    for (const [cid, ids] of Object.entries(req.body?.items || {})) {
      if (!one('SELECT 1 FROM categories WHERE id = ? AND restaurant_id = ?', cid, rid)) continue;
      (ids || []).forEach((iid, i) => run('UPDATE items SET position = ?, category_id = ? WHERE id = ? AND restaurant_id = ?', i, cid, iid, rid));
    }
  });
  touchRestaurant(rid);
  res.json({ ok: true });
});

// Items (dishes)
router.post('/:id/items', requireMenuAccess, (req, res) => {
  const b = req.body || {};
  const cat = categoryOr404(req.params.id, b.categoryId);
  const name = str(b.name, 120);
  if (!name) throw httpError(400, 'Dish name required');
  const pos = one('SELECT COALESCE(MAX(position), -1) + 1 AS n FROM items WHERE category_id = ?', cat.id).n;
  const { lastInsertRowid } = run(
    `INSERT INTO items (restaurant_id, category_id, name, description, price, variants, tags, available, position, calories, prep_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    req.params.id, cat.id, name, str(b.description, 500) || '', priceOf(b.price), JSON.stringify(cleanVariants(b.variants)),
    JSON.stringify(cleanTags(b.tags)), b.available === false ? 0 : 1, pos, intOrNull(b.calories), intOrNull(b.prepTime),
  );
  touchRestaurant(req.params.id);
  res.status(201).json({ item: serializeItem(one('SELECT * FROM items WHERE id = ?', lastInsertRowid)) });
});

router.patch('/:id/items/:iid', requireMenuAccess, (req, res) => {
  const it = itemOr404(req.params.id, req.params.iid);
  const b = req.body || {};
  const categoryId = b.categoryId !== undefined ? categoryOr404(req.params.id, b.categoryId).id : it.category_id;
  run(`UPDATE items SET name=?, description=?, price=?, variants=?, tags=?, available=?, category_id=?, calories=?, prep_time=? WHERE id=?`,
    str(b.name, 120) || it.name,
    b.description !== undefined ? str(b.description, 500) : it.description,
    b.price !== undefined ? priceOf(b.price) : it.price,
    b.variants !== undefined ? JSON.stringify(cleanVariants(b.variants)) : it.variants,
    b.tags !== undefined ? JSON.stringify(cleanTags(b.tags)) : it.tags,
    b.available !== undefined ? (b.available ? 1 : 0) : it.available,
    categoryId,
    b.calories !== undefined ? intOrNull(b.calories) : it.calories,
    b.prepTime !== undefined ? intOrNull(b.prepTime) : it.prep_time,
    it.id);
  touchRestaurant(req.params.id);
  res.json({ item: serializeItem(one('SELECT * FROM items WHERE id = ?', it.id)) });
});

function deleteItemFiles(it) {
  removeFile(it.image);
  removeFile(it.model);
  for (const f of JSON.parse(it.frames || '[]')) removeFile(f);
}

router.delete('/:id/items/:iid', requireMenuAccess, (req, res) => {
  const it = itemOr404(req.params.id, req.params.iid);
  deleteItemFiles(it);
  run('DELETE FROM items WHERE id = ?', it.id);
  touchRestaurant(req.params.id);
  res.json({ ok: true });
});

// Dish media: photo, 360 frames (photos taken around the dish), 3D model
router.post('/:id/items/:iid/image', requireMenuAccess, imageUpload.single('image'), async (req, res) => {
  const it = itemOr404(req.params.id, req.params.iid);
  if (!req.file) throw httpError(400, 'No image received');
  const url = await saveImage(req.params.id, 'dish', req.file.buffer);
  removeFile(it.image);
  run('UPDATE items SET image = ?, image_credit = NULL WHERE id = ?', url, it.id);
  touchRestaurant(req.params.id);
  res.json({ item: serializeItem(one('SELECT * FROM items WHERE id = ?', it.id)) });
});

router.delete('/:id/items/:iid/image', requireMenuAccess, (req, res) => {
  const it = itemOr404(req.params.id, req.params.iid);
  removeFile(it.image);
  run('UPDATE items SET image = NULL, image_credit = NULL WHERE id = ?', it.id);
  res.json({ item: serializeItem(one('SELECT * FROM items WHERE id = ?', it.id)) });
});

// Real food photos found online (Pexels / Wikimedia Commons)
router.get('/:id/photo-search', requireMenuAccess, async (req, res) => {
  const q = str(req.query.q, 80);
  if (!q) throw httpError(400, 'Type a dish name to search');
  res.json({ source: photoSource(), photos: await searchPhotos(q, 12) });
});

async function saveFoundPhoto(restaurantId, itemRow, buffer, credit) {
  const url = await saveImage(restaurantId, 'dish', buffer);
  removeFile(itemRow.image);
  run('UPDATE items SET image = ?, image_credit = ? WHERE id = ?', url, str(credit, 200), itemRow.id);
}

router.post('/:id/items/:iid/image-from-url', requireMenuAccess, async (req, res) => {
  const it = itemOr404(req.params.id, req.params.iid);
  await saveFoundPhoto(req.params.id, it, await downloadPhoto(String(req.body?.url || '')), req.body?.credit);
  touchRestaurant(req.params.id);
  res.json({ item: serializeItem(one('SELECT * FROM items WHERE id = ?', it.id)) });
});

/** Fill every dish that has no photo with the best real photo found for its name. */
router.post('/:id/autofill-photos', requireMenuAccess, (req, res) => {
  restaurantOr404(req.params.id);
  const missing = all('SELECT * FROM items WHERE restaurant_id = ? AND image IS NULL ORDER BY category_id, position', req.params.id);
  const rid = req.params.id;
  const job = startAutofill(rid, missing, async (item, buffer, credit) => {
    // Re-check: the dish may have been given a photo or deleted meanwhile.
    const fresh = one('SELECT * FROM items WHERE id = ?', item.id);
    if (fresh && !fresh.image) { await saveFoundPhoto(rid, fresh, buffer, credit); touchRestaurant(rid); }
  });
  res.status(202).json({ job });
});

router.get('/:id/autofill-photos', requireMenuAccess, (req, res) => {
  res.json({ job: getAutofillJob(req.params.id) });
});

router.post('/:id/items/:iid/frames', requireMenuAccess, imageUpload.array('frames', 72), async (req, res) => {
  const it = itemOr404(req.params.id, req.params.iid);
  if (!req.files || req.files.length < 2) throw httpError(400, 'Upload at least 2 photos taken around the dish');
  // Keep upload order (client sorts by filename / capture order).
  const urls = [];
  for (const f of req.files) urls.push(await saveImage(req.params.id, 'frames', f.buffer));
  for (const old of JSON.parse(it.frames || '[]')) removeFile(old);
  run('UPDATE items SET frames = ? WHERE id = ?', JSON.stringify(urls), it.id);
  // Use the first frame as the dish photo when none exists.
  if (!it.image) run('UPDATE items SET image = ? WHERE id = ?', await saveImage(req.params.id, 'dish', req.files[0].buffer), it.id);
  touchRestaurant(req.params.id);
  res.json({ item: serializeItem(one('SELECT * FROM items WHERE id = ?', it.id)) });
});

router.delete('/:id/items/:iid/frames', requireMenuAccess, (req, res) => {
  const it = itemOr404(req.params.id, req.params.iid);
  for (const old of JSON.parse(it.frames || '[]')) removeFile(old);
  run(`UPDATE items SET frames = '[]' WHERE id = ?`, it.id);
  res.json({ item: serializeItem(one('SELECT * FROM items WHERE id = ?', it.id)) });
});

router.post('/:id/items/:iid/model', requireMenuAccess, modelUpload.single('model'), (req, res) => {
  const it = itemOr404(req.params.id, req.params.iid);
  if (!req.file) throw httpError(400, 'Upload a .glb 3D model');
  if (req.file.buffer.subarray(0, 4).toString('ascii') !== 'glTF') throw httpError(400, 'Only binary .glb models are supported');
  const url = saveRaw(req.params.id, 'models', req.file.buffer, 'glb');
  removeFile(it.model);
  run('UPDATE items SET model = ? WHERE id = ?', url, it.id);
  touchRestaurant(req.params.id);
  res.json({ item: serializeItem(one('SELECT * FROM items WHERE id = ?', it.id)) });
});

router.delete('/:id/items/:iid/model', requireMenuAccess, (req, res) => {
  const it = itemOr404(req.params.id, req.params.iid);
  removeFile(it.model);
  run('UPDATE items SET model = NULL WHERE id = ?', it.id);
  res.json({ item: serializeItem(one('SELECT * FROM items WHERE id = ?', it.id)) });
});

// Offers
function offerValues(b, existing = {}) {
  const kind = ['percent', 'flat', 'text'].includes(b.kind) ? b.kind : existing.kind || 'text';
  let value = b.value !== undefined ? Number(b.value) || 0 : existing.value || 0;
  if (kind === 'percent') value = Math.min(Math.max(value, 0), 100);
  const ids = b.itemIds !== undefined ? (Array.isArray(b.itemIds) ? b.itemIds.map(Number).filter(Boolean) : []) : JSON.parse(existing.item_ids || '[]');
  const date = (v, old) => (v === undefined ? old ?? null : v ? new Date(v).toISOString() : null);
  return {
    title: str(b.title, 100) || existing.title,
    description: b.description !== undefined ? str(b.description, 300) : existing.description || '',
    kind, value, item_ids: JSON.stringify(ids),
    code: b.code !== undefined ? str(b.code, 30) : existing.code || '',
    starts_at: date(b.startsAt, existing.starts_at),
    ends_at: date(b.endsAt, existing.ends_at),
    active: b.active !== undefined ? (b.active ? 1 : 0) : existing.active ?? 1,
  };
}

router.post('/:id/offers', requireMenuAccess, (req, res) => {
  restaurantOr404(req.params.id);
  const v = offerValues(req.body || {});
  if (!v.title) throw httpError(400, 'Offer title required');
  const { lastInsertRowid } = run(
    `INSERT INTO offers (restaurant_id, title, description, kind, value, item_ids, code, starts_at, ends_at, active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    req.params.id, v.title, v.description, v.kind, v.value, v.item_ids, v.code, v.starts_at, v.ends_at, v.active,
  );
  touchRestaurant(req.params.id);
  res.status(201).json({ offer: serializeOffer(one('SELECT * FROM offers WHERE id = ?', lastInsertRowid)) });
});

router.patch('/:id/offers/:oid', requireMenuAccess, (req, res) => {
  const o = one('SELECT * FROM offers WHERE id = ? AND restaurant_id = ?', req.params.oid, req.params.id);
  if (!o) throw httpError(404, 'Offer not found');
  const v = offerValues(req.body || {}, o);
  run(`UPDATE offers SET title=?, description=?, kind=?, value=?, item_ids=?, code=?, starts_at=?, ends_at=?, active=? WHERE id=?`,
    v.title, v.description, v.kind, v.value, v.item_ids, v.code, v.starts_at, v.ends_at, v.active, o.id);
  touchRestaurant(req.params.id);
  res.json({ offer: serializeOffer(one('SELECT * FROM offers WHERE id = ?', o.id)) });
});

router.delete('/:id/offers/:oid', requireMenuAccess, (req, res) => {
  run('DELETE FROM offers WHERE id = ? AND restaurant_id = ?', req.params.oid, req.params.id);
  touchRestaurant(req.params.id);
  res.json({ ok: true });
});

export default router;
