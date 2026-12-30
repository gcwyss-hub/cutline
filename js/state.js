// What the app knows right now, and the only place that writes it down.
import * as db from './store.js';
import { dayKey, addDays, diffDays, weekOf, trend, mean, round, isWork, clamp } from './calc.js';
import { LIBRARY } from './program.js';
import { PROGRAMS } from './programs.js';

export const LB = 0.45359237;
export const DEFAULTS = {
  ready: false, phase: 'cut', start: null, weeks: 6, startKg: null, goalKg: null, cm: null, age: null, sex: 'm', activity: 1.55,
  kcal: 2200, protein: 180, carbs: 230, fat: 62, fibre: 30, steps: 9000, sleep: 7.5, water: 2000, perWeek: 4,
  lift: 'kg', bar: 20, awake: true, sound: 'mix', nextIdx: 0, lastBackup: null, deload: null, habits: ['Creatine'], custom: [], notes: {}, rests: {}, steps_: {}, checkin: null, hide: {}, track: {}, avoid: [], menu: null,
};
export const S = { cfg: { ...DEFAULTS }, days: new Map(), workouts: [], foods: new Map(), photos: [], active: null, day: dayKey(), ai: {}, snaps: [] };

let onChange = () => {}, onFail = () => {};
export const listen = (change, fail) => { onChange = change; onFail = fail; };
export const refresh = () => onChange();
// Other open copies of the app reload when this one saves, so an old copy cannot write over newer data.
const wire = 'BroadcastChannel' in globalThis ? new BroadcastChannel('cutline') : null;
let held = Promise.resolve(), saves = 0;                                           // a save made or retried here must land before the data is read again
if (wire) wire.onmessage = async () => { try { await load(); } catch { await new Promise(r => setTimeout(r, 300)); await load(); } onChange(); };

export const told = () => wire?.postMessage('saved');
// iOS can stop the storage of an app in the background, so a save that fails is tried once more. By then something newer may
// have been saved, so each job reads what to write at the moment it runs.
async function save(job, again = true) {
  saves++;
  try { await job(); told(); return true; }
  catch (e) { if (again && e?.name !== 'QuotaExceededError') { const next = new Promise(r => setTimeout(r, 300)).then(() => save(job, false)); held = Promise.allSettled([held, next]); return next; } onFail(e?.name === 'QuotaExceededError' ? 'Your phone is out of space, so that was not saved.' : 'That was not saved. Close the app fully, open it and try again.'); return false; }
}

export async function load() {
  let rows, at, wait;
  do { wait = held; await wait; at = saves; rows = await Promise.all(['kv', 'days', 'workouts', 'foods', 'photos', 'local'].map(db.all)); } while (at !== saves || wait !== held);   // something was saved while reading, so read again
  const [kv, days, workouts, foods, photos, local] = rows;
  const get = k => kv.find(r => r.k === k)?.v;
  S.cfg = { ...DEFAULTS, ...get('cfg') };
  S.cfg.program ??= structuredClone(planOf().days);
  S.active = get('active') ?? null;
  S.days = new Map(days.map(d => [d.day, d]));
  S.workouts = workouts.sort((a, b) => a.start - b.start);
  S.foods = new Map(foods.map(f => [f.id, f]));
  S.photos = photos.map(({ data, ...p }) => p).sort((a, b) => a.day < b.day ? -1 : 1);
  S.ai = local.find(r => r.k === 'ai') ?? {};
  S.snaps = local.filter(r => r.k !== 'ai').sort((a, b) => a.t - b.t);
}

