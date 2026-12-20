import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import type { Trip } from './types';

export function shareUrl(trip: Trip): string {
  const base = location.href.split('#')[0];
  return `${base}#s=${compressToEncodedURIComponent(JSON.stringify(trip))}`;
}

export function readSharedTrip(hash: string): Trip | null {
  const m = hash.match(/^#s=(.+)$/);
  if (!m) return null;
  try {
    const t = JSON.parse(decompressFromEncodedURIComponent(m[1]) || 'null');
    return t && Array.isArray(t.days) ? (t as Trip) : null;
  } catch {
    return null;
  }
}

export function downloadJson(trip: Trip) {
  const blob = new Blob([JSON.stringify(trip, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${trip.name}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
