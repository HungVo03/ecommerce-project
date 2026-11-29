'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { useStaffAuth } from './StaffAuthContext';

export type ThemeMode = 'light' | 'dark';

export interface ThemeContextType {
  theme: ThemeMode;
  isDark: boolean;
  roleKey: string;
  roleLabel: string;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const STORAGE_PREFIX = 'cung_theme_mode_';

function resolveCanonicalRoleKey(roleIds?: string[]): string {
  if (!roleIds || roleIds.length === 0) return 'guest';
  if (roleIds.some((r) => r === 'role_admin' || r === 'admin')) return 'role_admin';
  if (roleIds.some((r) => r === 'role_manager' || r === 'manager')) return 'role_manager';
  if (roleIds.some((r) => r === 'role_cashier' || r === 'cashier')) return 'role_cashier';
  if (roleIds.some((r) => r === 'role_barista' || r === 'barista')) return 'role_barista';
  if (roleIds.some((r) => r === 'role_inventory' || r === 'role_warehouse' || r === 'inventory')) {
    return 'role_inventory';
  }
  if (roleIds.some((r) => r === 'role_cskh' || r === 'role_support' || r === 'cskh')) return 'role_cskh';
  if (roleIds.some((r) => r === 'role_customer' || r === 'customer')) return 'role_customer';
  return 'role_staff';
}

function readStoredTheme(roleKey: string): ThemeMode {
  if (typeof window === 'undefined') return 'dark';
  try {
    const saved = window.localStorage.getItem(`${STORAGE_PREFIX}${roleKey}`);
    return saved === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

function applyThemeToDocument(mode: ThemeMode, roleKey: string) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('dark', mode === 'dark');
  root.dataset.theme = mode;
  root.dataset.role = roleKey;
  root.style.colorScheme = mode;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { actor, isAuthenticated, getPrimaryRoleName } = useStaffAuth();

  const roleKey = useMemo(
    () => (isAuthenticated && actor ? resolveCanonicalRoleKey(actor.roleIds) : 'guest'),
    [isAuthenticated, actor]
  );

  const roleLabel = useMemo(
    () => (isAuthenticated && actor ? getPrimaryRoleName() : 'Khách vãng lai'),
    [isAuthenticated, actor, getPrimaryRoleName]
  );

  const [theme, setThemeState] = useState<ThemeMode>('dark');

  // Sync theme whenever the active role changes (login, logout, role switch)
  useEffect(() => {
    const stored = readStoredTheme(roleKey);
    setThemeState(stored);
    applyThemeToDocument(stored, roleKey);
  }, [roleKey]);

  const setTheme = useCallback(
    (mode: ThemeMode) => {
      setThemeState(mode);
      applyThemeToDocument(mode, roleKey);
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(`${STORAGE_PREFIX}${roleKey}`, mode);
        } catch {
          // Ignore storage quota / privacy mode errors
        }
      }
    },
    [roleKey]
  );

  const toggleTheme = useCallback(() => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  }, [theme, setTheme]);

  const value = useMemo<ThemeContextType>(
    () => ({
      theme,
      isDark: theme === 'dark',
      roleKey,
      roleLabel,
      setTheme,
      toggleTheme,
    }),
    [theme, roleKey, roleLabel, setTheme, toggleTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextType {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
