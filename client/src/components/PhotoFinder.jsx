import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';

/** Search real food photos (Pexels / Wikimedia Commons) for a dish and pick one. */
export default function PhotoFinder({ menuId, item, onItem, onClose }) {
  const [q, setQ] = useState(item.name);
  const [state, setState] = useState({ loading: true, photos: [], error: '' });
  const [saving, setSaving] = useState(null);

  const search = async (query) => {
    setState({ loading: true, photos: [], error: '' });
    try {
      const d = await api.get(`/api/menus/${menuId}/photo-search?q=${encodeURIComponent(query)}`);
      setState({ loading: false, photos: d.photos, source: d.source, error: d.photos.length ? '' : 'No photos found — try a simpler name (e.g. "paneer curry").' });
    } catch (e) { setState({ loading: false, photos: [], error: e.message }); }
  };
  useEffect(() => { search(item.name); }, [item.name]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = async (p) => {
    setSaving(p.url);
    try {
      const d = await api.post(`/api/menus/${menuId}/items/${item.id}/image-from-url`, { url: p.url, credit: p.credit });
      onItem(d.item);
      onClose();
    } catch (e) { setState((s) => ({ ...s, error: e.message })); setSaving(null); }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal finder" onClick={(e) => e.stopPropagation()}>
        <div className="finder-head">
          <strong>Real photos for “{item.name}”</strong>
          <button className="icon-btn" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <form className="row gap-sm" onSubmit={(e) => { e.preventDefault(); search(q); }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Dish name or ingredients" />
          <button className="btn">Search</button>
        </form>
        {state.loading && <div className="finder-grid">{Array.from({ length: 6 }, (_, i) => <div key={i} className="finder-skel" />)}</div>}
        {state.error && <div className="alert warn small">{state.error}</div>}
        {!state.loading && state.photos.length > 0 && (
          <div className="finder-grid">
            {state.photos.map((p) => (
              <button key={p.url} className="finder-photo" onClick={() => pick(p)} disabled={!!saving} title={p.credit}>
                <img src={p.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" />
                {saving === p.url && <span className="finder-saving">Saving…</span>}
              </button>
            ))}
          </div>
        )}
        <p className="muted xsmall">
          {state.source === 'pexels' ? 'Photos from Pexels (free to use).' : 'Photos from Wikimedia Commons (Creative Commons; the photographer is credited on the menu). Add a free PEXELS_API_KEY for studio-quality photos.'}
          {' '}Best of all: upload your own photo of the actual dish.
        </p>
      </div>
    </div>
  );
}
