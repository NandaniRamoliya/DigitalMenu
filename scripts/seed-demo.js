// Creates a published demo restaurant from a real Indian hotel menu, with REAL food photos
// fetched from Pexels (PEXELS_API_KEY) or Wikimedia Commons, plus offers.
// Usage: npm run seed:demo   (re-running replaces the demo; needs internet for photos)
import { one, run } from '../server/db.js';
import { saveImage, removeRestaurantFiles } from '../server/uploads.js';
import { saveExtraction } from '../server/extract/index.js';
import { downloadPhoto, findWikipediaPhotos, photoSource, searchPhotos, setPatient } from '../server/photos.js';

const SLUG = 'demo-spice-garden';
const I = (name, price, tags = ['veg'], extra = {}) => ({ name, description: null, price, variants: [], tags, ...extra });

const menu = {
  restaurant_name: 'Spice Garden', currency_symbol: '₹',
  categories: [
    { name: 'Indian Starters', desc: 'Crispy, smoky bites to begin', items: [
      I('Paneer Tikka', 180, ['veg', 'bestseller'], { description: 'Char-grilled cottage cheese marinated in yoghurt and spices, with mint chutney', calories: 320, prep: 15 }),
      I('Hara Bhara Kabab', 110, ['veg'], { description: 'Spinach, green peas and potato patties, shallow fried', calories: 210, prep: 12 }),
      I('Veg Pakora', 60, ['veg'], { description: 'Seasonal vegetables in a spiced gram-flour batter', calories: 260, prep: 10 }),
      I('French Fries', 70, ['veg'], { description: 'Golden fries with peri-peri seasoning', calories: 310, prep: 8 }),
    ] },
    { name: 'Veg Main Course', desc: 'Slow-cooked curries from our kitchen', items: [
      I('Paneer Butter Masala', 160, ['veg', 'chef-special'], { description: 'Soft paneer in a rich tomato, butter and cashew gravy', calories: 480, prep: 20 }),
      I('Dal Makhani', 120, ['veg'], { description: 'Black lentils simmered overnight with butter and cream', calories: 390, prep: 15 }),
      I('Chole Masala', 90, ['veg', 'spicy'], { description: 'Punjabi chickpea curry with whole spices', calories: 340, prep: 15 }),
      I('Aloo Gobi', 90, ['veg'], { description: 'Potato and cauliflower dry curry with cumin', calories: 250, prep: 15 }),
      I('Palak Paneer', 150, ['veg'], { description: 'Cottage cheese cubes in a smooth spinach gravy', calories: 360, prep: 18 }),
      I('Bhindi Masala', 140, ['veg'], { description: 'Okra tossed with onion, tomato and dry mango', calories: 220, prep: 15 }),
    ] },
    { name: 'Indian Breads', desc: 'Fresh from the tandoor', items: [
      I('Butter Naan', 25, ['veg'], { description: 'Leavened tandoor bread brushed with butter', calories: 260, prep: 8 }),
      I('Garlic Naan', 35, ['veg', 'bestseller'], { description: 'Naan topped with garlic and coriander', calories: 280, prep: 8 }),
      I('Tandoori Roti', 12, ['veg', 'vegan'], { description: 'Whole-wheat bread from the clay oven', calories: 120, prep: 6 }),
      I('Lachha Paratha', 40, ['veg'], { description: 'Flaky, layered whole-wheat paratha', calories: 300, prep: 10 }),
    ] },
    { name: 'North Indian', desc: 'Stuffed parathas and classics', items: [
      I('Aloo Paratha', 60, ['veg', 'bestseller'], { description: 'Stuffed with spiced potato, served with curd and pickle', calories: 350, prep: 12 }),
      I('Chole Bhature', 90, ['veg'], { description: 'Fluffy fried bread with Punjabi chickpea curry', calories: 620, prep: 15 }),
      I('Pav Bhaji', 70, ['veg', 'new'], { description: 'Buttery mashed vegetable curry with toasted pav', calories: 450, prep: 12 }),
    ] },
    { name: 'Soups', desc: 'Warm bowls to start', items: [
      I('Tomato Soup', 70, ['veg'], { description: 'Roasted tomato with basil and cream', calories: 140, prep: 10 }),
      I('Sweet Corn Soup', 70, ['veg'], { description: 'Creamy sweet corn with vegetables', calories: 160, prep: 10 }),
      I('Manchow Soup', 90, ['veg', 'spicy'], { description: 'Indo-Chinese hot soup with crispy noodles', calories: 180, prep: 12 }),
    ] },
    { name: 'Desserts', desc: 'Sweet endings', items: [
      I('Gulab Jamun', 40, ['veg', 'bestseller'], { description: 'Warm milk dumplings in rose-cardamom syrup (2 pcs)', calories: 300, prep: 5 }),
      I('Rasgulla', 40, ['veg'], { description: 'Soft cottage-cheese balls in light syrup (2 pcs)', calories: 190, prep: 5 }),
      I('Kheer', 60, ['veg'], { description: 'Slow-cooked rice pudding with saffron and nuts', calories: 280, prep: 5 }),
    ] },
    { name: 'Cold Beverages', desc: 'Cool drinks to refresh your day', items: [
      I('Masala Chaas', 40, ['veg'], { description: 'Spiced buttermilk with roasted cumin', calories: 70, prep: 3 }),
      I('Sweet Lassi', 50, ['veg'], { description: 'Thick churned yoghurt drink', calories: 220, prep: 3 }),
      I('Fresh Lime Soda', 40, ['veg', 'vegan'], { description: 'Sweet or salted, with fresh lime', calories: 90, prep: 3 }),
      I('Cold Coffee', 90, ['veg'], { description: 'Blended with ice cream', calories: 260, prep: 5, variants: [{ label: 'Regular', price: 90 }, { label: 'Large', price: 120 }] }),
    ] },
  ],
};

