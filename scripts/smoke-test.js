// End-to-end API smoke test: boots the server on a temp data dir and walks the whole flow
// (login → create → upload photo → OCR extract → edit → offer → owner panel → publish → public + QR).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import assert from 'node:assert/strict';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dm-smoke-'));
const port = 3900 + Math.floor(Math.random() * 90);
const base = `http://localhost:${port}`;
const server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/index.js'], {
  env: { ...process.env, DATA_DIR: dataDir, PORT: String(port), EXTRACT_ENGINE: 'ocr', ADMIN_PASSWORD: 'smoke-pass-1' },
  stdio: ['ignore', 'pipe', 'inherit'],
});
await new Promise((res) => server.stdout.on('data', (d) => String(d).includes('running') && res()));

const jar = {};
async function call(who, method, url, body) {
  const headers = jar[who] ? { cookie: jar[who] } : {};
  let payload;
  if (body instanceof FormData) payload = body;
  else if (body) { headers['content-type'] = 'application/json'; payload = JSON.stringify(body); }
  const res = await fetch(base + url, { method, headers, body: payload });
  const set = res.headers.get('set-cookie');
  if (set) jar[who] = set.split(';')[0];
  const type = res.headers.get('content-type') || '';
  return { status: res.status, data: type.includes('json') ? await res.json() : await res.arrayBuffer(), type };
}
const ok = (r, s = 200) => { assert.equal(r.status, s, JSON.stringify(r.data)); return r.data; };

try {
  ok(await call('admin', 'POST', '/api/auth/login', { email: 'admin@digitalmenu.local', password: 'smoke-pass-1' }));
  const { menu } = ok(await call('admin', 'POST', '/api/menus', { name: 'Test Cafe', template: 'simple' }), 201);

  // Sample menu photo
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="520"><rect width="100%" height="100%" fill="#fff"/>
    ${[['STARTERS', ''], ['Paneer Tikka', '220'], ['Chicken Wings', '260'], ['DRINKS', ''], ['Masala Chai', '40'], ['Cold Coffee', '120 / 160']]
      .map(([n, p], i) => `<text x="60" y="${80 + i * 75}" font-family="DejaVu Sans" font-size="40" ${p ? '' : 'font-weight="700"'}>${n}</text><text x="940" y="${80 + i * 75}" text-anchor="end" font-family="DejaVu Sans" font-size="40">${p}</text>`).join('')}</svg>`;
  const jpg = await sharp(Buffer.from(svg)).jpeg().toBuffer();
  const fd = new FormData();
  fd.append('photos', new Blob([jpg], { type: 'image/jpeg' }), 'menu.jpg');
  ok(await call('admin', 'POST', `/api/menus/${menu.id}/photos`, fd), 201);

  const { jobId } = ok(await call('admin', 'POST', `/api/menus/${menu.id}/extract`, { engine: 'ocr' }), 202);
  let job;
  for (let i = 0; i < 120; i++) {
    ({ job } = ok(await call('admin', 'GET', `/api/menus/${menu.id}/extract/${jobId}`)));
    if (job.status !== 'running') break;
    await new Promise((r) => setTimeout(r, 500));
  }
  assert.equal(job.status, 'done', job.error);
  let full = ok(await call('admin', 'GET', `/api/menus/${menu.id}`)).menu;
  const names = full.categories.flatMap((c) => c.items.map((i) => i.name));
  console.log('extracted:', full.categories.map((c) => `${c.name}(${c.items.map((i) => `${i.name} ${i.price}`).join(', ')})`).join(' | '));
  assert.ok(names.includes('Paneer Tikka') && names.includes('Cold Coffee'), 'OCR should find dishes');
  const coffee = full.categories.flatMap((c) => c.items).find((i) => i.name === 'Cold Coffee');
  assert.equal(coffee.variants.length, 2);

  // Restaurant owner panel
  ok(await call('admin', 'POST', `/api/menus/${menu.id}/owners`, { email: 'owner@test.cafe', password: 'owner-pass-1' }), 201);
  ok(await call('owner', 'POST', '/api/auth/login', { email: 'owner@test.cafe', password: 'owner-pass-1' }));
  const { restaurant } = ok(await call('owner', 'GET', '/api/panel/restaurant'));
  assert.equal(restaurant.id, menu.id);
  const chai = full.categories.flatMap((c) => c.items).find((i) => i.name === 'Masala Chai');
  ok(await call('owner', 'PATCH', `/api/menus/${menu.id}/items/${chai.id}`, { price: 45, available: false, calories: 120, prepTime: 5 }));
  const cat = full.categories[0];
  ok(await call('owner', 'PATCH', `/api/menus/${menu.id}/categories/${cat.id}`, { description: 'Hot & fresh' }));
  assert.equal(ok(await call('owner', 'GET', `/api/menus/${menu.id}/autofill-photos`)).job, null);
  assert.equal((await call('owner', 'GET', `/api/menus/${menu.id}/photo-search`)).status, 400, 'empty photo search rejected');
  assert.equal((await call('owner', 'POST', `/api/menus/${menu.id}/items/${chai.id}/image-from-url`, { url: 'https://evil.example.com/x.jpg' })).status, 400, 'only allowed photo hosts');
  ok(await call('owner', 'POST', `/api/menus/${menu.id}/offers`, { title: 'Happy hour', kind: 'percent', value: 20 }), 201);
  assert.equal((await call('owner', 'GET', '/api/menus')).status, 403, 'owner must not list all menus');
  assert.equal((await call('owner', 'POST', `/api/menus/${menu.id}/publish`)).status, 403, 'owner cannot publish');
  const other = ok(await call('admin', 'POST', '/api/menus', { name: 'Other' }), 201).menu;
  assert.equal((await call('owner', 'GET', `/api/menus/${other.id}`)).status, 403, 'owner cannot see other restaurants');
  ok(await call('owner', 'PATCH', `/api/menus/${menu.id}`, { template: '3d', tagline: 'Fresh daily' }));
  full = ok(await call('admin', 'GET', `/api/menus/${menu.id}`)).menu;
  assert.equal(full.template, 'simple', 'owner cannot change template');
  assert.equal(full.tagline, 'Fresh daily');

  // Public visibility
  assert.equal((await call('anon', 'GET', `/api/public/menus/${menu.slug}`)).status, 404, 'draft hidden from public');
  ok(await call('admin', 'POST', `/api/menus/${menu.id}/publish`));
  const pub = ok(await call('anon', 'GET', `/api/public/menus/${menu.slug}`));
  const pubChai = pub.menu.categories.flatMap((c) => c.items).find((i) => i.name === 'Masala Chai');
  assert.equal(pubChai.calories, 120); assert.equal(pubChai.prepTime, 5); assert.equal(pubChai.price, 45);
  assert.equal(pub.menu.categories.find((c) => c.id === cat.id).description, 'Hot & fresh');
  assert.equal(pub.menu.offers.length, 1);
  assert.ok(pub.url.endsWith(`/m/${menu.slug}`));
  const png = await call('anon', 'GET', `/api/public/menus/${menu.slug}/qr.png`);
  assert.equal(png.type, 'image/png');
  const svgQr = await call('anon', 'GET', `/api/public/menus/${menu.slug}/qr.svg`);
  assert.ok(svgQr.type.startsWith('image/svg'));

  console.log('✓ smoke test passed');
} finally {
  server.kill();
  fs.rmSync(dataDir, { recursive: true, force: true });
}
