/** Offer + price helpers shared by all three menu templates. */
export function liveOffers(menu, now = new Date()) {
  return (menu.offers || []).filter((o) => o.active
    && (!o.startsAt || new Date(o.startsAt) <= now)
    && (!o.endsAt || new Date(o.endsAt) >= now));
}

/** Best discount (percent/flat) that applies to an item; offers with no items apply to the whole menu. */
export function discountFor(item, offers) {
  let best = null;
  for (const o of offers) {
    if (o.kind === 'text') continue;
    if (o.itemIds.length && !o.itemIds.includes(item.id)) continue;
    const base = item.price ?? 0;
    const off = o.kind === 'percent' ? (base * o.value) / 100 : o.value;
    if (off > 0 && (!best || off > best.off)) best = { offer: o, off };
  }
  return best?.offer || null;
}

export function applyOffer(price, offer) {
  if (price == null || !offer) return price;
  const v = offer.kind === 'percent' ? price * (1 - offer.value / 100) : price - offer.value;
  return Math.max(0, Math.round(v * 100) / 100);
}

export function money(value, currency = '₹') {
  if (value == null || Number.isNaN(value)) return '';
  const n = Number(value);
  const s = Number.isInteger(n) ? n.toLocaleString() : n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${currency}${s}`;
}

export function offerLabel(o, currency) {
  if (o.kind === 'percent') return `${o.value}% OFF`;
  if (o.kind === 'flat') return `${money(o.value, currency)} OFF`;
  return 'OFFER';
}

export const TAG_META = {
  veg: { label: 'Veg', color: '#16a34a' },
  'non-veg': { label: 'Non-veg', color: '#dc2626' },
  egg: { label: 'Egg', color: '#ca8a04' },
  vegan: { label: 'Vegan', color: '#15803d' },
  spicy: { label: 'Spicy', icon: '🌶️' },
  jain: { label: 'Jain', color: '#0d9488' },
  bestseller: { label: 'Bestseller', icon: '⭐' },
  'chef-special': { label: "Chef's special", icon: '👨‍🍳' },
  new: { label: 'New', icon: '✨' },
};
export const ALL_TAGS = Object.keys(TAG_META);
export const DIET_TAGS = ['veg', 'non-veg', 'egg', 'vegan', 'jain'];
