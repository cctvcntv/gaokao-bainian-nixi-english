import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiGet, apiPost } from './api';

export interface AuthUser {
  id: number;
  username: string;
  displayName: string;
  prefs: Record<string, string>;
}

interface AuthCtxType {
  user: AuthUser | null;
  loading: boolean;
  refresh: () => Promise<void>;
  setUser: (u: AuthUser | null) => void;
  logout: () => Promise<void>;
}

const AuthCtx = createContext<AuthCtxType>({ user: null, loading: true, refresh: async () => {}, setUser: () => {}, logout: async () => {} });
export function useAuth() { return useContext(AuthCtx); }

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try { const d = await apiGet('/api/auth/me'); setUser(d.user || null); } catch { setUser(null); }
    setLoading(false);
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  useEffect(() => {
    document.title = user ? '百日逆袭 · 高考英语' : '百日逆袭 · 高考英语';
  }, [user]);

  useEffect(() => {
    const fn = () => setUser(null);
    window.addEventListener('auth:unauthorized', fn);
    return () => window.removeEventListener('auth:unauthorized', fn);
  }, []);

  const logout = useCallback(async () => {
    try { await apiPost('/api/auth/logout'); } catch { /* ignore */ }
    setUser(null);
  }, []);

  return <AuthCtx.Provider value={{ user, loading, refresh, setUser, logout }}>{children}</AuthCtx.Provider>;
}
