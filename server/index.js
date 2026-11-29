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

// Lets the web app detect when some other program is answering on the API port.
app.use('/api', (_req, res, next) => { res.set('X-App', 'digitalmenu'); next(); });
app.get('/api/health', (_req, res) => res.json({ ok: true, app: 'digitalmenu' }));
app.use('/api/auth', authRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/menus', menuRoutes);
if (config.ownerPanelEnabled) app.use('/api/panel', panelRoutes);
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '30d', immutable: true, fallthrough: false }));

// Built frontend (npm run build). In development Vite serves it instead.
const dist = path.join(ROOT, 'dist');
if (fs.existsSync(dist)) {
  // Re-read when the file changes, so `npm run build` doesn't need a server restart.
  let cached = { mtime: 0, html: '' };
  const readIndex = () => {
    const file = path.join(dist, 'index.html');
    const { mtimeMs } = fs.statSync(file);
    if (mtimeMs !== cached.mtime) cached = { mtime: mtimeMs, html: fs.readFileSync(file, 'utf8') };
    return cached.html;
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  app.use(express.static(dist, { index: false, maxAge: '1h' }));
  app.get('/{*splat}', (req, res) => {
    let html = readIndex();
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

// Development (no build yet): pages are served by Vite. Send page requests there, so a menu link or
// QR code that points at the API port still opens the menu instead of "Cannot GET".
if (!fs.existsSync(dist)) {
  const devPort = process.env.DEV_CLIENT_PORT || 5173;
  app.get('/{*splat}', (req, res) => {
    res.redirect(302, `${req.protocol}://${req.hostname}:${devPort}${req.originalUrl}`);
  });
}

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  const status = err.status || (err.code === 'LIMIT_FILE_SIZE' ? 413 : 500);
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? 'Something went wrong' : err.message });
});

const server = app.listen(config.port, () => {
  console.log(`DigitalMenu API running on http://localhost:${config.port}`);
});
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\nPort ${config.port} is already used by another program.`
      + `\nStop that program, or set a different PORT in .env (e.g. PORT=4611) and restart.\n`);
    process.exit(1);
  }
  throw err;
});