const sync = (store, id, now) => save(() => { const row = now(); return row ? db.put(store, row) : db.remove(store, id); });
export const setCfg = patch => { Object.assign(S.cfg, patch); return save(() => db.put('kv', { k: 'cfg', v: S.cfg })); };
export const day = (k = S.day) => S.days.get(k) ?? { day: k };
export const setDay = (patch, k = S.day) => { const d = { ...day(k), ...patch }; S.days.set(k, d); return save(() => db.put('days', S.days.get(k) ?? d)); };
export const saveActive = () => save(() => S.active ? db.put('kv', { k: 'active', v: S.active }) : db.remove('kv', 'active'));
export async function saveWorkout(w) {
  S.workouts = [...S.workouts.filter(x => x.id !== w.id), w].sort((a, b) => a.start - b.start);
  return sync('workouts', w.id, () => S.workouts.find(x => x.id === w.id));
}
export const dropWorkout = id => { S.workouts = S.workouts.filter(w => w.id !== id); return sync('workouts', id, () => S.workouts.find(w => w.id === id)); };
export const saveFood = f => { S.foods.set(f.id, f); return sync('foods', f.id, () => S.foods.get(f.id)); };
export const dropFood = id => { S.foods.delete(id); return sync('foods', id, () => S.foods.get(id)); };
export async function savePhoto(p) { const ok = await save(() => db.put('photos', p)); if (ok) { const { data, ...meta } = p; S.photos = [...S.photos, meta].sort((a, b) => a.day < b.day ? -1 : 1); } return ok; }
export const dropPhoto = id => { S.photos = S.photos.filter(p => p.id !== id); return save(async () => { if (!S.photos.some(p => p.id === id)) await db.remove('photos', id); }); };
// Kept on this phone only: the Claude key, and food photos until they have been read.
export const setAi = patch => { S.ai = { ...S.ai, ...patch, k: 'ai' }; return sync('local', 'ai', () => S.ai.k && S.ai); };
export const forgetAi = () => { S.ai = {}; return sync('local', 'ai', () => S.ai.k && S.ai); };
const snapRow = id => { const s = S.snaps.find(x => x.id === id); return s && { ...s, k: `snap:${id}` }; };
export const saveSnap = s => { S.snaps = [...S.snaps.filter(x => x.id !== s.id), s].sort((a, b) => a.t - b.t); return sync('local', `snap:${s.id}`, () => snapRow(s.id)); };
export const dropSnap = id => { S.snaps = S.snaps.filter(x => x.id !== id); return sync('local', `snap:${id}`, () => snapRow(id)); };
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------- units ---------- */
export const unit = () => S.cfg.lift;
export const toUnit = kg => kg == null ? null : S.cfg.lift === 'lb' ? round(kg / LB, 1) : round(kg, 2);
export const toKg = n => n == null ? null : S.cfg.lift === 'lb' ? n * LB : n;

/* ---------- exercises ---------- */
export const library = () => [...LIBRARY, ...S.cfg.custom];
const UNKNOWN = { m: 'other', m2: [], eq: 'machine', comp: false };
export const exercise = id => library().find(e => e.id === id) ?? { ...UNKNOWN, id };
export const stepOf = id => {                                                   // smallest jump, in the lifter's unit
  if (S.cfg.steps_[id]) return S.cfg.steps_[id];
  const e = exercise(id), lb = S.cfg.lift === 'lb', legs = ['quads', 'hamstrings', 'glutes'].includes(e.m);
  if (e.m === 'side_delts' || e.m === 'rear_delts') return lb ? 2.5 : 1;
  if (e.eq === 'dumbbell') return lb ? 5 : 2;
  if ((e.eq === 'barbell' || e.eq === 'smith') && legs) return lb ? 10 : 5;
  return lb ? 5 : 2.5;
};
// Pull-ups, dips and push-ups move the body too. Ab work does not count it.
export const liftOpt = (id, k = dayKey()) => { const e = exercise(id); return { assist: !!e.assist, bw: e.assist || (e.eq === 'bodyweight' && e.comp) ? (weightOn(k) ?? 0) : 0 }; };
// Every past session of one lift, newest first.
export const sessions = (id, skip) => S.workouts.filter(w => w.id !== skip).flatMap(w => w.ex.filter(e => e.id === id).map(e => ({ w, sets: e.sets, lo: e.lo, hi: e.hi }))).filter(s => s.sets.some(isWork)).reverse();
export const inUnit = sets => sets.map(s => ({ ...s, kg: toUnit(s.kg) }));

/* ---------- body ---------- */
export const weights = () => [...S.days.values()].filter(d => d.kg > 0).map(d => ({ day: d.day, kg: d.kg }));
export const trended = () => trend(weights());
export function weightOn(k) {
  const t = trended(); if (!t.length) return S.cfg.startKg;
  return (t.filter(p => p.day <= k).at(-1) ?? t[0]).trend;
}

/* ---------- food ---------- */
export const NUT = ['k', 'p', 'c', 'f', 'fi'];
export const sum = items => Object.fromEntries(NUT.map(n => [n, (items || []).reduce((s, i) => s + (i[n] || 0), 0)]));
export const eaten = (k = S.day) => sum(day(k).food);
export const intake = () => [...S.days.values()].filter(d => d.food?.length && !d.skip).map(d => ({ day: d.day, kcal: sum(d.food).k }));

