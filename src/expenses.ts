import type { Currency, Expense, Trip } from './types';

const KR = ['首爾', '釜山', '濟州', '韓國'];
const JP = ['東京', '大阪', '京都', '福岡', '沖繩', '日本'];
const FALLBACK_RATE: Record<Currency, number> = { KRW: 0.022, JPY: 0.21, USD: 32, TWD: 1 };

export function localCurrencyOf(trip: Trip): Currency {
  if (trip.localCurrency) return trip.localCurrency;
  const s = trip.destination + trip.name;
  if (KR.some((c) => s.includes(c))) return 'KRW';
  if (JP.some((c) => s.includes(c))) return 'JPY';
  return 'TWD';
}
export const rateOf = (trip: Trip) => trip.rateToTwd ?? FALLBACK_RATE[localCurrencyOf(trip)];

export function toTwd(e: Expense, trip: Trip): number {
  return e.currency === 'TWD' ? e.amount : e.amount * rateOf(trip);
}

const SYMBOL: Record<Currency, string> = { KRW: '₩', TWD: 'NT$', JPY: '¥', USD: 'US$' };
export function money(n: number, c: Currency): string {
  const digits = c === 'USD' ? 2 : 0;
  return `${SYMBOL[c]}${n.toLocaleString('zh-TW', { maximumFractionDigits: digits })}`;
}

export interface Summary {
  totalTwd: number;
  people: { name: string; paid: number; share: number }[];
  transfers: { from: string; to: string; amount: number }[];
}

export function summarize(trip: Trip): Summary {
  const members = trip.members ?? [];
  const paid = new Map<string, number>(members.map((m) => [m, 0]));
  const share = new Map<string, number>(members.map((m) => [m, 0]));
  let totalTwd = 0;
  for (const e of trip.expenses ?? []) {
    const v = toTwd(e, trip);
    totalTwd += v;
    paid.set(e.payer, (paid.get(e.payer) ?? 0) + v);
    const among = e.splitAmong.length ? e.splitAmong : members;
    if (!among.length) continue;
    for (const m of among) share.set(m, (share.get(m) ?? 0) + v / among.length);
  }
  const names = [...new Set([...paid.keys(), ...share.keys()])];
  const people = names.map((name) => ({ name, paid: paid.get(name) ?? 0, share: share.get(name) ?? 0 }));

  // Greedy settle-up: biggest debtor pays biggest creditor.
  const bal = people.map((p) => ({ name: p.name, v: p.paid - p.share }));
  const transfers: Summary['transfers'] = [];
  for (let guard = 0; guard < 100; guard++) {
    bal.sort((a, b) => a.v - b.v);
    const debtor = bal[0];
    const creditor = bal[bal.length - 1];
    if (!debtor || debtor.v > -0.5 || creditor.v < 0.5) break;
    const amt = Math.min(-debtor.v, creditor.v);
    transfers.push({ from: debtor.name, to: creditor.name, amount: Math.round(amt) });
    debtor.v += amt;
    creditor.v -= amt;
  }
  return { totalTwd, people, transfers };
}
