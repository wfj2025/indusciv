import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

export type UserTier = 'guest' | 'free' | 'pro';

export interface AuthUser {
  email: string;
  name: string;
  tier: Exclude<UserTier, 'guest'>;
  token?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  tier: UserTier;
  isLoggedIn: boolean;
  isPro: boolean;
  login: (email: string, name?: string, tier?: 'free' | 'pro') => void;
  upgradeToPro: (inviteCode?: string) => { ok: boolean; message?: string };
  downgradeToFree: () => void;
  logout: () => void;
}

const STORAGE_KEY = 'indusciv_auth_v1';
const VALID_PRO_CODES = new Set(['INDUSCIV-PRO', 'PRO2026', 'VIP888', 'DEMO']);

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as AuthUser;
      if (parsed && typeof parsed.email === 'string' && (parsed.tier === 'free' || parsed.tier === 'pro')) {
        return parsed;
      }
    } catch {
      // Ignore corrupt storage
    }
    return null;
  });

  useEffect(() => {
    try {
      if (user) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
      } else {
        window.localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [user]);

  const login = useCallback((email: string, name?: string, tier: 'free' | 'pro' = 'free') => {
    const cleanEmail = email.trim().toLowerCase() || 'member@indusciv.io';
    const displayName = name?.trim() || cleanEmail.split('@')[0] || 'Member';
    setUser({
      email: cleanEmail,
      name: displayName,
      tier,
      token: `demo_${tier}_${Date.now()}`,
    });
  }, []);

  const upgradeToPro = useCallback((inviteCode?: string): { ok: boolean; message?: string } => {
    const code = (inviteCode || '').trim().toUpperCase();
    if (code && !VALID_PRO_CODES.has(code)) {
      return { ok: false, message: '邀请码无效（演示体验码：INDUSCIV-PRO）' };
    }
    setUser((prev) => ({
      email: prev?.email || 'pro@indusciv.io',
      name: prev?.name || 'Pro Member',
      tier: 'pro',
      token: `demo_pro_${Date.now()}`,
    }));
    return { ok: true };
  }, []);

  const downgradeToFree = useCallback(() => {
    setUser((prev) =>
      prev
        ? { ...prev, tier: 'free', token: `demo_free_${Date.now()}` }
        : { email: 'user@indusciv.io', name: 'Member', tier: 'free', token: `demo_free_${Date.now()}` }
    );
  }, []);

  const logout = useCallback(() => {
    setUser(null);
  }, []);

  const tier: UserTier = user ? user.tier : 'guest';

  return (
    <AuthContext.Provider
      value={{
        user,
        tier,
        isLoggedIn: tier !== 'guest',
        isPro: tier === 'pro',
        login,
        upgradeToPro,
        downgradeToFree,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return ctx;
}
