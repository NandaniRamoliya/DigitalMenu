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

/** Placeholder art for dishes without a photo: a colour derived from the name. */
export function placeholderStyle(name) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return { background: `linear-gradient(135deg, hsl(${h} 70% 62%), hsl(${(h + 40) % 360} 75% 48%))` };
}

export function PoweredBy() {
  return <footer className="powered">Digital menu by <strong>DigitalMenu</strong></footer>;
}
