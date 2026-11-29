import { createContext, useContext, useEffect, useState } from 'react';
import { api } from './api.js';

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [state, setState] = useState({ loading: true, user: null, ownerPanelEnabled: true });
  const refresh = () => api.get('/api/auth/me')
    .then((d) => setState({ loading: false, user: d.user, ownerPanelEnabled: d.ownerPanelEnabled }))
    .catch(() => setState((s) => ({ ...s, loading: false, user: null })));
  useEffect(() => { refresh(); }, []);
  const login = async (email, password) => {
    const d = await api.post('/api/auth/login', { email, password });
    setState((s) => ({ ...s, user: d.user }));
    return d.user;
  };
  const logout = async () => {
    await api.post('/api/auth/logout');
    setState((s) => ({ ...s, user: null }));
  };
  return <AuthCtx.Provider value={{ ...state, login, logout, refresh }}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
export const isStudioUser = (u) => u && (u.role === 'admin' || u.role === 'staff');
