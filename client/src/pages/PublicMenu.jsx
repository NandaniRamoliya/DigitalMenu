import { lazy, Suspense, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import Spinner from '../components/Spinner.jsx';
import SimpleMenu from '../templates/SimpleMenu.jsx';
import '../templates/templates.css';

const Menu2D = lazy(() => import('../templates/Menu2D.jsx'));
const Menu3D = lazy(() => import('../templates/Menu3D.jsx'));

export default function PublicMenu() {
  const { slug } = useParams();
  const [state, setState] = useState({ loading: true });

  useEffect(() => {
    fetch(`/api/public/menus/${slug}`, { credentials: 'same-origin' })
      .then(async (r) => (r.ok ? r.json() : Promise.reject(new Error((await r.json().catch(() => ({}))).error || 'Menu not found'))))
      .then((d) => setState({ ...d }))
      .catch((e) => setState({ error: e.message }));
  }, [slug]);

  useEffect(() => {
    if (state.menu) document.title = `${state.menu.name} — Menu`;
  }, [state.menu]);

  if (state.loading) return <Spinner full />;
  if (state.error) return <div className="center-page"><div className="empty"><div className="empty-icon">🍽️</div><h1>Menu not available</h1><p className="muted">{state.error}</p></div></div>;

  const { menu } = state;
  const Template = { simple: SimpleMenu, '2d': Menu2D, '3d': Menu3D }[menu.template] || Menu2D;
  const style = { '--brand': menu.theme.primary || '#f97316' };
  return (
    <div className="public-menu" style={style}>
      {state.preview && <div className="preview-banner">Preview — this menu is not published yet</div>}
      <Suspense fallback={<Spinner full />}><Template menu={menu} /></Suspense>
    </div>
  );
}
