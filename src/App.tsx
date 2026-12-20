import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { decodeCsv, parseTripCsv, tripNameFromFile } from './csv';
import { googleUrl, naverUrl } from './maps';
import { downloadJson, readSharedTrip, shareUrl } from './share';
import { useTrips } from './store';
import { MEALS, uid, type Day, type Item, type Meal, type Trip, type Wish } from './types';

const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
const KNOWN_CITIES = ['首爾', '釜山', '濟州', '東京', '大阪', '京都', '福岡', '沖繩', '曼谷', '香港', '台北', '台南', '高雄'];

function fmtDate(iso?: string) {
  if (!iso) return '';
  const d = new Date(iso + 'T00:00:00');
  return `${d.getMonth() + 1}/${d.getDate()}（${WEEK[d.getDay()]}）`;
}
const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const guessDestination = (name: string) => KNOWN_CITIES.find((c) => name.includes(c)) ?? '';

function useHash() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash;
}
const go = (h: string) => {
  location.hash = h;
};

export default function App() {
  const { trips, saveTrip, deleteTrip } = useTrips();
  const hash = useHash();
  const shared = useMemo(() => readSharedTrip(hash), [hash]);
  const tripId = hash.match(/^#t\/(.+)$/)?.[1];
  const trip = trips.find((t) => t.id === tripId);

  if (shared) {
    const existing = trips.find((t) => t.id === shared.id);
    return (
      <div className="page center">
        <div className="card share-in">
          <h2>收到一份行程</h2>
          <p className="big">{shared.name}</p>
          <p className="muted">
            {shared.days.length} 天 · {shared.days.reduce((n, d) => n + d.items.length, 0)} 個行程 · {shared.wishes.length} 個口袋名單
          </p>
          {existing && <p className="warn">你手機裡已經有這份行程，儲存會用這個版本覆蓋。</p>}
          <button
            className="btn primary block"
            onClick={() => {
              saveTrip(shared);
              go(`t/${shared.id}`);
            }}
          >
            {existing ? '更新到這個版本' : '儲存到我的手機'}
          </button>
          <button className="btn block" onClick={() => go('')}>
            取消
          </button>
        </div>
      </div>
    );
  }

  if (trip) return <TripView trip={trip} save={saveTrip} remove={() => (deleteTrip(trip.id), go(''))} />;
  return <Home trips={trips} save={saveTrip} />;
}

/* ---------------- Home ---------------- */

function Home({ trips, save }: { trips: Trip[]; save: (t: Trip) => void }) {
  const csvRef = useRef<HTMLInputElement>(null);
  const jsonRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);

  async function onCsv(file?: File) {
    if (!file) return;
    setError('');
    try {
      const name = tripNameFromFile(file.name);
      const trip = parseTripCsv(decodeCsv(await file.arrayBuffer()), name, guessDestination(name));
      save(trip);
      go(`t/${trip.id}`);
    } catch (e) {
      setError(`匯入失敗：${(e as Error).message}`);
    }
  }
  async function onJson(file?: File) {
    if (!file) return;
    try {
      const t = JSON.parse(await file.text()) as Trip;
      if (!Array.isArray(t.days)) throw new Error('不是行程備份檔');
      save(t);
      go(`t/${t.id}`);
    } catch (e) {
      setError(`匯入失敗：${(e as Error).message}`);
    }
  }

  return (
    <div className="page">
      <header className="top">
        <h1>我的旅程</h1>
      </header>
      <main className="pad">
        {trips.length === 0 && (
          <div className="empty">
            <p>還沒有行程。</p>
            <p className="muted">匯入你的 CSV 行程表，或新增一趟空白旅程。</p>
          </div>
        )}
        {trips.map((t) => {
          const first = t.days.find((d) => d.date)?.date;
          const last = [...t.days].reverse().find((d) => d.date)?.date;
          return (
            <button key={t.id} className="card trip-card" onClick={() => go(`t/${t.id}`)}>
              <div className="trip-name">{t.name}</div>
              <div className="muted">
                {first ? `${fmtDate(first)} – ${fmtDate(last)} · ` : ''}
                {t.days.length} 天
              </div>
            </button>
          );
        })}
        {error && <p className="warn">{error}</p>}
        <div className="stack">
          <button className="btn primary block" onClick={() => csvRef.current?.click()}>
            匯入 CSV 行程表
          </button>
          <button className="btn block" onClick={() => setCreating(true)}>
            新增空白旅程
          </button>
          <button className="btn ghost block" onClick={() => jsonRef.current?.click()}>
            匯入備份檔（.json）
          </button>
        </div>
        <input ref={csvRef} type="file" accept=".csv,text/csv" hidden onChange={(e) => onCsv(e.target.files?.[0])} />
        <input ref={jsonRef} type="file" accept=".json,application/json" hidden onChange={(e) => onJson(e.target.files?.[0])} />
      </main>
      {creating && <NewTripSheet onClose={() => setCreating(false)} onCreate={(t) => (save(t), go(`t/${t.id}`))} />}
    </div>
  );
}

