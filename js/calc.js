// Pure maths. No DOM and no storage, so every rule here can be tested on its own.

export const KCAL_PER_KG = 7700;
const pad = n => String(n).padStart(2, '0');

// Days are local calendar days ("2026-12-29"), never UTC, so a late-night log stays on the right day.
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (k, n) => { const d = fromKey(k); d.setDate(d.getDate() + n); return dayKey(d); };
export const diffDays = (a, b) => Math.round((fromKey(b) - fromKey(a)) / 864e5);
export const round = (n, p = 0) => { const m = 10 ** p; return Math.round((n + Number.EPSILON) * m) / m; };
export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

// Estimated one-rep max (Epley). Past 12 reps the estimate is too loose to be worth showing.
export const e1rm = (kg, reps) => (!(kg > 0) || !(reps > 0) || reps > 12) ? null : reps === 1 ? kg : kg * (1 + reps / 30);

// Trend weight: a time-aware average that forgets with a 4-day time constant, so it follows a 6-week cut closely.
// It starts from the first three weigh-ins, because one odd first morning would bend the whole line.
export function trend(entries, tau = 4) {
  const sorted = [...entries].sort((a, b) => a.day < b.day ? -1 : 1), first = sorted.slice(0, 3);
  let t = first.reduce((s, e) => s + e.kg, 0) / (first.length || 1), last = null;
  return sorted.map(({ day, kg }) => {
    if (last) t += (1 - Math.exp(-diffDays(last, day) / tau)) * (kg - t);
    last = day;
    return { day, kg, trend: t };
  });
}

// kg per week: the least-squares slope through the last `days` of scale weights.
export function weeklyRate(entries, days = 21) {
  if (!entries.length) return null;
  const sorted = [...entries].sort((a, b) => a.day < b.day ? -1 : 1), end = sorted.at(-1).day;
  const pts = sorted.filter(e => diffDays(e.day, end) < days).map(e => [-diffDays(e.day, end), e.kg]);
  if (pts.length < 4 || pts.at(-1)[0] - pts[0][0] < 7) return null;
  const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length, my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const sxx = pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0);
  return pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / sxx * 7;
}

// Calories really burned per day = calories eaten minus what the change in weight accounts for.
export function measuredBurn(weights, intake, { days = 21, minDays = 14 } = {}) {
  const rate = weeklyRate(weights, days);
  if (rate === null) return null;
  const end = [...weights].sort((a, b) => a.day < b.day ? -1 : 1).at(-1).day;
  const eaten = intake.filter(i => { const d = diffDays(i.day, end); return i.kcal > 0 && d >= 0 && d < days; });
  if (eaten.length < minDays) return null;
  return clamp(eaten.reduce((s, i) => s + i.kcal, 0) / eaten.length - rate / 7 * KCAL_PER_KG, 1200, 5500);
}

export const mifflin = ({ kg, cm, age, sex }) => 10 * kg + 6.25 * cm - 5 * age + (sex === 'f' ? -161 : 5);

// Plates for one side of the bar, heaviest first. `left` is what cannot be loaded.
export function plates(total, bar = 20, sizes = [25, 20, 15, 10, 5, 2.5, 1.25]) {
  let side = (total - bar) / 2; const out = [];
  if (side < 0) return { plates: [], left: round(total - bar, 2) };
  for (const s of sizes) while (side >= s - 1e-9) { out.push(s); side -= s; }
  return { plates: out, left: round(side * 2, 2) };
}

// What the muscles really move. Pull-ups and dips count bodyweight; assisted pull-ups subtract the help.
export const loadOf = (kg, { bw = 0, assist = false } = {}) => assist ? Math.max(0, bw - (kg || 0)) : (kg || 0) + bw;
export const isWork = s => s.done && s.t !== 'w' && s.reps > 0;

