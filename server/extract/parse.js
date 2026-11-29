/**
 * Turns raw OCR text into the ExtractedMenu shape using line heuristics:
 *  - "Paneer Tikka ....... 220"         -> item with price
 *  - "Pizza Margherita  299 / 449"      -> item with variants
 *  - "STARTERS" (short, no price)       -> category heading
 *  - a priceless line right after an item -> that item's description
 */
const CURRENCY = /(₹|rs\.?|inr|\$|€|£|usd|aed)/i;
const NUM = String.raw`\d{1,5}(?:[.,]\d{1,2})?`;
const PRICE_TAIL = new RegExp(String.raw`^(.*?)[\s.\-–—_:|·•]*((?:(?:₹|rs\.?|inr|\$|€|£)\s*)?${NUM}(?:\s*[/|,]\s*(?:(?:₹|rs\.?|\$|€|£)\s*)?${NUM}){0,3})\s*(?:/-)?\s*$`, 'i');
const VARIANT_LABELS = [['Half', 'Full'], ['Small', 'Medium', 'Large', 'XL']];

const NON_VEG = /\b(chicken|mutton|lamb|fish|prawn|shrimp|egg|beef|pork|keema|bacon|ham|crab|tuna|salmon)\b/i;
const VEG = /\b(paneer|veg|vegetable|aloo|dal|gobi|mushroom|chana|palak|corn|tofu|cheese)\b/i;

const clean = (s) => s.replace(/[|_•·]+/g, ' ').replace(/\s{2,}/g, ' ').replace(/^[\s\-–—.:*]+|[\s\-–—.:*]+$/g, '').trim();

function titleCase(s) {
  if (s !== s.toUpperCase()) return s;
  return s.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase());
}

const toNumber = (s) => Number(s.replace(CURRENCY, '').replace(',', '.').trim());

function tagsFor(name, description) {
  const text = `${name} ${description || ''}`;
  if (/\begg\b/i.test(name) && !/eggless/i.test(text)) return ['egg'];
  if (NON_VEG.test(text)) return ['non-veg'];
  if (VEG.test(text)) return ['veg'];
  return [];
}

function looksLikeHeading(line) {
  const letters = line.replace(/[^A-Za-z]/g, '');
  if (letters.length < 3 || line.length > 32) return false;
  const words = line.split(/\s+/).length;
  return words <= 4 && (line === line.toUpperCase() || /^[A-Z][a-z]+(\s+(&|and|[A-Z][a-z]+))*$/.test(line));
}

export function parseMenuText(text) {
  const categories = [];
  let current = null;
  let lastItem = null;
  let currency = null;

  const ensureCategory = (name) => {
    current = { name, items: [] };
    categories.push(current);
  };

  for (const raw of text.split(/\r?\n/)) {
    const line = clean(raw);
    if (line.length < 2) { lastItem = null; continue; }
    if (/(gst|tax|service charge|terms|conditions|www\.|@|\+?\d{10})/i.test(line)) continue;

    const m = line.match(PRICE_TAIL);
    const name = m ? clean(m[1]) : '';
    if (m && name.replace(/[^A-Za-z]/g, '').length >= 2) {
      if (!currency) currency = (m[2].match(CURRENCY)?.[1] || '').replace(/^rs\.?$|^inr$/i, '₹') || null;
      const prices = m[2].split(/[/|,]/).map(toNumber).filter((n) => Number.isFinite(n) && n > 0);
      if (!prices.length) continue;
      if (!current) ensureCategory('Menu');
      const labels = VARIANT_LABELS.find((l) => l.length >= prices.length) || [];
      const item = {
        name: titleCase(name),
        description: null,
        price: Math.min(...prices),
        variants: prices.length > 1 ? prices.map((p, i) => ({ label: labels[i] || `Option ${i + 1}`, price: p })) : [],
        tags: [],
      };
      current.items.push(item);
      lastItem = item;
      continue;
    }

    if (looksLikeHeading(line)) {
      ensureCategory(titleCase(line));
      lastItem = null;
    } else if (lastItem && !lastItem.description && line.length > 8) {
      lastItem.description = line;
    }
  }

  for (const c of categories) for (const it of c.items) it.tags = tagsFor(it.name, it.description);

  return {
    restaurant_name: null,
    currency_symbol: currency,
    categories: categories.filter((c) => c.items.length),
  };
}
