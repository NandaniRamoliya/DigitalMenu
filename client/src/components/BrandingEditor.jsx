import { useRef, useState } from 'react';
import { api } from '../lib/api.js';

const SWATCHES = ['#f97316', '#e11d48', '#16a34a', '#0ea5e9', '#7c3aed', '#ca8a04', '#0f766e', '#111827'];

/** Restaurant details, logo, cover photo and brand colour. */
export default function BrandingEditor({ menu, setMenu }) {
  const [f, setF] = useState({
    name: menu.name, tagline: menu.tagline, phone: menu.phone, address: menu.address, currency: menu.currency,
    primary: menu.theme.primary || '#f97316',
  });
  const [msg, setMsg] = useState('');
  const logoRef = useRef(); const coverRef = useRef();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const save = async (e) => {
    e?.preventDefault();
    const { primary, ...rest } = f;
    const d = await api.patch(`/api/menus/${menu.id}`, { ...rest, theme: { ...menu.theme, primary } });
    setMenu({ ...menu, ...d.menu });
    setMsg('Saved'); setTimeout(() => setMsg(''), 1500);
  };
  const upload = (kind) => async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    const d = await api.upload(`/api/menus/${menu.id}/brand/${kind}`, 'image', file);
    setMenu({ ...menu, ...d.menu });
  };

  return (
    <form className="card stack" onSubmit={save}>
      <div className="grid two">
        <label>Name<input value={f.name} onChange={set('name')} required /></label>
        <label>Tagline<input value={f.tagline} onChange={set('tagline')} /></label>
        <label>Phone<input value={f.phone} onChange={set('phone')} /></label>
        <label>Currency symbol<input value={f.currency} onChange={set('currency')} maxLength={4} /></label>
      </div>
      <label>Address<input value={f.address} onChange={set('address')} /></label>
      <div className="row gap wrap">
        <div className="brand-slot">
          <div className="brand-logo" style={menu.logo ? { backgroundImage: `url(${menu.logo})` } : undefined}>{!menu.logo && 'Logo'}</div>
          <button type="button" className="btn sm" onClick={() => logoRef.current.click()}>Upload logo</button>
          <input ref={logoRef} type="file" accept="image/*" hidden onChange={upload('logo')} />
        </div>
        <div className="brand-slot grow">
          <div className="brand-cover" style={menu.cover ? { backgroundImage: `url(${menu.cover})` } : undefined}>{!menu.cover && 'Cover photo (restaurant / signature dish)'}</div>
          <button type="button" className="btn sm" onClick={() => coverRef.current.click()}>Upload cover</button>
          <input ref={coverRef} type="file" accept="image/*" hidden onChange={upload('cover')} />
        </div>
      </div>
      <div className="stack-sm">
        <span className="label">Brand colour</span>
        <div className="row gap-sm wrap">
          {SWATCHES.map((c) => <button type="button" key={c} className={`swatch ${f.primary === c ? 'on' : ''}`} style={{ background: c }} onClick={() => setF({ ...f, primary: c })} aria-label={c} />)}
          <input type="color" value={f.primary} onChange={set('primary')} className="color-input" />
        </div>
      </div>
      <div className="row end gap-sm">{msg && <span className="muted small">{msg}</span>}<button className="btn primary">Save details</button></div>
    </form>
  );
}
