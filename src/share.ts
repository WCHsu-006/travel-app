import { decompressFromEncodedURIComponent } from 'lz-string';
import { uid, type Currency, type Expense, type Meal, type Trip } from './types';

/* Compact form: no internal ids, short keys, wishes grouped by category. */
type C = {
  v: 2;
  i: string;
  n: string;
  d: string;
  l?: string;
  D: [string, string, [string, string?, string?, string?, (number | '')?, string?][]][];
  W: [string, string[]][];
  m?: string[];
  e?: [string, number, string, string, string, string[], number?][];
  c?: string;
  r?: number;
};

function pack(t: Trip): C {
  const wishIdx = new Map<string, number>();
  const W: C['W'] = [];
  let k = 0;
  for (const w of t.wishes) {
    let g = W.find((x) => x[0] === w.category);
    if (!g) W.push((g = [w.category, []]));
    g[1].push(w.title);
  }
  for (const [cat, titles] of W) titles.forEach((title) => {
    const w = t.wishes.find((x) => x.category === cat && x.title === title && !wishIdx.has(x.id));
    if (w) wishIdx.set(w.id, k);
    k++;
  });
  const trim = <T extends unknown[]>(a: T) => {
    while (a.length > 1 && (a[a.length - 1] === undefined || a[a.length - 1] === '')) a.pop();
    return a.map((x) => (x === undefined ? '' : x)) as T;
  };
  return {
    v: 2,
    i: t.id,
    n: t.name,
    d: t.destination,
    l: t.lodging,
    D: t.days.map((d) => [
      d.label,
      d.date ?? '',
      d.items.map((it) =>
        trim([it.title, it.time, it.meal, it.note, it.wishId ? wishIdx.get(it.wishId) : undefined, it.place] as [string, string?, string?, string?, (number | '')?, string?]),
      ),
    ]),
    W,
    m: t.members,
    e: t.expenses?.map((e) =>
      trim([e.title, e.amount, e.currency, e.category, e.payer, e.splitAmong, e.dayId ? t.days.findIndex((d) => d.id === e.dayId) : undefined] as [string, number, string, string, string, string[], number?]),
    ),
    c: t.localCurrency,
    r: t.rateToTwd,
  };
}

function unpack(c: C): Trip {
  const wishes = c.W.flatMap(([category, titles]) => titles.map((title) => ({ id: uid(), category, title })));
  const days = c.D.map(([label, date, items]) => ({
    id: uid(),
    label,
    date: date || undefined,
    items: items.map(([title, time, meal, note, wi, place]) => ({
      id: uid(),
      title,
      place: place || undefined,
      time: time || undefined,
      meal: (meal || undefined) as Meal | undefined,
      note: note || undefined,
      wishId: typeof wi === 'number' ? wishes[wi]?.id : undefined,
    })),
  }));
  const expenses: Expense[] | undefined = c.e?.map(([title, amount, currency, category, payer, splitAmong, di]) => ({
    id: uid(),
    title,
    amount,
    currency: currency as Currency,
    category,
    payer,
    splitAmong: splitAmong || [],
    dayId: typeof di === 'number' && di >= 0 ? days[di]?.id : undefined,
    createdAt: Date.now(),
  }));
  return {
    id: c.i,
    name: c.n,
    destination: c.d,
    lodging: c.l,
    days,
    wishes,
    members: c.m,
    expenses,
    localCurrency: c.c as Currency | undefined,
    rateToTwd: c.r,
    updatedAt: Date.now(),
  };
}

const b64url = (bytes: Uint8Array) => {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function deflate(text: string): Promise<Uint8Array> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function inflate(bytes: Uint8Array): Promise<string> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return await new Response(stream).text();
}

export async function encodeTrip(trip: Trip): Promise<string> {
  return b64url(await deflate(JSON.stringify(pack(trip))));
}

export async function shareUrl(trip: Trip): Promise<string> {
  const base = location.href.split('#')[0];
  return `${base}#z=${await encodeTrip(trip)}`;
}

/** Accepts a full share link (new #z= or old #s= format) or just its hash. */
export async function readSharedTrip(text: string): Promise<Trip | null> {
  const z = text.match(/#z=([A-Za-z0-9_-]+)/);
  if (z) {
    try {
      const c = JSON.parse(await inflate(fromB64url(z[1]))) as C;
      return c && c.v === 2 ? unpack(c) : null;
    } catch {
      return null;
    }
  }
  const s = text.match(/#s=([^\s]+)/);
  if (s) {
    try {
      const t = JSON.parse(decompressFromEncodedURIComponent(s[1]) || 'null');
      return t && Array.isArray(t.days) ? (t as Trip) : null;
    } catch {
      return null;
    }
  }
  return null;
}

export const isShareHash = (h: string) => /#[zs]=/.test(h);

export function downloadJson(trip: Trip) {
  const blob = new Blob([JSON.stringify(trip, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${trip.name}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
