'use client';

import { useEffect, useState } from 'react';

interface StoreHours { dayOfWeek: number; opensAt: string; closesAt: string }
interface PublicStoreSettings { displayName: string; hotline: string; address: string; hours: StoreHours[]; deliveryFeeVnd: number; freeDeliveryThreshold: number | null; pickupEnabled: boolean; deliveryEnabled: boolean }

let cachedSettings: PublicStoreSettings | null = null;
let cachedAt = 0;
let inflightPromise: Promise<PublicStoreSettings | null> | null = null;
const CACHE_TTL_MS = 15000;

async function fetchPublicStoreSettingsShared(force = false): Promise<PublicStoreSettings | null> {
  const now = Date.now();
  if (!force && cachedSettings && now - cachedAt < CACHE_TTL_MS) {
    return cachedSettings;
  }
  if (inflightPromise) {
    return inflightPromise;
  }
  inflightPromise = fetch('/api/v1/settings/public', { cache: 'no-store' })
    .then(async (response) => {
      if (!response.ok) throw new Error('Settings unavailable');
      const result = await response.json();
      cachedSettings = result.data ?? null;
      cachedAt = Date.now();
      return cachedSettings;
    })
    .catch(() => cachedSettings)
    .finally(() => {
      inflightPromise = null;
    });
  return inflightPromise;
}

/** Loads only public contact details, sharing cached fetches across components. */
export function usePublicStoreSettings(): PublicStoreSettings | null {
  const [settings, setSettings] = useState<PublicStoreSettings | null>(cachedSettings);
  useEffect(() => {
    let active = true;
    const refresh = async (force = false) => {
      const data = await fetchPublicStoreSettingsShared(force);
      if (active) setSettings(data);
    };
    void refresh(false);
    const onFocus = () => void refresh(false);
    window.addEventListener('focus', onFocus);
    return () => { active = false; window.removeEventListener('focus', onFocus); };
  }, []);
  return settings;
}

/** Formats each configured day without claiming a uniform schedule. */
export function formatStoreHours(hours: StoreHours[]): string {
  const names = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  return [...hours].sort ( (a, b) => (a.dayOfWeek || 7) - (b.dayOfWeek || 7))
    .map(day => `${names[day.dayOfWeek]}: ${day.opensAt}–${day.closesAt}`).join(' · ');
}
