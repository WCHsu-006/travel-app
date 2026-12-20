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

describe('sample csv', () => {
  const csv = [
    '飯店 Hotel A,,',
    'DAY1,DAY2,DAY3',
    '2026.12.22,2026.12.23,2026.12.24',
    'Tue,Wed,Thu',
    '15:50抵達機場,早餐: 咖啡店,景點 C',
    ',,',
    '晚餐: 烤肉 (已預約-17:00),,',
    ',,',
    '美食,美食,美食',
    '明洞 烤肉,安國 麵包,',
    ',,',
    '逛街,聖誕限定,',
    '聖水洞,市集,',
  ].join('\n');
  it('separates schedule from backups', () => {
    const t = parseTripCsv(csv, 'x');
    expect(t.lodging).toBe('飯店 Hotel A');
    expect(t.days.map((d) => d.items.length)).toEqual([2, 1, 1]);
    expect(t.days[0].items[1]).toMatchObject({ meal: '晚餐', time: '17:00', title: '烤肉' });
    expect(t.wishes.map((w) => `${w.category}:${w.title}`)).toEqual(['美食:明洞 烤肉', '美食:安國 麵包', '逛街:聖水洞', '聖誕限定:市集']);
  });
});

const f = 'test/seoul.csv';
describe.runIf(existsSync(f))('seoul csv', () => {
  it('reads days and backups', () => {
    const trip = parseTripCsv(decodeCsv(new Uint8Array(readFileSync(f))), 'x');
    console.log(JSON.stringify({ lodging: trip.lodging, days: trip.days.map((d) => [d.label, d.date, d.items.map((i) => [i.time, i.meal, i.title, i.note, !!i.wishId].filter(Boolean).join('|'))]), wishes: trip.wishes.map((w) => w.category + ':' + w.title) }, null, 1));
    expect(trip.days).toHaveLength(5);
    expect(trip.days[0].date).toBe('2026-12-22');
    expect(trip.days.flatMap((d) => d.items).some((i) => i.title.includes('美食'))).toBe(false);
    expect(trip.wishes.length).toBeGreaterThan(40);
  });
});

import { summarize } from '../src/expenses';
describe('summarize', () => {
  it('splits and settles', () => {
    const s = summarize({
      id: 't', name: '首爾', destination: '首爾', days: [], wishes: [], updatedAt: 0,
      members: ['A', 'B', 'C'], rateToTwd: 0.02,
      expenses: [
        { id: '1', title: '烤肉', amount: 90000, currency: 'KRW', category: '餐飲', payer: 'A', splitAmong: [], createdAt: 0 },
        { id: '2', title: '計程車', amount: 300, currency: 'TWD', category: '交通', payer: 'B', splitAmong: ['B', 'C'], createdAt: 0 },
      ],
    });
    expect(s.totalTwd).toBe(2100);
    // A paid 1800, share 600 -> +1200; B paid 300, share 750 -> -450; C share 750 -> -750
    expect(s.transfers).toEqual([{ from: 'C', to: 'A', amount: 750 }, { from: 'B', to: 'A', amount: 450 }]);
  });
});

import { mapLinks } from '../src/maps';
describe('mapLinks', () => {
  it('prefers place, then url', () => {
    expect(mapLinks('明洞 某店', '명동교자 본점', '首爾').naver).toContain(encodeURIComponent('명동교자 본점'));
    expect(mapLinks('南山首爾塔', undefined, '首爾').google).toContain(encodeURIComponent('南山首爾塔 首爾'));
    expect(mapLinks('x', 'https://naver.me/abc', '首爾').direct).toBe('https://naver.me/abc');
  });
});
