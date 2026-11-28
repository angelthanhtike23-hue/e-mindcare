import { useCallback, useEffect, useMemo, useState } from 'react';
import api, { getToken, setToken } from './api';
import { AuthContext } from './auth-context';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(Boolean(getToken()));

  const applyMe = useCallback((data) => {
    setUser(data.user);
    setProfile(data.professional_profile);
  }, []);

  const loadMe = useCallback(async () => {
    if (!getToken()) return null;
    try {
      const { data } = await api.get('/auth/me');
      applyMe(data);
      return data.user;
    } catch {
      setToken(null);
      setUser(null);
      setProfile(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, [applyMe]);

  useEffect(() => {
    if (!getToken()) return undefined;
    let active = true;
    api
      .get('/auth/me')
      .then(({ data }) => {
        if (active) applyMe(data);
      })
      .catch(() => {
        if (!active) return;
        setToken(null);
        setUser(null);
        setProfile(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applyMe]);

  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null);
      setProfile(null);
      setLoading(false);
    };
    window.addEventListener('emc:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('emc:unauthorized', handleUnauthorized);
  }, []);

  const afterAuth = useCallback(async (data) => {
    setToken(data.token);
    setUser(data.user);
    try {
      const me = await api.get('/auth/me');
      setProfile(me.data.professional_profile);
    } catch {
      setProfile(null);
    }
    setLoading(false);
    return data.user;
  }, []);

  const login = useCallback(async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    return afterAuth(data);
  }, [afterAuth]);

  const register = useCallback(async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    return afterAuth(data);
  }, [afterAuth]);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    setProfile(null);
  }, []);

  const value = useMemo(
    () => ({ user, profile, loading, login, register, logout, refresh: loadMe, setProfile }),
    [user, profile, loading, login, register, logout, loadMe]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
