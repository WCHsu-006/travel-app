import { readFileSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodeCsv, parseItem, parseTripCsv } from '../src/csv';

describe('parseItem', () => {
  it('splits time, meal and note', () => {
    expect(parseItem('15:50抵達仁川機場')).toMatchObject({ time: '15:50', title: '抵達仁川機場' });
    expect(parseItem('晚餐: 山清 (已預約&訂單-17:00)')).toMatchObject({ meal: '晚餐', title: '山清', note: '已預約&訂單-17:00', time: '17:00' });
    expect(parseItem('早餐: 光化門  Jo&Dawson')).toMatchObject({ meal: '早餐', title: '光化門 Jo&Dawson' });
  });
});

const f = 'test/seoul.csv';
describe.runIf(existsSync(f))('seoul csv', () => {
  const trip = parseTripCsv(decodeCsv(new Uint8Array(readFileSync(f))), 'x');
  it('reads days and backups', () => {
    console.log(JSON.stringify({ lodging: trip.lodging, days: trip.days.map((d) => [d.label, d.date, d.items.map((i) => [i.time, i.meal, i.title, i.note, !!i.wishId].filter(Boolean).join('|'))]), wishes: trip.wishes.map((w) => w.category + ':' + w.title) }, null, 1));
    expect(trip.days).toHaveLength(5);
    expect(trip.days[0].date).toBe('2026-12-22');
    expect(trip.days.flatMap((d) => d.items).some((i) => i.title.includes('美食'))).toBe(false);
    expect(trip.wishes.length).toBeGreaterThan(40);
  });
});
