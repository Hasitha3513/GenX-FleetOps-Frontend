import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { clearApiCache, onUnauthorized } from '../services/apiClient';
import { authService } from '../services/authService';

const AuthContext = createContext(null);
const KEY = 'vms_auth';
const ACTIVITY_EVENTS = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click'];
const PING_INTERVAL_MS = 60 * 1000;
const ACTIVE_WINDOW_MS = 5 * 60 * 1000;
const ACTIVITY_THROTTLE_MS = 5 * 1000;

function normalizeSession(value) {
  if (typeof value?.sessionToken !== 'string' || !value.sessionToken.trim()) return null;
  const session = { ...value };
  for (const key of ['superAdmin', 'companyAdmin']) {
    if (key in session) session[key] = [true, 1, 'true', '1'].includes(session[key]);
  }
  for (const key of ['password', 'password_plain', 'password_hash', 'passwordHash']) delete session[key];
  return session;
}

function removeSession() {
  try { localStorage.removeItem(KEY); } catch { /* Still end the in-memory session. */ }
}

function readSession() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const session = normalizeSession(JSON.parse(raw));
    if (session) return session;
  } catch {
    // Storage may be unavailable or the session malformed.
  }
  removeSession();
  return null;
}

export function AuthProvider({ children }) {
  const [auth, setAuth] = useState(readSession);
  const [sessionError, setSessionError] = useState('');

  const changeSession = (next) => {
    clearApiCache();
    setSessionError('');
    setAuth(next);
  };

  useEffect(() => {
    const sync = (event) => {
      if (event.key !== KEY && event.key !== null) return;
      if (event.storageArea !== localStorage) return;
      const next = readSession();
      if (next?.sessionToken !== auth?.sessionToken) changeSession(next);
      else setAuth(next);
    };
    window.addEventListener('storage', sync);
    const unsubscribe = onUnauthorized((token) => {
      if (token !== auth?.sessionToken) return;
      const current = readSession();
      if (current && current.sessionToken !== token) {
        changeSession(current);
        return;
      }
      removeSession();
      changeSession(null);
      setSessionError('Your session has ended. Sign in again.');
    });
    return () => {
      window.removeEventListener('storage', sync);
      unsubscribe();
    };
  }, [auth?.sessionToken]);

  const login = (payload) => {
    const next = normalizeSession(payload);
    if (!next) throw new Error('No valid session was returned. Sign in again.');
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      throw new Error('Cannot save your session. Allow browser storage and try again.');
    }
    changeSession(next);
  };

  const logout = () => {
    const current = readSession();
    if (current && current.sessionToken !== auth?.sessionToken) return false;
    removeSession();
    changeSession(null);
    return true;
  };

  const lastActivityAtRef = useRef(Date.now());
  const lastRecordedActivityAtRef = useRef(0);
  const lastPingAtRef = useRef(0);

  useEffect(() => {
    if (!auth?.sessionToken) return undefined;

    lastActivityAtRef.current = Date.now();
    lastRecordedActivityAtRef.current = 0;
    lastPingAtRef.current = 0;
    let pending = false;
    const onActivity = () => {
      const now = Date.now();
      if (now - lastRecordedActivityAtRef.current < ACTIVITY_THROTTLE_MS) return;
      lastRecordedActivityAtRef.current = now;
      lastActivityAtRef.current = now;
    };

    ACTIVITY_EVENTS.forEach((eventName) => window.addEventListener(eventName, onActivity, { passive: true }));

    const intervalId = window.setInterval(async () => {
      const now = Date.now();
      const isRecentlyActive = now - lastActivityAtRef.current <= ACTIVE_WINDOW_MS;
      if (pending || !isRecentlyActive) return;
      if (now - lastPingAtRef.current < PING_INTERVAL_MS) return;
      pending = true;
      lastPingAtRef.current = now;
      try {
        const session = await authService.ping(auth.sessionToken);
        // A heartbeat must never recreate a session that another tab ended.
        if (session?.expiresAt && readSession()?.sessionToken === auth.sessionToken) {
          setAuth((prev) => prev?.sessionToken === auth.sessionToken
            ? { ...prev, expiresAt: session.expiresAt }
            : prev);
        }
      } catch {
        // A network failure does not end the session. The API client handles 401.
      } finally {
        pending = false;
      }
    }, PING_INTERVAL_MS);

    return () => {
      window.clearInterval(intervalId);
      ACTIVITY_EVENTS.forEach((eventName) => window.removeEventListener(eventName, onActivity));
    };
  }, [auth?.sessionToken]);

  const value = useMemo(() => ({ auth, token: auth?.sessionToken, login, logout, sessionError }), [auth, sessionError]);
  return <AuthContext.Provider key={auth?.sessionToken} value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
