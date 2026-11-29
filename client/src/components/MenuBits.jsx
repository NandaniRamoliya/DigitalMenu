/** Small building blocks shared by the Simple, 2D and 3D menu templates. */
import { useMemo, useState } from 'react';
import { applyOffer, discountFor, liveOffers, money, offerLabel, TAG_META } from '../lib/pricing.js';

export function DietDot({ tags }) {
  const t = tags.find((x) => TAG_META[x]?.color);
  if (!t) return null;
  return <span className={`diet-mark ${t}`} title={TAG_META[t].label} style={{ '--c': TAG_META[t].color }}><i /></span>;
}

export function TagBadges({ tags }) {
  const shown = tags.filter((t) => TAG_META[t]?.icon);
  if (!shown.length) return null;
  return <span className="tag-badges">{shown.map((t) => <span key={t} className="tag-badge">{TAG_META[t].icon} {TAG_META[t].label}</span>)}</span>;
}

/** Price with variants and discount strike-through. */
export function Price({ item, offers, currency, compact }) {
  const offer = discountFor(item, offers);
  if (item.variants.length) {
    return (
      <span className="price variants">
        {item.variants.map((v) => (
          <span key={v.label} className="variant">
            <small>{v.label}</small>{' '}
            {offer && <s>{money(v.price, currency)}</s>} <b>{money(applyOffer(v.price, offer), currency)}</b>
          </span>
        ))}
      </span>
    );
  }
  if (item.price == null) return null;
  return (
    <span className="price">
      {offer && <s>{money(item.price, currency)}</s>} <b>{money(applyOffer(item.price, offer), currency)}</b>
      {offer && !compact && <em className="offer-chip">{offerLabel(offer, currency)}</em>}
    </span>
  );
}

export function OffersStrip({ offers, currency, className = '' }) {
  if (!offers.length) return null;
  return (
    <div className={`offers-strip ${className}`}>
      {offers.map((o) => (
        <div key={o.id} className="offer-card">
          <span className="offer-tag">{offerLabel(o, currency)}</span>
          <div><strong>{o.title}</strong>{o.description && <p>{o.description}</p>}{o.code && <p>Use code <code>{o.code}</code></p>}</div>
        </div>
      ))}
    </div>
  );
}

export function Contact({ menu }) {
  if (!menu.phone && !menu.address) return null;
  return (
    <div className="contact">
      {menu.phone && <a href={`tel:${menu.phone.replace(/\s/g, '')}`}>📞 {menu.phone}</a>}
      {menu.address && <a href={`https://maps.google.com/?q=${encodeURIComponent(menu.address)}`} target="_blank" rel="noreferrer">📍 {menu.address}</a>}
    </div>
  );
}

/** Search + diet filter state used by the 2D and 3D templates. */
export function useMenuFilter(menu) {
  const [query, setQuery] = useState('');
  const [diet, setDiet] = useState('all'); // all | veg | non-veg
  const offers = useMemo(() => liveOffers(menu), [menu]);
  const categories = useMemo(() => {
    const q = query.trim().toLowerCase();
    return menu.categories
      .map((c) => ({
        ...c,
        items: c.items.filter((i) => (!q || i.name.toLowerCase().includes(q) || i.description.toLowerCase().includes(q))
          && (diet === 'all' || (diet === 'veg' ? i.tags.some((t) => ['veg', 'vegan', 'jain'].includes(t)) : i.tags.includes('non-veg') || i.tags.includes('egg')))),
      }))
      .filter((c) => c.items.length);
  }, [menu, query, diet]);
  const hasDiet = menu.categories.some((c) => c.items.some((i) => i.tags.some((t) => TAG_META[t]?.color)));
  return { query, setQuery, diet, setDiet, offers, categories, hasDiet };
}

export function DietToggle({ diet, setDiet }) {
  return (
    <div className="diet-toggle">
      {[['all', 'All'], ['veg', '🟢 Veg'], ['non-veg', '🔴 Non-veg']].map(([k, l]) => (
        <button key={k} className={diet === k ? 'on' : ''} onClick={() => setDiet(k)}>{l}</button>
      ))}
    </div>
  );
}

export const scrollToCat = (id) => document.getElementById(`cat-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

/** Dish photo, or a neutral cloche illustration when there is no photo yet (never fake food art). */
export function DishImage({ item, className = '', children }) {
  return (
    <div className={`dish-img ${item.image ? '' : 'no-photo'} ${className}`}>
      {item.image
        ? <img src={item.image} alt={item.name} loading="lazy" decoding="async" />
        : <svg viewBox="0 0 64 64" aria-hidden><path d="M8 46h48M12 46a20 20 0 0 1 40 0M32 22v-4m-3 0h6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>}
      {children}
    </div>
  );
}

const RIBBONS = [
  ['chef-special', "Chef's Special", '#ea7a10'],
  ['bestseller', 'Bestseller', '#d92f3a'],
  ['new', 'New', '#1d7fd1'],
  ['vegan', 'Vegan', '#1f9d3a'],
  ['jain', 'Jain', '#0d9488'],
  ['spicy', 'Spicy', '#c2410c'],
];
/** The single most important highlight tag, shown as a corner ribbon. */
export function Ribbon({ tags, className = '' }) {
  const r = RIBBONS.find(([t]) => tags.includes(t));
  return r ? <span className={`ribbon ${className}`} style={{ '--rb': r[2] }}>{r[1]}</span> : null;
}

const Flame = () => <svg viewBox="0 0 24 24" aria-hidden><path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5.2 1.5 1 2.5 2 3 0-3-1-5.5 1-8.5Z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>;
const Clock = () => <svg viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="13" r="7.5" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M12 9v4l2.5 2M9 3h6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>;

export function MetaInfo({ item, pills }) {
  const parts = [];
  if (item.calories) parts.push(<span key="k" className="meta-part"><Flame />{item.calories} kcal</span>);
  if (item.prepTime) parts.push(<span key="t" className="meta-part"><Clock />{item.prepTime} min</span>);
  if (!parts.length) return null;
  return <span className={pills ? 'meta-pills' : 'meta-info'}>{parts}</span>;
}

export function PhotoCredit({ item }) {
  return item.imageCredit ? <p className="photo-credit">{item.imageCredit}</p> : null;
}

export function PoweredBy() {
  return <footer className="powered">Digital menu by <strong>DigitalMenu</strong></footer>;
}
