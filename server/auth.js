import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { one, run } from './db.js';

const COOKIE = 'dm_session';

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password, stored) {
  const [, salt, hash] = String(stored).split('$');
  if (!salt || !hash) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
}

export function publicUser(u) {
  return u && { id: u.id, email: u.email, name: u.name, role: u.role, restaurantId: u.restaurant_id };
}

export function setSession(res, user) {
  const token = jwt.sign({ uid: user.id }, config.jwtSecret, { expiresIn: '14d' });
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProd && config.publicBaseUrl.startsWith('https'),
    maxAge: 14 * 24 * 3600 * 1000,
  });
}

export function clearSession(res) {
  res.clearCookie(COOKIE);
}

/** Attaches req.user when a valid session cookie is present. Never rejects. */
export function loadUser(req, _res, next) {
  const token = req.cookies?.[COOKIE];
  if (token) {
    try {
      const { uid } = jwt.verify(token, config.jwtSecret);
      req.user = one('SELECT * FROM users WHERE id = ?', uid) || null;
    } catch {
      req.user = null;
    }
  }
  next();
}

export function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please log in' });
  next();
}

/** Company-side roles (the people creating menus from photos). */
export function requireStudio(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please log in' });
  if (!['admin', 'staff'].includes(req.user.role)) return res.status(403).json({ error: 'Studio access only' });
  next();
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Admin only' });
  next();
}

export function canAccessRestaurant(user, restaurantId) {
  if (!user) return false;
  if (user.role === 'admin' || user.role === 'staff') return true;
  return user.role === 'owner' && Number(user.restaurant_id) === Number(restaurantId);
}

/** Guard for /api/menus/:id/* content routes shared by the studio and the owner panel. */
export function requireMenuAccess(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please log in' });
  if (req.user.role === 'owner' && !config.ownerPanelEnabled) {
    return res.status(403).json({ error: 'Owner panel is disabled' });
  }
  if (!canAccessRestaurant(req.user, req.params.id)) return res.status(403).json({ error: 'No access to this menu' });
  next();
}

export function ensureAdminUser() {
  const exists = one(`SELECT id FROM users WHERE role = 'admin' LIMIT 1`);
  if (exists) return;
  run(`INSERT INTO users (email, name, password_hash, role) VALUES (?, ?, ?, 'admin')`,
    config.adminEmail, 'Administrator', hashPassword(config.adminPassword));
  console.log(`[auth] Created admin user ${config.adminEmail}` +
    (process.env.ADMIN_PASSWORD ? '' : ` with default password "${config.adminPassword}" — change it (set ADMIN_PASSWORD before first run).`));
}
