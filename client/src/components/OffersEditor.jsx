import { useState } from 'react';
import { api } from '../lib/api.js';
import { liveOffers, offerLabel } from '../lib/pricing.js';

const blank = { title: '', description: '', kind: 'percent', value: 10, code: '', itemIds: [], startsAt: '', endsAt: '', active: true };
const toLocal = (iso) => (iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');

/** Offers / discounts: percent or flat off (whole menu or selected dishes), or a text-only promo banner. */
export default function OffersEditor({ menu, setMenu }) {
  const base = `/api/menus/${menu.id}/offers`;
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');
  const live = new Set(liveOffers(menu).map((o) => o.id));
  const allItems = menu.categories.flatMap((c) => c.items.map((i) => ({ ...i, cat: c.name })));

  const save = async (f) => {
    setError('');
    try {
      const body = { ...f, value: Number(f.value), startsAt: f.startsAt || null, endsAt: f.endsAt || null };
      const { offer } = f.id ? await api.patch(`${base}/${f.id}`, body) : await api.post(base, body);
      setMenu({ ...menu, offers: f.id ? menu.offers.map((o) => (o.id === offer.id ? offer : o)) : [offer, ...menu.offers] });
      setEditing(null);
    } catch (e) { setError(e.message); }
  };
  const remove = async (o) => {
    if (!confirm(`Delete offer "${o.title}"?`)) return;
    await api.del(`${base}/${o.id}`);
    setMenu({ ...menu, offers: menu.offers.filter((x) => x.id !== o.id) });
  };
  const toggle = (o) => save({ ...o, startsAt: o.startsAt, endsAt: o.endsAt, active: !o.active });

  return (
    <div className="stack">
      <div className="row between">
        <p className="muted small">Offers show as a banner on the menu; percent / flat offers also show the discounted price on dishes.</p>
        {!editing && <button className="btn primary" onClick={() => setEditing({ ...blank })}>+ New offer</button>}
      </div>
      {error && <div className="alert error">{error}</div>}
      {editing && <OfferForm initial={editing} items={allItems} currency={menu.currency} onSave={save} onCancel={() => setEditing(null)} />}
      {menu.offers.length === 0 && !editing && <div className="card empty small"><p className="muted">No offers yet. Add a festival discount, happy hour or combo deal.</p></div>}
      {menu.offers.map((o) => (
        <div key={o.id} className="card offer-row">
          <div className="offer-badge">{offerLabel(o, menu.currency)}</div>
          <div className="grow">
            <strong>{o.title}</strong> {live.has(o.id) ? <span className="pill published">Live</span> : <span className="pill draft">{o.active ? 'Scheduled / expired' : 'Paused'}</span>}
            <div className="muted small">
              {o.description} {o.code && <>· Code <code>{o.code}</code></>} · {o.itemIds.length ? `${o.itemIds.length} dishes` : 'Whole menu'}
              {(o.startsAt || o.endsAt) && <> · {o.startsAt ? new Date(o.startsAt).toLocaleString() : 'now'} → {o.endsAt ? new Date(o.endsAt).toLocaleString() : 'no end'}</>}
            </div>
          </div>
          <div className="row gap-sm">
            <label className="switch" title={o.active ? 'Active' : 'Paused'}><input type="checkbox" checked={o.active} onChange={() => toggle(o)} /><span /></label>
            <button className="btn sm ghost" onClick={() => setEditing({ ...o, startsAt: toLocal(o.startsAt), endsAt: toLocal(o.endsAt) })}>Edit</button>
            <button className="icon-btn danger" onClick={() => remove(o)}>🗑</button>
          </div>
        </div>
      ))}
    </div>
  );
}

function OfferForm({ initial, items, currency, onSave, onCancel }) {
  const [f, setF] = useState(initial);
  const [pickAll, setPickAll] = useState(!initial.itemIds.length);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const toggleItem = (id) => setF({ ...f, itemIds: f.itemIds.includes(id) ? f.itemIds.filter((x) => x !== id) : [...f.itemIds, id] });

  return (
    <form className="card stack" onSubmit={(e) => { e.preventDefault(); onSave({ ...f, itemIds: pickAll ? [] : f.itemIds }); }}>
      <div className="grid two">
        <label>Title *<input value={f.title} onChange={set('title')} required placeholder="e.g. Diwali Special" /></label>
        <label>Type
          <select value={f.kind} onChange={set('kind')}>
            <option value="percent">% discount</option>
            <option value="flat">Flat amount off</option>
            <option value="text">Announcement only (no price change)</option>
          </select>
        </label>
        {f.kind !== 'text' && <label>{f.kind === 'percent' ? 'Percent off' : `Amount off (${currency})`}<input type="number" min="0" max={f.kind === 'percent' ? 100 : undefined} step="0.01" value={f.value} onChange={set('value')} /></label>}
        <label>Coupon code (optional)<input value={f.code} onChange={set('code')} placeholder="e.g. FEST20" /></label>
        <label>Starts<input type="datetime-local" value={f.startsAt || ''} onChange={set('startsAt')} /></label>
        <label>Ends<input type="datetime-local" value={f.endsAt || ''} onChange={set('endsAt')} /></label>
      </div>
      <label>Description<input value={f.description} onChange={set('description')} placeholder="e.g. On all main course dishes, dine-in only" /></label>
      {f.kind !== 'text' && (
        <div className="stack-sm">
          <label className="row gap-sm inline"><input type="checkbox" checked={pickAll} onChange={(e) => setPickAll(e.target.checked)} /> Applies to the whole menu</label>
          {!pickAll && (
            <div className="offer-items">
              {items.map((i) => (
                <label key={i.id} className="row gap-sm inline small">
                  <input type="checkbox" checked={f.itemIds.includes(i.id)} onChange={() => toggleItem(i.id)} /> {i.name} <span className="muted xsmall">· {i.cat}</span>
                </label>
              ))}
            </div>
          )}
        </div>
      )}
      <div className="row end gap-sm">
        <button type="button" className="btn ghost" onClick={onCancel}>Cancel</button>
        <button className="btn primary">Save offer</button>
      </div>
    </form>
  );
}
