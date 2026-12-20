import { readFileSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodeCsv, parseTripCsv } from '../src/csv';
import { encodeTrip, readSharedTrip } from '../src/share';

const f = 'test/seoul.csv';
describe.runIf(existsSync(f))('share link', () => {
  it('round-trips compactly', async () => {
    const t = parseTripCsv(decodeCsv(new Uint8Array(readFileSync(f))), '2026.12韓國首爾', '首爾');
    t.members = ['我', '爸爸']; t.rateToTwd = 0.0223; t.localCurrency = 'KRW';
    t.expenses = [{ id: 'x', title: '餃子', amount: 45000, currency: 'KRW', category: '餐飲', payer: '我', splitAmong: [], dayId: t.days[1].id, createdAt: 0 }];
    const code = await encodeTrip(t);
    console.log('share code length', code.length);
    const back = (await readSharedTrip('https://x/#z=' + code))!;
    const strip = (x: typeof t) => ({ ...x, updatedAt: 0, days: x.days.map((d) => ({ ...d, id: 0, items: d.items.map((i) => ({ ...i, id: 0, wishId: i.wishId ? x.wishes.find((w) => w.id === i.wishId)!.title : 0 })) })), wishes: x.wishes.map((w) => ({ ...w, id: 0 })).sort((a, b) => (a.category + a.title).localeCompare(b.category + b.title)), expenses: x.expenses!.map((e) => ({ ...e, id: 0, createdAt: 0, dayId: x.days.findIndex((d) => d.id === e.dayId) })) });
    expect(JSON.parse(JSON.stringify(strip(back)))).toEqual(JSON.parse(JSON.stringify(strip(t))));
    expect(code.length).toBeLessThan(3500);
  });
});