// Double progression. Weights are in whatever unit the lifter uses; `step` is the smallest jump available.
// Returns a target for each set and the reason in plain words.
export function setTargets(last, prev, plan, step = 2.5, { bw = 0, assist = false, unit = 'kg', was = null } = {}) {
  const { sets: want, lo, hi, rir = 2 } = plan, fill = (kg, f) => Array.from({ length: want }, (_, i) => ({ kg, reps: f(i) }));
  const work = (last || []).filter(isWork);
  if (!work.length) return { why: 'new', text: `First time: pick a weight you could lift ${lo + rir} times, and stop at ${lo}`, sets: fill(null, () => lo) };
  const pick = assist ? Math.min : Math.max, kg = pick(...work.map(s => s.kg || 0)), top = work.filter(s => (s.kg || 0) === kg);
  const at = i => (top[i] ?? top.at(-1)).reps, dir = assist ? -1 : 1, next = Math.max(0, round(kg + dir * step, 3));
  // The program moved this lift to another rep range: work out the weight that fits it from what was lifted last time.
  if (was && (was.lo !== lo || was.hi !== hi) && (top.every(s => s.reps > hi) || top.every(s => s.reps < lo))) {
    const best = Math.max(...top.map(s => loadOf(kg, { bw, assist }) * (1 + (s.reps + (s.rir ?? was.rir ?? rir)) / 30))), load = best / (1 + (lo + rir) / 30), raw = assist ? bw - load : load - bw;
    if (load > 0) return { why: 'range', text: `New rep range. This weight should fit ${lo === hi ? lo : `${lo} to ${hi}`} reps`, sets: fill(Math.max(0, round((assist ? Math.ceil : Math.floor)(raw / step + (assist ? -1e-6 : 1e-6)) * step, 3)), () => lo) };
  }
  if (top.length >= want && top.every(s => s.reps >= hi)) {
    // Would the next weight still land in the rep range? If the jump is too big, earn more reps first.
    const weak = top.reduce((a, b) => b.reps + (b.rir ?? rir) < a.reps + (a.rir ?? rir) ? b : a), now = loadOf(kg, { bw, assist }), then = loadOf(next, { bw, assist });
    const guess = now > 0 && then > 0 ? 30 * (now * (1 + (weak.reps + (weak.rir ?? rir)) / 30) / then - 1) - rir : lo;
    if (guess >= lo - 1 || top.every(s => s.reps >= hi + 3)) return { why: 'up', text: `${want} × ${hi} done last time, so ${assist ? 'take off' : 'add'} ${round(step, 2)} ${unit}`, sets: fill(next, () => lo) };
    return { why: 'more', text: `The next weight is a big jump, so build to ${hi + 3} reps first`, sets: fill(kg, i => Math.min(hi + 3, at(i) + 1)) };
  }
  const missed = l => { const w = (l || []).filter(isWork).filter(s => (s.kg || 0) === kg); return w.length > 0 && w.some(s => s.reps < lo); };
  if (missed(last) && missed(prev) && kg > 0) {
    const lighter = Math.max(0, round(kg - dir * Math.max(step, Math.round(kg * 0.05 / step) * step), 3));
    return { why: 'down', text: `Under ${lo} reps twice in a row, so go a little lighter and build back`, sets: fill(lighter, () => lo) };
  }
  if (missed(last)) return { why: 'hold', text: `Same weight. Get every set to ${lo}`, sets: fill(kg, i => Math.max(lo, at(i))) };
  const grow = Array.from({ length: want }, (_, i) => at(i)).findIndex(r => r < hi);
  return { why: 'reps', text: 'Same weight, one more rep', sets: fill(kg, i => Math.min(hi, at(i)) + (i === grow ? 1 : 0)) };
}

// Best numbers so far for one lift, and which of them a new set beats.
export function records(sets, opt = {}) {
  const r = { kg: 0, e1: 0, reps: {} };
  for (const s of sets.filter(isWork)) {
    const load = loadOf(s.kg, opt);
    r.kg = Math.max(r.kg, load); r.e1 = Math.max(r.e1, e1rm(load, s.reps) || 0); r.reps[load] = Math.max(r.reps[load] || 0, s.reps);
  }
  return r;
}
export function beats(set, sets, opt = {}) {
  if (!sets.some(isWork) || !isWork(set)) return [];
  const old = records(sets, opt), load = loadOf(set.kg, opt), out = [];
  if (load > old.kg) out.push('Heaviest');
  if ((e1rm(load, set.reps) || 0) > old.e1 + 0.01) out.push('Best estimated max');
  const same = Math.max(0, ...Object.entries(old.reps).filter(([k]) => +k >= load - 0.01).map(([, v]) => v));
  if (load <= old.kg && set.reps > same) out.push('Most reps at this weight');
  return out;
}

// Warm-up ramp for a first heavy lift: 40, 60 and 80% of the working weight, never below the bar.
export function warmups(kg, step, floor = 0) {
  const seen = new Set();
  return [[0.4, 5], [0.6, 5], [0.8, 3]].map(([f, reps]) => ({ kg: Math.max(floor, Math.round(kg * f / step) * step), reps }))
    .filter(s => s.kg > 0 && s.kg < kg && !seen.has(s.kg) && seen.add(s.kg));
}

// US Navy tape estimate for men, in cm. Good for direction, not for the exact number (about ±3 to 4 points).
export const navy = ({ waist, neck, cm }) => waist > neck && cm > 0 ? 495 / (1.0324 - 0.19077 * Math.log10(waist - neck) + 0.15456 * Math.log10(cm)) - 450 : null;

// Monday of the week a day falls in.
export const weekOf = k => addDays(k, -((fromKey(k).getDay() + 6) % 7));
export const mean = a => a.length ? a.reduce((s, n) => s + n, 0) / a.length : null;
