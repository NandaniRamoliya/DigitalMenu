import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AppShell from '../../components/AppShell.jsx';
import Spinner from '../../components/Spinner.jsx';
import { api } from '../../lib/api.js';
import { STYLES } from '../../components/StylePicker.jsx';

export default function Dashboard() {
  const [menus, setMenus] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.get('/api/menus').then((d) => setMenus(d.menus)).catch((e) => setError(e.message)); }, []);

  return (
    <AppShell
      title="Digital menus"
      subtitle="Photograph a restaurant's menu, pick a style, publish with a QR code."
      actions={<Link to="/studio/new" className="btn primary">+ New menu</Link>}
    >
      {error && <div className="alert error">{error}</div>}
      {!menus ? <Spinner /> : menus.length === 0 ? (
        <div className="empty card">
          <div className="empty-icon">📷</div>
          <h2>No menus yet</h2>
          <p className="muted">Start by creating a restaurant and taking photos of its menu.</p>
          <Link to="/studio/new" className="btn primary">Create the first menu</Link>
        </div>
      ) : (
        <div className="grid cards">
          {menus.map((m) => (
            <Link key={m.id} to={`/studio/menus/${m.id}`} className="card menu-card">
              <div className="menu-card-cover" style={m.cover ? { backgroundImage: `url(${m.cover})` } : undefined}>
                {m.logo && <img src={m.logo} alt="" className="menu-card-logo" />}
                <span className={`pill ${m.status}`}>{m.status === 'published' ? 'Live' : 'Draft'}</span>
              </div>
              <div className="menu-card-body">
                <h3>{m.name}</h3>
                <p className="muted small">{STYLES.find((s) => s.id === m.template)?.name} · {m.itemCount} dishes · {m.photoCount} photos</p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </AppShell>
  );
}
