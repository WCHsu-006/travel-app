import Papa from 'papaparse';
import { hangulPart } from './maps';
import { MEALS, uid, type Day, type Item, type Meal, type Trip, type Wish } from './types';

/** Decode bytes as UTF-8, falling back to Big5 (Excel on Traditional-Chinese Windows). */
export function decodeCsv(buf: ArrayBuffer | Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^\uFEFF/, '');
  } catch {
    return new TextDecoder('big5').decode(buf);
  }
}

const clean = (s: string | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
const isBlank = (row: string[]) => row.every((c) => !clean(c));
const DAY_RE = /^day\s*\d+$/i;
const DATE_RE = /^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/;

/** Split one schedule cell into time / meal / title / note. */
export function parseItem(raw: string): Omit<Item, 'id'> {
  let text = clean(raw);
  let time: string | undefined;
  let meal: Meal | undefined;
  let note: string | undefined;

  const t = text.match(/^(\d{1,2}):(\d{2})\s*/);
  if (t) {
    time = `${t[1].padStart(2, '0')}:${t[2]}`;
    text = text.slice(t[0].length);
  }
  const m = text.match(/^(早餐|午餐|下午茶|晚餐|宵夜)\s*[:：]\s*/);
  if (m) {
    meal = m[1] as Meal;
    text = text.slice(m[0].length);
  }
  const n = text.match(/\s*[(（]([^()（）]*)[)）]\s*$/);
  if (n) {
    note = n[1].trim();
    text = text.slice(0, n.index).trim();
    const nt = note.match(/(\d{1,2}):(\d{2})/);
    if (!time && nt) time = `${nt[1].padStart(2, '0')}:${nt[2]}`;
  }
  return { time, meal, title: text || clean(raw), note };
}

function isSectionHeader(rows: string[][], i: number): boolean {
  if (i === 0 || !isBlank(rows[i - 1]) || isBlank(rows[i])) return false;
  if (i + 1 >= rows.length || isBlank(rows[i + 1])) return false;
  const cells = rows[i].map(clean).filter(Boolean);
  if (new Set(cells).size === 1 && cells.length > 1) return true;
  return cells.every((c) => c.length <= 7 && !/[:：\d]/.test(c));
}

export function tripNameFromFile(fileName: string): string {
  return fileName.replace(/\.csv$/i, '').replace(/\s*-\s*工作表\d*$/, '').trim() || '我的旅程';
}

export function parseTripCsv(text: string, name: string, destination = ''): Trip {
  const rows = Papa.parse<string[]>(text, { skipEmptyLines: false }).data.map((r) =>
    r.map((c) => c ?? ''),
  );
  const width = Math.max(0, ...rows.map((r) => r.length));
  for (const r of rows) while (r.length < width) r.push('');

  let lodging: string | undefined;
  const dayRow = rows.findIndex((r) => r.some((c) => DAY_RE.test(clean(c))));
  if (dayRow < 0) throw new Error('找不到 DAY1、DAY2… 這一列，請確認 CSV 格式');
  for (let i = 0; i < dayRow; i++) {
    const cells = rows[i].map(clean).filter(Boolean);
    if (cells.length === 1 && !lodging) lodging = cells[0];
  }

  const dayCols: number[] = [];
  rows[dayRow].forEach((c, col) => DAY_RE.test(clean(c)) && dayCols.push(col));
  const days: Day[] = dayCols.map((col) => ({ id: uid(), label: clean(rows[dayRow][col]).toUpperCase().replace(/\s+/g, ''), items: [] }));

  // Header rows right under DAY: dates and weekdays.
  let r = dayRow + 1;
  while (r < rows.length) {
    const cells = dayCols.map((c) => clean(rows[r][c]));
    if (cells.some((c) => DATE_RE.test(c))) {
      cells.forEach((c, k) => {
        const d = c.match(DATE_RE);
        if (d) days[k].date = `${d[1]}-${d[2].padStart(2, '0')}-${d[3].padStart(2, '0')}`;
      });
      r++;
    } else if (cells.every((c) => !c || /^(mon|tue|wed|thu|fri|sat|sun|週.|星期.|[一二三四五六日])$/i.test(c))) {
      r++;
      if (cells.every((c) => !c)) break;
    } else break;
  }

  // Schedule rows until the first backup-section header.
  for (; r < rows.length && !isSectionHeader(rows, r); r++) {
    dayCols.forEach((col, k) => {
      const v = clean(rows[r][col]);
      if (v) {
        const it = parseItem(v);
        days[k].items.push({ id: uid(), ...it, place: hangulPart(it.title) ?? undefined });
      }
    });
  }

  // Everything after is backup options ("口袋名單").
  const wishes: Wish[] = [];
  let headers: string[] = [];
  for (; r < rows.length; r++) {
    if (isBlank(rows[r])) continue;
    if (isSectionHeader(rows, r)) {
      headers = rows[r].map(clean);
      continue;
    }
    rows[r].forEach((c, col) => {
      const v = clean(c);
      if (!v) return;
      let h = '';
      for (let k = col; k >= 0 && !h; k--) h = headers[k] ?? '';
      wishes.push({ id: uid(), category: h || '其他', title: v });
    });
  }

  // Link backups that already appear in the schedule.
  const norm = (s: string) => s.replace(/[\s()（）\-–]/g, '').toLowerCase();
  for (const w of wishes) {
    const key = norm(w.title);
    for (const d of days)
      for (const it of d.items) {
        const t = norm(it.title);
        if (!it.wishId && key.length >= 4 && (t.includes(key) || key.includes(t))) it.wishId = w.id;
      }
  }

  return { id: uid(), name, destination, lodging, days, wishes, updatedAt: Date.now() };
}

export { MEALS };
