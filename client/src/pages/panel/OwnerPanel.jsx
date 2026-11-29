/**
 * Restaurant / cafe owner panel — a separate module from the company Studio.
 * Owners maintain their own live menu: dishes, prices, sold-out status, photos, offers, branding.
 */
import { useEffect, useState } from 'react';
import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import AppShell from '../../components/AppShell.jsx';
import Spinner from '../../components/Spinner.jsx';
import MenuEditor from '../../components/MenuEditor.jsx';
import OffersEditor from '../../components/OffersEditor.jsx';
import BrandingEditor from '../../components/BrandingEditor.jsx';
import ShareCard from '../../components/ShareCard.jsx';
import { api } from '../../lib/api.js';
import { liveOffers } from '../../lib/pricing.js';

export default function OwnerPanel() {
  const [menu, setMenu] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api.get('/api/panel/restaurant')
      .then(({ restaurant }) => api.get(`/api/menus/${restaurant.id}`))
      .then((d) => setMenu(d.menu))
      .catch((e) => setError(e.message));
  }, []);

  if (error) return <AppShell area="Restaurant panel"><div className="alert error">{error}</div></AppShell>;
  if (!menu) return <AppShell area="Restaurant panel"><Spinner /></AppShell>;
  const items = menu.categories.flatMap((c) => c.items);
  const soldOut = items.filter((i) => !i.available).length;

  return (
    <AppShell
      area="Restaurant panel"
      title={menu.name}
      subtitle={<span className={`pill ${menu.status}`}>{menu.status === 'published' ? 'Menu is live' : 'Menu not published yet'}</span>}
      actions={<a className="btn" href={menu.url} target="_blank" rel="noreferrer">View my menu ↗</a>}
    >
      <div className="stats">
        <div className="stat card"><strong>{items.length}</strong><span>Dishes</span></div>
        <div className="stat card"><strong>{soldOut}</strong><span>Sold out</span></div>
        <div className="stat card"><strong>{liveOffers(menu).length}</strong><span>Live offers</span></div>
        <div className="stat card"><strong>{menu.categories.length}</strong><span>Categories</span></div>
      </div>
      <nav className="tabs">
        <NavLink end to="/panel" className="tab">Dishes & prices</NavLink>
        <NavLink to="/panel/offers" className="tab">Offers</NavLink>
        <NavLink to="/panel/details" className="tab">Restaurant details</NavLink>
        <NavLink to="/panel/qr" className="tab">QR & link</NavLink>
        <NavLink to="/panel/account" className="tab">Account</NavLink>
      </nav>
      <Routes>
        <Route index element={<MenuEditor menu={menu} setMenu={setMenu} />} />
        <Route path="offers" element={<OffersEditor menu={menu} setMenu={setMenu} />} />
        <Route path="details" element={<BrandingEditor menu={menu} setMenu={setMenu} />} />
        <Route path="qr" element={<ShareCard menu={menu} />} />
        <Route path="account" element={<Account />} />
        <Route path="*" element={<Navigate to="/panel" replace />} />
      </Routes>
    </AppShell>
  );
}

function Account() {
  const [f, setF] = useState({ current: '', next: '' });
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault(); setMsg(''); setError('');
    try { await api.post('/api/panel/password', f); setMsg('Password changed'); setF({ current: '', next: '' }); } catch (err) { setError(err.message); }
  };
  return (
    <form className="card stack narrow" onSubmit={submit}>
      <h3>Change password</h3>
      <label>Current password<input type="password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} required /></label>
      <label>New password<input type="password" minLength={8} value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} required /></label>
      {msg && <div className="alert success">{msg}</div>}
      {error && <div className="alert error">{error}</div>}
      <button className="btn primary">Update password</button>
    </form>
  );
}