function NewTripSheet({ onClose, onCreate }: { onClose: () => void; onCreate: (t: Trip) => void }) {
  const [name, setName] = useState('');
  const [dest, setDest] = useState('');
  const [start, setStart] = useState(todayIso());
  const [n, setN] = useState(3);
  return (
    <Sheet title="新增旅程" onClose={onClose}>
      <label>
        名稱
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="例：2027.04 京都賞櫻" />
      </label>
      <label>
        目的地（地圖搜尋用）
        <input value={dest} onChange={(e) => setDest(e.target.value)} placeholder="例：京都" />
      </label>
      <div className="row2">
        <label>
          出發日
          <input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
        <label>
          天數
          <input type="number" min={1} max={60} value={n} onChange={(e) => setN(Math.max(1, +e.target.value || 1))} />
        </label>
      </div>
      <button
        className="btn primary block"
        disabled={!name.trim()}
        onClick={() => {
          const s = new Date(start + 'T00:00:00');
          const days: Day[] = Array.from({ length: n }, (_, i) => {
            const d = new Date(s);
            d.setDate(s.getDate() + i);
            const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            return { id: uid(), label: `DAY${i + 1}`, date: iso, items: [] };
          });
          onCreate({ id: uid(), name: name.trim(), destination: dest.trim(), days, wishes: [], updatedAt: Date.now() });
        }}
      >
        建立
      </button>
    </Sheet>
  );
}

/* ---------------- Trip ---------------- */

type Tab = 'plan' | 'wish';

