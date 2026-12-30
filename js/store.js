// Everything the user logs lives in IndexedDB on this device.
// The site shares its origin with other sites on the same account, so the database name is specific.
const DB = 'cutline-db', VERSION = 1;
// `local` holds the Claude key and food photos waiting to be read. It never goes into a backup, and a backup never touches it.
export const STORES = { kv: 'k', days: 'day', workouts: 'id', foods: 'id', photos: 'id', local: 'k' };
let opening, ready;                                                             // ready: the open database, so a save can start inside the tap that caused it

const wrap = req => new Promise((ok, no) => { req.onsuccess = () => ok(req.result); req.onerror = () => no(req.error); });
function open() {
  return opening ??= new Promise((ok, no) => {
    const req = indexedDB.open(DB, VERSION);
    req.onupgradeneeded = () => { for (const [name, keyPath] of Object.entries(STORES)) if (!req.result.objectStoreNames.contains(name)) req.result.createObjectStore(name, { keyPath }); };
    req.onsuccess = () => { req.result.onversionchange = () => { req.result.close(); opening = ready = null; }; req.result.onclose = () => { opening = ready = null; }; ok(ready = req.result); };
    req.onerror = () => { opening = ready = null; no(req.error); };
  });
}
// A connection that iOS closed in the background is dropped, so the next try opens a new one.
async function begin(names, mode) { const db = ready ?? await open(); try { return db.transaction(names, mode); } catch (e) { opening = ready = null; throw e; } }
// Resolves only once the transaction has committed, so "saved" on screen means saved on disk.
async function write(names, fn) {
  const tx = await begin(names, 'readwrite');
  const done = new Promise((ok, no) => { tx.oncomplete = () => ok(); tx.onabort = tx.onerror = () => no(tx.error); });
  try { fn(tx); } catch (e) { tx.abort(); await done.catch(() => {}); throw e; }        // without this, a bad row would leave the rows before it written
  tx.commit?.(); await done;                                                    // nothing more to add, so do not wait: the app may be closing
}
export const get = async (store, key) => wrap((await begin(store)).objectStore(store).get(key));
export const all = async store => wrap((await begin(store)).objectStore(store).getAll());
export const put = (store, value) => write([store], tx => tx.objectStore(store).put(value));
export const remove = (store, key) => write([store], tx => tx.objectStore(store).delete(key));

const to64 = buf => { const b = new Uint8Array(buf); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
const from64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;

export async function exportAll({ photos = false } = {}) {
  const data = {};
  for (const name of Object.keys(STORES)) if (name !== 'photos' && name !== 'local') data[name] = await all(name);
  if (photos) data.photos = (await all('photos')).map(p => ({ ...p, data: to64(p.data) }));
  return { app: 'cutline', version: VERSION, savedAt: new Date().toISOString(), data };
}
// A row the screens cannot draw would lock the app out of its own log, so the shape is checked before anything is replaced.
const obj = v => !!v && typeof v === 'object' && !Array.isArray(v), list = v => Array.isArray(v) && v.every(obj), maybe = (v, ok) => v == null || ok(v), isDay = v => /^\d{4}-\d\d-\d\d$/.test(v), given = (o, keys, ok) => keys.every(k => o[k] === undefined || ok(o[k]));
const isWorkout = w => obj(w) && isDay(w.day) && Number.isFinite(w.start) && list(w.ex) && w.ex.every(e => list(e.sets));
const isPlan = p => list(p) && p.length > 0 && p.every(d => list(d.ex));
const isCfg = c => obj(c) && given(c, ['habits', 'custom', 'avoid'], Array.isArray) && maybe(c.menu, m => obj(m) && isDay(m.start) && list(m.days)) && given(c, ['hide', 'track', 'notes', 'rests', 'steps_', 'kept'], obj) && given(c, ['kcal', 'protein', 'carbs', 'fat', 'fibre', 'steps', 'sleep', 'water', 'perWeek', 'weeks', 'nextIdx'], Number.isFinite) && given(c, ['program'], isPlan) && maybe(c.plan, p => obj(p) && maybe(p.start, isDay)) && Object.values(c.kept ?? {}).every(k => obj(k) && isPlan(k.program) && Number.isFinite(k.nextIdx) && Number.isFinite(k.week));
const SOUND = {
  kv: r => r.k === 'cfg' ? isCfg(r.v) : r.k !== 'active' || isWorkout(r.v),
  days: r => isDay(r.day) && maybe(r.food, list) && maybe(r.cardio, list) && ['kg', 'steps', 'sleep', 'water'].every(k => maybe(r[k], Number.isFinite)),
  workouts: isWorkout, foods: r => r.kind !== 'meal' || list(r.items), photos: r => typeof r.data === 'string' && isDay(r.day),
};
export function checkBackup(b) {
  if (b?.app !== 'cutline' || typeof b.data !== 'object' || !b.data) throw new Error('This file is not a Cutline backup.');
  if (b.version > VERSION) throw new Error('This backup was made by a newer version of Cutline. Update the app first.');
  for (const [name, rows] of Object.entries(b.data)) {
    if (!(name in STORES) || name === 'local' || !Array.isArray(rows) || rows.some(r => typeof r?.[STORES[name]] !== 'string' || !r[STORES[name]] || !SOUND[name](r))) throw new Error('This backup is damaged, so nothing was changed.');
  }
  return b;
}
// One transaction: either the whole backup goes in or nothing changes. A backup without photos leaves the photos alone.
export async function importAll(b) {
  const { data } = checkBackup(b), names = Object.keys(data), rows = { ...data };
  if (data.photos) rows.photos = data.photos.map(p => ({ ...p, data: from64(p.data) }));
  await write(names, tx => { for (const n of names) { const s = tx.objectStore(n); s.clear(); for (const row of rows[n]) s.put(row); } });
}
export const eraseAll = () => write(Object.keys(STORES), tx => { for (const n of Object.keys(STORES)) tx.objectStore(n).clear(); });
