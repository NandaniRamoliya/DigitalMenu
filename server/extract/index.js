import { config } from '../config.js';
import { all, run, one, tx, touchRestaurant } from '../db.js';
import { fileFromUrl } from '../uploads.js';
import { claudeConfigured, extractWithClaude } from './claude.js';
import { extractWithOcr } from './ocr.js';

export function availableEngines() {
  return { claude: claudeConfigured(), ocr: true, default: resolveEngine() };
}

export function resolveEngine(requested) {
  const want = requested || config.extractEngine;
  if (want === 'claude') return 'claude';
  if (want === 'ocr') return 'ocr';
  return claudeConfigured() ? 'claude' : 'ocr';
}

/**
 * Starts a background extraction job for a restaurant's uploaded menu photos.
 * mode 'replace' wipes existing categories/items; 'append' adds to them.
 */
export function startExtraction(restaurantId, { engine, mode = 'replace' } = {}) {
  const photos = all('SELECT * FROM menu_photos WHERE restaurant_id = ? ORDER BY position, id', restaurantId);
  if (!photos.length) throw Object.assign(new Error('Upload at least one menu photo first'), { status: 400 });
  const chosen = resolveEngine(engine);
  if (chosen === 'claude' && !claudeConfigured()) {
    throw Object.assign(new Error('AI extraction is not configured (set ANTHROPIC_API_KEY)'), { status: 400 });
  }
  const { lastInsertRowid: jobId } = run(
    'INSERT INTO extraction_jobs (restaurant_id, engine, mode, progress) VALUES (?, ?, ?, ?)',
    restaurantId, chosen, mode, 'Starting',
  );
  const files = photos.map((p) => fileFromUrl(p.file)).filter(Boolean);
  const progress = (msg) => run('UPDATE extraction_jobs SET progress = ? WHERE id = ?', msg, jobId);

  (async () => {
    try {
      const result = chosen === 'claude' ? await extractWithClaude(files, progress) : await extractWithOcr(files, progress);
      const summary = saveExtraction(restaurantId, result, mode);
      run(`UPDATE extraction_jobs SET status='done', progress='Done', summary=?, finished_at=datetime('now') WHERE id=?`,
        JSON.stringify(summary), jobId);
    } catch (err) {
      console.error('[extract] job', jobId, 'failed:', err);
      run(`UPDATE extraction_jobs SET status='failed', error=?, finished_at=datetime('now') WHERE id=?`,
        String(err?.message || err), jobId);
    }
  })();

  return Number(jobId);
}

export function saveExtraction(restaurantId, result, mode) {
  return tx(() => {
    if (mode === 'replace') {
      run('DELETE FROM items WHERE restaurant_id = ?', restaurantId);
      run('DELETE FROM categories WHERE restaurant_id = ?', restaurantId);
    }
    const r = one('SELECT name, currency FROM restaurants WHERE id = ?', restaurantId);
    if (result.currency_symbol && r.currency === '₹' && result.currency_symbol !== '₹') {
      run('UPDATE restaurants SET currency = ? WHERE id = ?', result.currency_symbol.slice(0, 4), restaurantId);
    }
    let catPos = one('SELECT COALESCE(MAX(position), -1) + 1 AS n FROM categories WHERE restaurant_id = ?', restaurantId).n;
    let items = 0;
    for (const cat of result.categories) {
      // In append mode, merge into an existing category with the same name.
      let catId = mode === 'append'
        ? one('SELECT id FROM categories WHERE restaurant_id = ? AND lower(name) = lower(?)', restaurantId, cat.name)?.id
        : null;
      if (!catId) {
        catId = Number(run('INSERT INTO categories (restaurant_id, name, position) VALUES (?, ?, ?)',
          restaurantId, cat.name.trim().slice(0, 80) || 'Menu', catPos++).lastInsertRowid);
      }
      let pos = one('SELECT COALESCE(MAX(position), -1) + 1 AS n FROM items WHERE category_id = ?', catId).n;
      for (const it of cat.items) {
        if (!it.name?.trim()) continue;
        run(`INSERT INTO items (restaurant_id, category_id, name, description, price, variants, tags, position)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          restaurantId, catId, it.name.trim().slice(0, 120), (it.description || '').trim().slice(0, 500),
          it.price ?? null, JSON.stringify(it.variants || []), JSON.stringify([...new Set(it.tags || [])]), pos++);
        items++;
      }
    }
    touchRestaurant(restaurantId);
    return { categories: result.categories.length, items, detectedName: result.restaurant_name };
  });
}
