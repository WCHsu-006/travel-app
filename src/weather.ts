import { useEffect, useState } from 'react';
import type { Trip } from './types';

export interface DayWeather {
  code: number;
  max: number;
  min: number;
  rain: number | null;
}
type Forecast = Record<string, DayWeather>; // by YYYY-MM-DD

const CITY_COORDS: Record<string, [number, number]> = {
  首爾: [37.5665, 126.978],
  釜山: [35.1796, 129.0756],
  濟州: [33.4996, 126.5312],
  東京: [35.6762, 139.6503],
  大阪: [34.6937, 135.5023],
  京都: [35.0116, 135.7681],
  福岡: [33.5904, 130.4017],
  沖繩: [26.2124, 127.6809],
  曼谷: [13.7563, 100.5018],
  香港: [22.3193, 114.1694],
  台北: [25.033, 121.5654],
  台南: [22.9999, 120.227],
  高雄: [22.6273, 120.3014],
};

export function weatherIcon(code: number): string {
  if (code === 0) return '☀️';
  if (code <= 2) return '🌤️';
  if (code === 3) return '☁️';
  if (code === 45 || code === 48) return '🌫️';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return '❄️';
  if (code >= 95) return '⛈️';
  if (code >= 51) return '🌧️';
  return '🌡️';
}

async function coordsFor(dest: string): Promise<[number, number] | null> {
  if (CITY_COORDS[dest]) return CITY_COORDS[dest];
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(dest)}&count=1&language=zh`);
  const j = await r.json();
  const g = j.results?.[0];
  return g ? [g.latitude, g.longitude] : null;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Daily forecast for the trip's dates, cached so it still shows offline. */
export function useWeather(trip: Trip): Forecast {
  const key = `travel-app:weather:${trip.destination}`;
  const [data, setData] = useState<Forecast>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) || '{}').days ?? {};
    } catch {
      return {};
    }
  });
  const dates = trip.days.map((d) => d.date).filter(Boolean) as string[];
  const first = dates[0];
  const last = dates[dates.length - 1];

  useEffect(() => {
    if (!trip.destination || !first || !navigator.onLine) return;
    const today = new Date();
    const horizon = new Date(today.getTime() + 15 * 864e5);
    const start = first > iso(today) ? first : iso(today);
    const end = last < iso(horizon) ? last : iso(horizon);
    if (start > end) return;
    let cancelled = false;
    (async () => {
      try {
        const c = await coordsFor(trip.destination);
        if (!c) return;
        const url =
          `https://api.open-meteo.com/v1/forecast?latitude=${c[0]}&longitude=${c[1]}` +
          `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
          `&timezone=auto&start_date=${start}&end_date=${end}`;
        const j = await (await fetch(url)).json();
        const d = j.daily;
        if (!d?.time) return;
        const out: Forecast = {};
        d.time.forEach((t: string, i: number) => {
          out[t] = {
            code: d.weather_code[i],
            max: Math.round(d.temperature_2m_max[i]),
            min: Math.round(d.temperature_2m_min[i]),
            rain: d.precipitation_probability_max?.[i] ?? null,
          };
        });
        if (cancelled) return;
        setData((prev) => {
          const merged = { ...prev, ...out };
          localStorage.setItem(key, JSON.stringify({ at: Date.now(), days: merged }));
          return merged;
        });
      } catch {
        /* offline or API down: keep cached data */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [key, trip.destination, first, last]);

  return data;
}

/** Live exchange rate: 1 unit of `from` in TWD. */
export async function fetchRateToTwd(from: string): Promise<number | null> {
  try {
    const j = await (await fetch(`https://open.er-api.com/v6/latest/${from}`)).json();
    const r = j?.rates?.TWD;
    return typeof r === 'number' ? r : null;
  } catch {
    return null;
  }
}
