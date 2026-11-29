import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, isStudioUser, useAuth } from './lib/auth.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/studio/Dashboard.jsx';
import NewMenu from './pages/studio/NewMenu.jsx';
import MenuProject from './pages/studio/MenuProject.jsx';
import OwnerPanel from './pages/panel/OwnerPanel.jsx';
import Spinner from './components/Spinner.jsx';

// Customer-facing menu is split out so it loads fast on phones.
const PublicMenu = lazy(() => import('./pages/PublicMenu.jsx'));

function Guard({ allow, children }) {
  const { loading, user } = useAuth();
  if (loading) return <Spinner full />;
  if (!user) return <Navigate to="/login" replace />;
  if (!allow(user)) return <Navigate to="/" replace />;
  return children;
}

function Home() {
  const { loading, user } = useAuth();
  if (loading) return <Spinner full />;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={isStudioUser(user) ? '/studio' : '/panel'} replace />;
}

const studio = (u) => isStudioUser(u);
const owner = (u) => u.role === 'owner';

export default function App() {
  return (
    <AuthProvider>
      <Suspense fallback={<Spinner full />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/m/:slug" element={<PublicMenu />} />
          <Route path="/studio" element={<Guard allow={studio}><Dashboard /></Guard>} />
          <Route path="/studio/new" element={<Guard allow={studio}><NewMenu /></Guard>} />
          <Route path="/studio/menus/:id" element={<Guard allow={studio}><MenuProject /></Guard>} />
          <Route path="/studio/menus/:id/:step" element={<Guard allow={studio}><MenuProject /></Guard>} />
          <Route path="/panel/*" element={<Guard allow={owner}><OwnerPanel /></Guard>} />
          <Route path="*" element={<div className="center-page"><h1>Page not found</h1></div>} />
        </Routes>
      </Suspense>
    </AuthProvider>
  );
}
