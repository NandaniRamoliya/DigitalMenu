import { Router } from 'express';
import { one } from '../db.js';
import { clearSession, publicUser, setSession, verifyPassword } from '../auth.js';
import { config } from '../config.js';

const router = Router();

router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  const user = email && one('SELECT * FROM users WHERE email = ?', String(email).trim());
  if (!user || !verifyPassword(String(password || ''), user.password_hash)) {
    return res.status(401).json({ error: 'Wrong email or password' });
  }
  if (user.role === 'owner' && !config.ownerPanelEnabled) {
    return res.status(403).json({ error: 'The restaurant panel is not enabled yet' });
  }
  setSession(res, user);
  res.json({ user: publicUser(user) });
});

router.post('/logout', (_req, res) => {
  clearSession(res);
  res.json({ ok: true });
});

router.get('/me', (req, res) => {
  res.json({ user: publicUser(req.user) || null, ownerPanelEnabled: config.ownerPanelEnabled });
});

export default router;
