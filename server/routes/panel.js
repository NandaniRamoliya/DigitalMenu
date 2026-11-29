/**
 * Restaurant owner panel (separate module).
 * Owners edit their own menu through the shared /api/menus/:id content routes, which check access;
 * this router only adds owner-specific endpoints. Disable the whole module with ENABLE_OWNER_PANEL=false.
 */
import { Router } from 'express';
import { one, run, serializeRestaurant } from '../db.js';
import { hashPassword, requireAuth, verifyPassword } from '../auth.js';
import { menuUrl } from './public.js';

const router = Router();

router.use(requireAuth, (req, res, next) => {
  if (req.user.role !== 'owner') return res.status(403).json({ error: 'Restaurant owner accounts only' });
  next();
});

router.get('/restaurant', (req, res) => {
  const r = one('SELECT * FROM restaurants WHERE id = ?', req.user.restaurant_id);
  if (!r) return res.status(404).json({ error: 'Your restaurant was not found' });
  res.json({ restaurant: { ...serializeRestaurant(r), url: menuUrl(req, r.slug) } });
});

router.post('/password', (req, res) => {
  const { current, next } = req.body || {};
  if (!verifyPassword(String(current || ''), req.user.password_hash)) return res.status(400).json({ error: 'Current password is wrong' });
  if (String(next || '').length < 8) return res.status(400).json({ error: 'New password must be at least 8 characters' });
  run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(String(next)), req.user.id);
  res.json({ ok: true });
});

export default router;