const old = one('SELECT id FROM restaurants WHERE slug = ?', SLUG);
if (old) { run('DELETE FROM restaurants WHERE id = ?', old.id); removeRestaurantFiles(old.id); }

const { lastInsertRowid } = run(
  `INSERT INTO restaurants (slug, name, tagline, address, phone, template, theme, status, published_at)
   VALUES (?, 'Spice Garden', 'A taste of home', 'Ring Road, Surat, Gujarat', '+91 98765 43210', '2d', ?, 'published', datetime('now'))`,
  SLUG, JSON.stringify({ primary: '#d9822b' }),
);
const rid = Number(lastInsertRowid);
saveExtraction(rid, menu, 'replace');
for (const c of menu.categories) {
  run('UPDATE categories SET description = ? WHERE restaurant_id = ? AND name = ?', c.desc, rid, c.name);
  for (const it of c.items) {
    run('UPDATE items SET calories = ?, prep_time = ? WHERE restaurant_id = ? AND name = ?', it.calories ?? null, it.prep ?? null, rid, it.name);
  }
}

run(`INSERT INTO offers (restaurant_id, title, description, kind, value, item_ids, code) VALUES (?, 'Weekend Feast', '15% off Paneer Butter Masala & Dal Makhani', 'percent', 15, ?, 'FEAST15')`,
  rid, JSON.stringify(['Paneer Butter Masala', 'Dal Makhani'].map((n) => one('SELECT id FROM items WHERE restaurant_id = ? AND name = ?', rid, n).id)));
run(`INSERT INTO offers (restaurant_id, title, description, kind) VALUES (?, 'Free dessert', 'On orders above ₹999', 'text')`, rid);

console.log(`Demo menu created: /m/${SLUG}. Fetching real food photos (this can take a few minutes)…`);
setPatient(true);
const items = menu.categories.flatMap((c) => c.items);
let ok = 0;
let batch = new Map();
if (photoSource() === 'wikimedia') {
  try { batch = await findWikipediaPhotos(items.map((i) => i.name)); console.log(`  Wikipedia matched ${batch.size}/${items.length} dishes`); }
  catch (err) { console.log(`  Wikipedia batch lookup failed: ${err.message}`); }
}
for (const [n, it] of items.entries()) {
  const row = one('SELECT id FROM items WHERE restaurant_id = ? AND name = ?', rid, it.name);
  try {
    const [best] = batch.has(it.name) ? [batch.get(it.name)] : await searchPhotos(it.name, 3);
    if (!best) { console.log(`  [${n + 1}/${items.length}] ${it.name}: no photo found`); continue; }
    const url = await saveImage(rid, 'dish', await downloadPhoto(best.url));
    run('UPDATE items SET image = ?, image_credit = ? WHERE id = ?', url, best.credit, row.id);
    ok++;
    console.log(`  [${n + 1}/${items.length}] ${it.name}: ✓`);
  } catch (err) {
    console.log(`  [${n + 1}/${items.length}] ${it.name}: ${err.message}`);
  }
}
// Second pass for dishes that failed (usually temporary rate limits): wait, then retry once.
const missing = items.filter((it) => !one('SELECT image FROM items WHERE restaurant_id = ? AND name = ?', rid, it.name).image);
if (missing.length) {
  console.log(`  Retrying ${missing.length} dishes in 60s…`);
  await new Promise((r) => setTimeout(r, 60000));
  for (const it of missing) {
    try {
      const [best] = batch.has(it.name) ? [batch.get(it.name)] : await searchPhotos(it.name, 3);
      if (!best) continue;
      const url = await saveImage(rid, 'dish', await downloadPhoto(best.url));
      run('UPDATE items SET image = ?, image_credit = ? WHERE restaurant_id = ? AND name = ?', url, best.credit, rid, it.name);
      ok++;
      console.log(`  retry ${it.name}: ✓`);
    } catch (err) {
      console.log(`  retry ${it.name}: ${err.message}`);
    }
  }
}
console.log(`Done: ${ok}/${items.length} dishes have real photos. Open /m/${SLUG}`);
