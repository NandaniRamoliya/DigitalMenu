import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth.jsx';

export default function AppShell({ title, subtitle, actions, children, area = 'Studio' }) {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  return (
    <div className="shell">
      <header className="topbar">
        <Link to="/" className="brand"><span className="brand-mark">◎</span> DigitalMenu <span className="brand-area">{area}</span></Link>
        <div className="topbar-right">
          <span className="muted small hide-sm">{user?.email}</span>
          <button className="btn ghost sm" onClick={async () => { await logout(); nav('/login'); }}>Log out</button>
        </div>
      </header>
      <main className="page">
        {(title || actions) && (
          <div className="page-head">
            <div>
              {title && <h1>{title}</h1>}
              {subtitle && <p className="muted">{subtitle}</p>}
            </div>
            <div className="row gap">{actions}</div>
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