function TripView({ trip, save, remove }: { trip: Trip; save: (t: Trip) => void; remove: () => void }) {
  const [tab, setTab] = useState<Tab>('plan');
  const [dayId, setDayId] = useState(() => (trip.days.find((d) => d.date === todayIso()) ?? trip.days[0])?.id);
  const [editing, setEditing] = useState<{ dayId: string; item?: Item } | null>(null);
  const [sharing, setSharing] = useState(false);
  const [settings, setSettings] = useState(false);
  const [reorder, setReorder] = useState(false);
  const day = trip.days.find((d) => d.id === dayId) ?? trip.days[0];

  const update = (fn: (t: Trip) => Trip) => save(fn(structuredClone(trip)));

  const scheduledIn = useMemo(() => {
    const m = new Map<string, string>();
    for (const d of trip.days) for (const it of d.items) if (it.wishId) m.set(it.wishId, d.label);
    return m;
  }, [trip]);

  function moveItem(itemId: string, delta: number) {
    update((t) => {
      const d = t.days.find((x) => x.id === day.id)!;
      const i = d.items.findIndex((x) => x.id === itemId);
      const j = i + delta;
      if (j < 0 || j >= d.items.length) return t;
      [d.items[i], d.items[j]] = [d.items[j], d.items[i]];
      return t;
    });
  }

  return (
    <div className="page has-tabs">
      <header className="top">
        <button className="icon-btn" onClick={() => go('')} aria-label="返回">
          ‹
        </button>
        <h1 className="ellipsis">{trip.name}</h1>
        <button className="icon-btn" onClick={() => setSharing(true)} aria-label="分享">
          分享
        </button>
        <button className="icon-btn" onClick={() => setSettings(true)} aria-label="設定">
          ⋯
        </button>
      </header>

      {tab === 'plan' && day && (
        <>
          <nav className="days">
            {trip.days.map((d) => (
              <button key={d.id} className={`day-chip ${d.id === day.id ? 'on' : ''}`} onClick={() => setDayId(d.id)}>
                <b>{d.label}</b>
                <span>{fmtDate(d.date)}</span>
              </button>
            ))}
            <button
              className="day-chip add"
              onClick={() =>
                update((t) => {
                  const last = t.days[t.days.length - 1];
                  let date: string | undefined;
                  if (last?.date) {
                    const x = new Date(last.date + 'T00:00:00');
                    x.setDate(x.getDate() + 1);
                    date = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
                  }
                  t.days.push({ id: uid(), label: `DAY${t.days.length + 1}`, date, items: [] });
                  return t;
                })
              }
            >
              ＋
            </button>
          </nav>
          <main className="pad">
            {trip.lodging && <div className="lodging">住宿：{trip.lodging}</div>}
            <div className="list-head">
              <span className="muted">{day.items.length} 個行程</span>
              {day.items.length > 1 && (
                <button className="link" onClick={() => setReorder(!reorder)}>
                  {reorder ? '完成' : '調整順序'}
                </button>
              )}
            </div>
            {day.items.length === 0 && <p className="muted center-text">這天還沒有行程，點下方「新增行程」或從口袋名單排入。</p>}
            <ol className="items">
              {day.items.map((it, i) => (
                <li key={it.id} className="item">
                  {it.time && <div className="item-time">{it.time}</div>}
                  <div className="item-body">
                    <div className="item-main" onClick={() => !reorder && setEditing({ dayId: day.id, item: it })}>
                      <div className="item-title">
                        {it.meal && <span className={`tag meal-${MEALS.indexOf(it.meal)}`}>{it.meal}</span>}
                        {it.title}
                      </div>
                      {it.note && <div className="item-note">{it.note}</div>}
                    </div>
                    {!reorder && <MapLinks title={it.title} destination={trip.destination} />}
                  </div>
                  {reorder && (
                    <div className="item-actions">
                      <button className="mini" disabled={i === 0} onClick={() => moveItem(it.id, -1)}>
                        ↑
                      </button>
                      <button className="mini" disabled={i === day.items.length - 1} onClick={() => moveItem(it.id, 1)}>
                        ↓
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ol>
            <button className="btn primary block" onClick={() => setEditing({ dayId: day.id })}>
              ＋ 新增行程
            </button>
          </main>
        </>
      )}

      {tab === 'wish' && (
        <WishList
          trip={trip}
          scheduledIn={scheduledIn}
          onSchedule={(w, targetDay) =>
            update((t) => {
              t.days.find((d) => d.id === targetDay)!.items.push({ id: uid(), title: w.title, wishId: w.id });
              return t;
            })
          }
          onAdd={(w) => update((t) => (t.wishes.push(w), t))}
          onDelete={(id) => update((t) => ((t.wishes = t.wishes.filter((w) => w.id !== id)), t))}
        />
      )}

      <nav className="tabbar">
        <button className={tab === 'plan' ? 'on' : ''} onClick={() => setTab('plan')}>
          行程
        </button>
        <button className={tab === 'wish' ? 'on' : ''} onClick={() => setTab('wish')}>
          口袋名單（{trip.wishes.length}）
        </button>
      </nav>

      {editing && (
        <ItemSheet
          trip={trip}
          dayId={editing.dayId}
          item={editing.item}
          onClose={() => setEditing(null)}
          onSave={(item, toDay) =>
            update((t) => {
              for (const d of t.days) d.items = d.items.filter((x) => x.id !== item.id || d.id === toDay);
              const target = t.days.find((d) => d.id === toDay)!;
              const idx = target.items.findIndex((x) => x.id === item.id);
              if (idx >= 0) target.items[idx] = item;
              else target.items.push(item);
              return t;
            })
          }
          onDelete={(id) =>
            update((t) => {
              for (const d of t.days) d.items = d.items.filter((x) => x.id !== id);
              return t;
            })
          }
        />
      )}
      {sharing && <ShareSheet trip={trip} onClose={() => setSharing(false)} />}
      {settings && <SettingsSheet trip={trip} onClose={() => setSettings(false)} save={save} remove={remove} />}
    </div>
  );
}

function ItemSheet(props: {
  trip: Trip;
  dayId: string;
  item?: Item;
  onClose: () => void;
  onSave: (item: Item, dayId: string) => void;
  onDelete: (id: string) => void;
}) {
  const { trip, item, onClose } = props;
  const [title, setTitle] = useState(item?.title ?? '');
  const [time, setTime] = useState(item?.time ?? '');
  const [meal, setMeal] = useState<Meal | ''>(item?.meal ?? '');
  const [note, setNote] = useState(item?.note ?? '');
  const [dayId, setDayId] = useState(props.dayId);

  return (
    <Sheet title={item ? '編輯行程' : '新增行程'} onClose={onClose}>
      <label>
        名稱 / 地點
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例：南山首爾塔" autoFocus={!item} />
      </label>
      <div className="row2">
        <label>
          時間（可不填）
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
        <label>
          餐別
          <select value={meal} onChange={(e) => setMeal(e.target.value as Meal | '')}>
            <option value="">—</option>
            {MEALS.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
      </div>
      <label>
        備註
        <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="例：已預約 17:00" />
      </label>
      <label>
        排在哪一天
        <select value={dayId} onChange={(e) => setDayId(e.target.value)}>
          {trip.days.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label} {fmtDate(d.date)}
            </option>
          ))}
        </select>
      </label>
      <button
        className="btn primary block"
        disabled={!title.trim()}
        onClick={() => {
          props.onSave(
            { ...item, id: item?.id ?? uid(), title: title.trim(), time: time || undefined, meal: meal || undefined, note: note.trim() || undefined },
            dayId,
          );
          onClose();
        }}
      >
        儲存
      </button>
      {item && (
        <button
          className="btn danger block"
          onClick={() => {
            if (confirm(`刪除「${item.title}」？`)) {
              props.onDelete(item.id);
              onClose();
            }
          }}
        >
          刪除這個行程
        </button>
      )}
    </Sheet>
  );
}

function WishList(props: {
  trip: Trip;
  scheduledIn: Map<string, string>;
  onSchedule: (w: Wish, dayId: string) => void;
  onAdd: (w: Wish) => void;
  onDelete: (id: string) => void;
}) {
  const { trip, scheduledIn } = props;
  const cats = useMemo(() => [...new Set(trip.wishes.map((w) => w.category))], [trip.wishes]);
  const [cat, setCat] = useState<string>('全部');
  const [picking, setPicking] = useState<Wish | null>(null);
  const [adding, setAdding] = useState(false);
  const shown = trip.wishes.filter((w) => cat === '全部' || w.category === cat);
  const groups = (cat === '全部' ? cats : [cat]).map((c) => [c, shown.filter((w) => w.category === c)] as const);

  return (
    <>
      <nav className="days">
        {['全部', ...cats].map((c) => (
          <button key={c} className={`day-chip cat ${c === cat ? 'on' : ''}`} onClick={() => setCat(c)}>
            <b>{c}</b>
          </button>
        ))}
      </nav>
      <main className="pad">
        <p className="muted small">備案清單。點「排入」把它加到某一天的行程最後面。</p>
        {groups.map(([c, ws]) =>
          ws.length ? (
            <section key={c}>
              {cat === '全部' && <h3 className="group">{c}</h3>}
              <ul className="items">
                {ws.map((w) => (
                  <li key={w.id} className="item wish">
                    <div className="item-body">
                      <div className="item-title">{w.title}</div>
                      {scheduledIn.has(w.id) && <span className="tag done">已排入 {scheduledIn.get(w.id)}</span>}
                      <MapLinks title={w.title} destination={trip.destination} />
                    </div>
                    <button className="mini primary" onClick={() => setPicking(w)}>
                      排入
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null,
        )}
        <button className="btn block" onClick={() => setAdding(true)}>
          ＋ 新增到口袋名單
        </button>
      </main>
      {picking && (
        <Sheet title={`排入「${picking.title}」`} onClose={() => setPicking(null)}>
          {trip.days.map((d) => (
            <button
              key={d.id}
              className="btn block"
              onClick={() => {
                props.onSchedule(picking, d.id);
                setPicking(null);
              }}
            >
              {d.label} {fmtDate(d.date)}
            </button>
          ))}
          <button
            className="btn danger block"
            onClick={() => {
              if (confirm(`從口袋名單刪除「${picking.title}」？`)) {
                props.onDelete(picking.id);
                setPicking(null);
              }
            }}
          >
            從口袋名單刪除
          </button>
        </Sheet>
      )}
      {adding && <AddWishSheet cats={cats} onClose={() => setAdding(false)} onAdd={props.onAdd} />}
    </>
  );
}

function AddWishSheet({ cats, onClose, onAdd }: { cats: string[]; onClose: () => void; onAdd: (w: Wish) => void }) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(cats[0] ?? '美食');
  return (
    <Sheet title="新增到口袋名單" onClose={onClose}>
      <label>
        名稱 / 地點
        <input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
      </label>
      <label>
        分類
        <input list="wish-cats" value={category} onChange={(e) => setCategory(e.target.value)} />
        <datalist id="wish-cats">
          {cats.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </label>
      <button
        className="btn primary block"
        disabled={!title.trim()}
        onClick={() => {
          onAdd({ id: uid(), title: title.trim(), category: category.trim() || '其他' });
          onClose();
        }}
      >
        加入
      </button>
    </Sheet>
  );
}

function ShareSheet({ trip, onClose }: { trip: Trip; onClose: () => void }) {
  const url = useMemo(() => shareUrl(trip), [trip]);
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator.share === 'function';
  return (
    <Sheet title="分享行程" onClose={onClose}>
      <p className="small">
        把這個連結傳給家人朋友（LINE、訊息都可以）。對方打開後按「儲存到我的手機」，就有一份可離線看的行程。
      </p>
      <p className="small muted">
        連結裡就是目前這份行程的內容，之後你再修改，對方不會自動更新，需要重新傳一次連結。
      </p>
      {canShare && (
        <button className="btn primary block" onClick={() => navigator.share({ title: trip.name, url }).catch(() => {})}>
          傳送連結…
        </button>
      )}
      <button
        className={`btn block ${canShare ? '' : 'primary'}`}
        onClick={async () => {
          await navigator.clipboard.writeText(url);
          setCopied(true);
        }}
      >
        {copied ? '已複製 ✓' : '複製連結'}
      </button>
      <button className="btn ghost block" onClick={() => downloadJson(trip)}>
        下載備份檔（.json）
      </button>
    </Sheet>
  );
}

function SettingsSheet({ trip, onClose, save, remove }: { trip: Trip; onClose: () => void; save: (t: Trip) => void; remove: () => void }) {
  const [name, setName] = useState(trip.name);
  const [dest, setDest] = useState(trip.destination);
  const [lodging, setLodging] = useState(trip.lodging ?? '');
  return (
    <Sheet title="旅程設定" onClose={onClose}>
      <label>
        名稱
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label>
        目的地（地圖搜尋用）
        <input value={dest} onChange={(e) => setDest(e.target.value)} placeholder="例：首爾" />
      </label>
      <label>
        住宿
        <input value={lodging} onChange={(e) => setLodging(e.target.value)} />
      </label>
      <button
        className="btn primary block"
        onClick={() => {
          save({ ...trip, name: name.trim() || trip.name, destination: dest.trim(), lodging: lodging.trim() || undefined });
          onClose();
        }}
      >
        儲存
      </button>
      <button className="btn danger block" onClick={() => confirm(`刪除整趟「${trip.name}」？這無法復原。`) && remove()}>
        刪除這趟旅程
      </button>
    </Sheet>
  );
}

function MapLinks({ title, destination }: { title: string; destination: string }) {
  return (
    <div className="maps">
      <a href={naverUrl(title, destination)} target="_blank" rel="noreferrer">
        Naver 地圖
      </a>
      <a href={googleUrl(title, destination)} target="_blank" rel="noreferrer">
        Google 地圖
      </a>
    </div>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="關閉">
            ✕
          </button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}
