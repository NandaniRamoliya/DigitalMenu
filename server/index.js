import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import { config, ROOT, UPLOAD_DIR } from './config.js';
import { one } from './db.js';
import { ensureAdminUser, loadUser } from './auth.js';
import authRoutes from './routes/auth.js';
import menuRoutes from './routes/menus.js';
import panelRoutes from './routes/panel.js';
import publicRoutes from './routes/public.js';

ensureAdminUser();

const app = express();
app.set('trust proxy', true);
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(loadUser);

app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.use('/api/auth', authRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/menus', menuRoutes);
if (config.ownerPanelEnabled) app.use('/api/panel', panelRoutes);
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '30d', immutable: true, fallthrough: false }));

// Built frontend (npm run build). In development Vite serves it instead.
const dist = path.join(ROOT, 'dist');
if (fs.existsSync(dist)) {
  const indexHtml = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  app.use(express.static(dist, { index: false, maxAge: '1h' }));
  app.get('/{*splat}', (req, res) => {
    let html = indexHtml;
    // Nice link previews when a menu link is shared on WhatsApp/Instagram etc.
    const m = req.path.match(/^\/m\/([^/]+)/);
    const r = m && one(`SELECT name, tagline, cover, logo FROM restaurants WHERE slug = ? AND status = 'published'`, m[1]);
    if (r) {
      const img = r.cover || r.logo;
      const meta = [
        `<meta property="og:title" content="${esc(r.name)} — Menu">`,
        `<meta property="og:description" content="${esc(r.tagline || `View the ${r.name} menu`)}">`,
        img ? `<meta property="og:image" content="${esc((config.publicBaseUrl || `${req.protocol}://${req.get('host')}`) + img)}">` : '',
      ].join('');
      html = html.replace(/<title>.*?<\/title>/, `<title>${esc(r.name)} — Menu</title>${meta}`);
    }
    res.type('html').send(html);
  });
}

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  const status = err.status || (err.code === 'LIMIT_FILE_SIZE' ? 413 : 500);
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? 'Something went wrong' : err.message });
});

app.listen(config.port, () => {
  console.log(`DigitalMenu running on http://localhost:${config.port}`);
});
