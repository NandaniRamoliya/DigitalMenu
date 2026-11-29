import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AppShell from '../../components/AppShell.jsx';
import StylePicker from '../../components/StylePicker.jsx';
import { api } from '../../lib/api.js';

export default function NewMenu() {
  const nav = useNavigate();
  const [f, setF] = useState({ name: '', tagline: '', phone: '', address: '', currency: '₹', template: '2d' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const { menu } = await api.post('/api/menus', f);
      nav(`/studio/menus/${menu.id}/photos`);
    } catch (err) { setError(err.message); setBusy(false); }
  };

  return (
    <AppShell title="New digital menu" subtitle="Step 1 — restaurant details and menu style">
      <form className="stack" onSubmit={submit}>
        <div className="card stack">
          <div className="grid two">
            <label>Restaurant / cafe name *<input value={f.name} onChange={set('name')} required autoFocus placeholder="e.g. Spice Garden" /></label>
            <label>Tagline<input value={f.tagline} onChange={set('tagline')} placeholder="e.g. Authentic North Indian since 1998" /></label>
            <label>Phone<input value={f.phone} onChange={set('phone')} /></label>
            <label>Currency symbol<input value={f.currency} onChange={set('currency')} maxLength={4} /></label>
          </div>
          <label>Address<input value={f.address} onChange={set('address')} /></label>
        </div>
        <div className="card stack">
          <h2>Choose the menu style</h2>
          <StylePicker value={f.template} onChange={(template) => setF({ ...f, template })} />
        </div>
        {error && <div className="alert error">{error}</div>}
        <div className="row end"><button className="btn primary lg" disabled={busy}>{busy ? 'Creating…' : 'Next: take menu photos →'}</button></div>
      </form>
    </AppShell>
  );
}
