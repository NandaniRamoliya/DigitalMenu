// Creates a published demo restaurant with dishes, generated dish art, a 360° spin and an offer.
// Usage: npm run seed:demo  (safe to re-run: replaces the demo restaurant)
import sharp from 'sharp';
import { one, run } from '../server/db.js';
import { saveImage, removeRestaurantFiles } from '../server/uploads.js';
import { saveExtraction } from '../server/extract/index.js';

const SLUG = 'demo-spice-garden';

const menu = {
  restaurant_name: 'Spice Garden',
  currency_symbol: '₹',
  categories: [
    { name: 'Starters', items: [
      { name: 'Paneer Tikka', description: 'Char-grilled cottage cheese, peppers, mint chutney', price: 220, variants: [], tags: ['veg', 'bestseller'] },
      { name: 'Chicken 65', description: 'Crispy fried chicken tossed with curry leaves and red chilli', price: 260, variants: [], tags: ['non-veg', 'spicy'] },
      { name: 'Hara Bhara Kebab', description: 'Spinach, peas and potato patties', price: 180, variants: [], tags: ['veg'] },
    ] },
    { name: 'Main Course', items: [
      { name: 'Butter Chicken', description: 'Tandoori chicken in a silky tomato-butter gravy', price: 320, variants: [{ label: 'Half', price: 320 }, { label: 'Full', price: 520 }], tags: ['non-veg', 'chef-special'] },
      { name: 'Dal Makhani', description: 'Black lentils slow-cooked overnight', price: 240, variants: [], tags: ['veg'] },
      { name: 'Veg Biryani', description: 'Basmati rice, seasonal vegetables, saffron, raita', price: 260, variants: [], tags: ['veg', 'new'] },
    ] },
    { name: 'Beverages', items: [
      { name: 'Masala Chai', description: null, price: 40, variants: [], tags: ['veg'] },
      { name: 'Cold Coffee', description: 'With vanilla ice cream', price: 120, variants: [{ label: 'Regular', price: 120 }, { label: 'Large', price: 160 }], tags: ['veg'] },
    ] },
  ],
};

const COLORS = { 'Paneer Tikka': ['#f59e0b', '#b45309'], 'Chicken 65': ['#dc2626', '#7f1d1d'], 'Hara Bhara Kebab': ['#16a34a', '#14532d'], 'Butter Chicken': ['#ea580c', '#9a3412'], 'Dal Makhani': ['#7c2d12', '#431407'], 'Veg Biryani': ['#facc15', '#a16207'], 'Masala Chai': ['#a16207', '#57340a'], 'Cold Coffee': ['#a8a29e', '#57534e'] };

/** Procedural top-down "dish" art: plate, food, garnish dots. angle rotates the garnish for 360 frames. */
function dishSvg(name, angle = 0) {
  const [a, b] = COLORS[name] || ['#f97316', '#9a3412'];
  let seed = [...name].reduce((s, c) => s + c.charCodeAt(0), 0);
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const dots = Array.from({ length: 26 }, () => {
    const r = 40 + rnd() * 180; const t = rnd() * Math.PI * 2;
    return `<circle cx="${400 + Math.cos(t) * r}" cy="${400 + Math.sin(t) * r}" r="${6 + rnd() * 14}" fill="${rnd() > .5 ? '#22c55e' : '#fef3c7'}" opacity=".85"/>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800">
    <defs><radialGradient id="f" cx="45%" cy="40%"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient>
    <radialGradient id="t" cx="50%" cy="50%"><stop offset="0" stop-color="#5b3a1e"/><stop offset="1" stop-color="#2a1a0c"/></radialGradient></defs>
    <rect width="800" height="800" fill="url(#t)"/>
    <circle cx="400" cy="410" r="330" fill="#000" opacity=".35"/>
    <circle cx="400" cy="400" r="330" fill="#f8f6f1"/><circle cx="400" cy="400" r="270" fill="#ece8df"/>
    <circle cx="400" cy="400" r="250" fill="url(#f)"/>
    <g transform="rotate(${angle} 400 400)">${dots}</g>
  </svg>`;
}

const toPng = (svg) => sharp(Buffer.from(svg)).png().toBuffer();

const old = one('SELECT id FROM restaurants WHERE slug = ?', SLUG);
if (old) { run('DELETE FROM restaurants WHERE id = ?', old.id); removeRestaurantFiles(old.id); }

const { lastInsertRowid } = run(
  `INSERT INTO restaurants (slug, name, tagline, address, phone, template, theme, status, published_at)
   VALUES (?, 'Spice Garden', 'Authentic North Indian kitchen', 'MG Road, Surat', '+91 98765 43210', '3d', ?, 'published', datetime('now'))`,
  SLUG, JSON.stringify({ primary: '#f97316' }),
);
const rid = Number(lastInsertRowid);
saveExtraction(rid, menu, 'replace');

for (const it of menu.categories.flatMap((c) => c.items)) {
  const row = one('SELECT id FROM items WHERE restaurant_id = ? AND name = ?', rid, it.name);
  run('UPDATE items SET image = ? WHERE id = ?', await saveImage(rid, 'dish', await toPng(dishSvg(it.name))), row.id);
}
// 360° spin for the signature dish (24 frames)
const bc = one(`SELECT id FROM items WHERE restaurant_id = ? AND name = 'Butter Chicken'`, rid);
const frames = [];
for (let i = 0; i < 24; i++) frames.push(await saveImage(rid, 'frames', await toPng(dishSvg('Butter Chicken', i * 15))));
run('UPDATE items SET frames = ? WHERE id = ?', JSON.stringify(frames), bc.id);

run(`INSERT INTO offers (restaurant_id, title, description, kind, value, item_ids, code) VALUES (?, 'Weekend Feast', '15% off all main course dishes', 'percent', 15, ?, 'FEAST15')`,
  rid, JSON.stringify([bc.id]));
run(`INSERT INTO offers (restaurant_id, title, description, kind) VALUES (?, 'Free dessert', 'On orders above ₹999', 'text')`, rid);

console.log(`Demo menu ready: /m/${SLUG}  (restaurant id ${rid})`);
