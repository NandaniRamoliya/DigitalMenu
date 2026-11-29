import { Router } from 'express';
import QRCode from 'qrcode';
import { loadMenu, one } from '../db.js';
import { canAccessRestaurant } from '../auth.js';
import { config } from '../config.js';

const router = Router();

export function baseUrl(req) {
  return config.publicBaseUrl || `${req.protocol}://${req.get('host')}`;
}

export const menuUrl = (req, slug) => `${baseUrl(req)}/m/${slug}`;

function findVisible(req) {
  const r = one('SELECT id, slug, status FROM restaurants WHERE slug = ?', req.params.slug);
  if (!r) return null;
  // Drafts are visible only to signed-in staff/owners (preview before publishing).
  if (r.status !== 'published' && !canAccessRestaurant(req.user, r.id)) return null;
  return r;
}

/** Customer-facing menu data. */
router.get('/menus/:slug', (req, res) => {
  const r = findVisible(req);
  if (!r) return res.status(404).json({ error: 'Menu not found' });
  const menu = loadMenu(r.id, { publicOnly: true });
  // Revalidate every time (cheap 304 via ETag) so price / sold-out changes show instantly.
  res.set('Cache-Control', r.status === 'published' ? 'no-cache' : 'no-store');
  res.json({ menu, preview: r.status !== 'published', url: menuUrl(req, r.slug) });
});

router.get('/menus/:slug/qr.:format', async (req, res) => {
  const r = one('SELECT slug FROM restaurants WHERE slug = ?', req.params.slug);
  if (!r) return res.status(404).end();
  const url = menuUrl(req, r.slug);
  const opts = { margin: 2, errorCorrectionLevel: 'M', color: { dark: '#111111', light: '#ffffff' } };
  const download = req.query.download ? `attachment; filename="menu-qr-${r.slug}.${req.params.format}"` : 'inline';
  res.set('Content-Disposition', download);
  if (req.params.format === 'svg') {
    res.type('image/svg+xml').send(await QRCode.toString(url, { ...opts, type: 'svg' }));
  } else if (req.params.format === 'png') {
    const width = Math.min(Math.max(Number(req.query.size) || 1024, 128), 4096);
    res.type('image/png').send(await QRCode.toBuffer(url, { ...opts, width }));
  } else {
    res.status(400).json({ error: 'Use .png or .svg' });
  }
});

export default router;
