// Generates a sample menu photo (test fixture) at the given path.
import sharp from 'sharp';
const out = process.argv[2] || 'sample-menu.jpg';
const lines = [
  ['STARTERS', null], ['Paneer Tikka', '220'], ['Smoky cottage cheese, mint chutney', null],
  ['Chicken 65', '260'], ['Veg Spring Roll', '180'], ['', null],
  ['MAIN COURSE', null], ['Dal Makhani', '240'], ['Butter Chicken', '320 / 520'], ['Veg Biryani', '260'],
  ['', null], ['BEVERAGES', null], ['Masala Chai', '40'], ['Cold Coffee', '120'], ['Fresh Lime Soda', '90'],
];
let y = 120;
const text = lines.map(([n, p]) => {
  const isHead = p === null && n === n.toUpperCase() && n;
  const row = `<text x="80" y="${y}" font-family="DejaVu Sans" font-size="${isHead ? 46 : 36}" font-weight="${isHead ? 700 : 400}" fill="#222">${n}</text>` +
    (p ? `<text x="1120" y="${y}" text-anchor="end" font-family="DejaVu Sans" font-size="36" fill="#222">${p}</text>` : '');
  y += isHead ? 70 : 58;
  return row;
}).join('');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="${y + 60}"><rect width="100%" height="100%" fill="#fbf6ea"/>${text}</svg>`;
await sharp(Buffer.from(svg)).jpeg({ quality: 90 }).toFile(out);
console.log('wrote', out);