/* ---------- the plan ---------- */
export const endDay = () => S.cfg.start ? addDays(S.cfg.start, S.cfg.weeks * 7) : null;
export const weekNo = (k = dayKey()) => S.cfg.start ? Math.floor(diffDays(S.cfg.start, k) / 7) + 1 : 1;
export const plannedKg = k => {
  const { start, startKg, goalKg, weeks } = S.cfg; if (!start || !startKg || !goalKg) return null;
  return startKg + (goalKg - startKg) * clamp(diffDays(start, k) / (weeks * 7), 0, 1);
};
export const workoutsOn = k => S.workouts.filter(w => w.day === k);
export const doneThisWeek = (k = dayKey()) => { const a = weekOf(k), b = addDays(a, 6); return S.workouts.filter(w => w.day >= a && w.day <= b).length; };
// The program being followed. Someone who never switched is on the first one, counted from the day they started.
export const planOf = () => PROGRAMS.find(p => p.id === S.cfg.plan?.id) ?? PROGRAMS[0];
export const planStart = () => S.cfg.plan?.start ?? S.cfg.start;
export const planWeek = (k = dayKey()) => planStart() ? Math.max(1, Math.floor(diffDays(planStart(), k) / 7) + 1) : 1;
export const planNow = () => planOf().byWeek[planWeek() - 1] ?? null;             // null once the program is over
// What the plan asks for this week: more reps left at the start, fewer sets in an easy week.
export function weekly(p) {
  const w = planNow(); if (!w) return p;
  return { ...p, sets: Math.max(1, Math.round(p.sets * w.sets)), rir: Math.min(4, p.rir + w.rir) };
}
export const setsOf = days => { const t = {}; for (const d of days) for (const e of d.ex) { const l = exercise(e.id); t[l.m] = (t[l.m] || 0) + e.sets; for (const m of l.m2) t[m] = (t[m] || 0) + e.sets / 2; } return Object.entries(t).sort((a, b) => b[1] - a[1]); };
export const nextDay = () => S.cfg.program[S.cfg.nextIdx % S.cfg.program.length];

// Sets per muscle in a week: 1 for the main muscle, a half for the ones helping.
export function weeklySets(from, to = addDays(from, 6)) {
  const out = {};
  for (const w of S.workouts) if (w.day >= from && w.day <= to) for (const e of w.ex) {
    const lib = exercise(e.id), n = e.sets.filter(s => isWork(s) && !(s.rir > 4)).length;
    out[lib.m] = (out[lib.m] || 0) + n; for (const m of lib.m2) out[m] = (out[m] || 0) + n / 2;
  }
  return out;
}

// Steps and sleep are off unless someone turns them on in Settings. What was logged stays saved either way.
export const tracks = id => !!S.cfg.track?.[id];
// The plates on the bar, one for each daily target. `v` is 0 to 1; `done` means the plate is on.
export function plates(k = S.day) {
  const d = day(k), c = S.cfg, e = eaten(k), trained = workoutsOn(k).length > 0, food = e.k > 0;
  const kcalOk = e.k >= c.kcal * 0.85 && e.k <= c.kcal * 1.05, proOk = e.p >= c.protein * 0.9;
  return [
    { id: 'train', name: 'Train', v: trained || d.rest ? 1 : S.active?.day === k ? 0.4 : 0, done: trained || !!d.rest, rest: !trained && !!d.rest, say: trained ? 'Done' : d.rest ? 'Rest day' : S.active?.day === k ? 'Started' : 'To do' },
    { id: 'food', name: 'Food', v: food ? clamp(Math.min(e.k / (c.kcal * 0.85), e.p / (c.protein * 0.9)), 0, kcalOk && proOk ? 1 : 0.94) : 0, done: kcalOk && proOk, say: !food ? 'To do' : e.k > c.kcal * 1.05 ? `${Math.round(e.k - c.kcal).toLocaleString('en')} over` : kcalOk && proOk ? 'On target' : !proOk ? `${Math.ceil(c.protein - e.p)} g protein left` : `${Math.round(c.kcal - e.k).toLocaleString('en')} left` },
    tracks('steps') && { id: 'steps', name: 'Steps', v: clamp((d.steps || 0) / c.steps, 0, 1), done: d.steps >= c.steps, say: d.steps ? d.steps.toLocaleString('en') : 'To do' },
    tracks('sleep') && { id: 'sleep', name: 'Sleep', v: clamp((d.sleep || 0) / c.sleep, 0, 1), done: d.sleep >= c.sleep, say: d.sleep ? `${Math.floor(d.sleep)}h ${String(Math.round(d.sleep % 1 * 60)).padStart(2, '0')}` : 'To do' },
    { id: 'weigh', name: 'Weigh-in', v: d.kg ? 1 : 0, done: !!d.kg, say: d.kg ? `${d.kg.toFixed(1)} kg` : 'To do' },
  ].filter(Boolean);
}
export const logged = k => { const d = S.days.get(k); return !!(d && (d.kg || d.food?.length || d.steps || d.sleep)) || workoutsOn(k).length > 0; };
// Days checked in out of the last seven. It never resets to zero, so one missed day costs one day.
export const checkedIn = (k = dayKey()) => Array.from({ length: 7 }, (_, i) => addDays(k, -i)).filter(logged).length;
export const average = (field, days, end = dayKey()) => mean(Array.from({ length: days }, (_, i) => field(addDays(end, -i))).filter(n => n > 0));
