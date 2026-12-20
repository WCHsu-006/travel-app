import { useCallback, useEffect, useState } from 'react';
import type { Trip } from './types';

const KEY = 'travel-app:trips:v1';

function load(): Trip[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '[]');
  } catch {
    return [];
  }
}

export function useTrips() {
  const [trips, setTrips] = useState<Trip[]>(load);

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(trips));
  }, [trips]);

  useEffect(() => {
    // Ask the browser not to evict our data (helps on iOS home-screen apps).
    navigator.storage?.persist?.().catch(() => {});
    const onStorage = (e: StorageEvent) => e.key === KEY && setTrips(load());
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const saveTrip = useCallback((trip: Trip) => {
    const t = { ...trip, updatedAt: Date.now() };
    setTrips((all) => (all.some((x) => x.id === t.id) ? all.map((x) => (x.id === t.id ? t : x)) : [t, ...all]));
  }, []);

  const deleteTrip = useCallback((id: string) => setTrips((all) => all.filter((x) => x.id !== id)), []);

  return { trips, saveTrip, deleteTrip };
}
