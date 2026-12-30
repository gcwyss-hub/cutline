import { S, setCfg, saveActive, saveWorkout, dropWorkout, uid, unit, toUnit, toKg, exercise, library, stepOf, liftOpt, sessions, inUnit, nextDay, doneThisWeek, weeklySets, refresh, planOf, planNow, weekly, setsOf } from './state.js';
import { dayKey, setTargets, isWork, beats, records, e1rm, loadOf, plates, warmups, round, weekOf, clamp } from './calc.js';
import { html, icon, on, sheet, menu, ask, askNumber, askText, toast, $, $$, paint, n, nice, mmss, press, padValue, keys, closeAll } from './ui.js';
import { MUSCLES, EQUIPMENT } from './program.js';
import { programCard } from './plans.js';
import { startRest, stopRest, wakeAudio, keepAwake, letSleep, restBar } from './timer.js';
import { timeChart } from './chart.js';

export const L = { open: false, pad: null };                                    // the live screen: is it showing, and which cell is being typed in
const range = e => e.lo === e.hi ? e.lo : `${e.lo}–${e.hi}`;
const cap = s => s[0].toUpperCase() + s.slice(1);
const easy = () => (S.cfg.deload && dayKey() <= S.cfg.deload) || !!planNow()?.easy;
const noLoad = e => e.eq === 'bodyweight';
const showKg = (s, e) => s.kg == null ? (noLoad(e) ? 'BW' : '–') : s.kg === 0 && noLoad(e) ? 'BW' : n(toUnit(s.kg), 2);
export const setText = (s, e) => `${showKg(s, e)} × ${s.reps}${e.sec ? 's' : ''}`;

/* ---------- building a session ---------- */
// Weights logged in the other unit become the nearest one this gym has: 60 kg turns into 135 lb, not 132.3.
const tidy = (sets, step) => inUnit(sets).map((s, i) => { const kg = sets[i].kg, metric = Math.abs(kg * 100 - Math.round(kg * 100)) < 1e-6; return kg && metric === (unit() === 'lb') ? { ...s, kg: Math.round(s.kg / step) * step } : s; });
// `own` is what the plan says. The program's week adds to it, and swapping must not add twice.
export function makeEx(p) {
  const all = sessions(p.id), hard = all.filter(s => !s.w.easy), past = (hard.length ? hard : all).slice(0, 2), o = liftOpt(p.id), step = stepOf(p.id), light = easy(), own = p.own ?? p.rir, body = { bw: toUnit(o.bw) ?? 0, assist: o.assist };
  const week = p.own == null ? weekly(p) : { ...p, rir: weekly({ ...p, rir: own }).rir }, plan = { ...week, sets: light && p.own == null ? Math.min(week.sets, Math.ceil(p.sets / 2)) : week.sets, rir: light ? 4 : week.rir };
  const t = setTargets(past[0] && tidy(past[0].sets, step), past[1] && tidy(past[1].sets, step), plan, step, { ...body, unit: unit(), was: past[0] });
  if (light && t.why !== 'new') { t.text = 'Easy week: half the sets, lighter, nowhere near failure'; t.sets = t.sets.map(s => ({ kg: s.kg == null ? null : Math.max(0, Math.round((s.kg + (o.assist ? 0.1 : -0.1) * loadOf(s.kg, body)) / step) * step), reps: plan.lo })); }
  return { id: p.id, lo: plan.lo, hi: plan.hi, rir: plan.rir, own, rest: S.cfg.rests[p.id] ?? p.rest, text: t.text, sets: t.sets.map(s => ({ t: 'n', kg: toKg(s.kg), reps: s.reps, rir: null, done: false, pre: true })) };
}
const loose = id => { const e = exercise(id); return e.sec ? { id, sets: 3, lo: 30, hi: 45, rir: 1, rest: 75 } : e.comp ? { id, sets: 3, lo: 8, hi: 10, rir: 2, rest: 120 } : { id, sets: 3, lo: 10, hi: 15, rir: 1, rest: 90 }; };
export async function start(idx) {
  const d = idx == null ? { name: 'Workout', ex: [] } : S.cfg.program[idx];
  S.active = { id: uid(), day: dayKey(), planIdx: idx ?? null, plan: planOf().id, name: d.name, start: Date.now(), ex: d.ex.map(e => makeEx(e)), rest: null, easy: !!easy() || undefined };
  L.open = true; L.pad = null; wakeAudio(); keepAwake(); await saveActive(); closeAll(); refresh(); $('#view').scrollTop = 0;
}

/* ---------- live screen ---------- */
const current = a => { let last = -1; a.ex.forEach((e, i) => { for (const s of e.sets) if (s.done && (last < 0 || s.at > last.at)) last = { i, at: s.at }; }); const open = i => a.ex[i]?.sets.findIndex(s => !s.done) ?? -1; if (last !== -1 && open(last.i) >= 0) return [last.i, open(last.i)]; const i = a.ex.findIndex((e, j) => open(j) >= 0); return i < 0 ? [-1, -1] : [i, open(i)]; };
const MARK = { w: 'W', d: 'D', f: 'F' };
const lastSets = id => { const all = sessions(id, S.active.id); return ((all.find(s => !s.w.easy) ?? all[0])?.sets ?? []).filter(isWork); };
function exCard(x, i, cur) {
  const e = exercise(x.id), prev = lastSets(x.id), note = S.cfg.notes[x.id]; let no = 0;
  return html`<section class="card ex" id="ex${i}"><header><div><h2>${x.id}</h2><small>${x.sets.filter(s => s.t !== 'w').length} × ${range(x)}${e.sec ? ' sec' : ''}${e.side ? ' each side' : ''}, stop with ${x.rir} left</small></div><button class="round" data-do="exmenu" data-e="${i}" aria-label="Options for ${x.id}">${icon('dots')}</button></header>
    <p class="why">${x.text}</p>${note ? html`<button class="pin" data-do="exnote" data-e="${i}">${icon('note')}<span>${note}</span></button>` : ''}
    <div class="sets"><div class="srow cap"><span>Set</span><span>Last time</span><span>${e.assist ? 'Help' : ''} ${unit()}</span><span>${e.sec ? 'Sec' : 'Reps'}</span><span>Left</span><span></span></div>
    ${x.sets.map((s, j) => { const p = s.t === 'w' ? null : prev[no]; if (s.t !== 'w') no++; const on = f => L.pad && L.pad.e === i && L.pad.s === j && L.pad.f === f ? 'on' : '', label = MARK[s.t] ?? no;
      return html`<div class="srow ${s.done ? 'ok' : ''} ${cur[0] === i && cur[1] === j ? 'now' : ''}" id="r${i}-${j}"><button class="no" data-do="setmenu" data-e="${i}" data-s="${j}" aria-label="Set ${label} options">${label}</button><button class="prev" data-do="copyprev" data-e="${i}" data-s="${j}" ${p ? '' : 'disabled'}>${p ? setText(p, e) : '–'}</button>
        <button class="val ${s.pre && !s.done ? 'pre' : ''} ${on('kg')}" data-do="cell" data-e="${i}" data-s="${j}" data-f="kg" aria-label="Weight, set ${label}">${showKg(s, e)}</button><button class="val ${s.pre && !s.done ? 'pre' : ''} ${on('reps')}" data-do="cell" data-e="${i}" data-s="${j}" data-f="reps" aria-label="Reps, set ${label}">${s.reps ?? '–'}</button><button class="rir ${on('rir')}" data-do="cell" data-e="${i}" data-s="${j}" data-f="rir" aria-label="Reps left, set ${label}">${s.rir == null ? '·' : s.rir === 4 ? '4+' : s.rir}</button>
        <span class="tick">${icon('check')}<input type="checkbox" switch data-change="tick" data-e="${i}" data-s="${j}" aria-label="Set ${label} done" ${s.done ? html`checked` : ''}></span></div>${s.pr?.length && s.done ? html`<p class="pr">${icon('trophy')}${s.pr[0]}</p>` : ''}`; })}</div>
    <button class="btn quiet slim" data-do="addset" data-e="${i}">${icon('plus')}Add set</button></section>`;
}
export function liveView() {
  const a = S.active, cur = current(a), all = a.ex.flatMap(e => e.sets), done = all.filter(s => s.done).length;
  return html`<div class="page live"><div class="head"><button class="round" data-do="minimise" aria-label="Back to the app, workout keeps running">${icon('down')}</button><h1>${a.name}<br><span class="sub">${a.editing ? 'Editing a past workout' : html`<span id="clock"></span>, ${done} of ${all.length} sets`}</span></h1><button class="btn main slim c-train" data-do="finish">${a.editing ? 'Save' : 'Finish'}</button></div>
    ${a.ex.map((x, i) => exCard(x, i, cur))}
    ${a.ex.length ? '' : html`<p class="empty">Nothing here yet. Add your first exercise.</p>`}
    <button class="btn" data-do="addex">${icon('plus')}Add exercise</button><button class="btn quiet" data-do="discard">${a.editing ? 'Cancel editing' : 'Discard workout'}</button></div>`;
}
export function liveDock() {
  const p = L.pad, bar = restBar(); if (!p) return html`<div class="live-dock">${bar}</div>`;
  const x = S.active.ex[p.e], s = x.sets[p.s], e = exercise(x.id);
  const rirs = html`<div class="chips">${p.f !== 'rir' && e.eq === 'barbell' && s.kg ? html`<button class="chip" data-do="platecalc">Plates</button>` : ''}${[0, 1, 2, 3, 4].map(r => html`<button class="chip" data-do="rir" data-r="${r}" aria-pressed="${s.rir === r}">${r === 4 ? '4+' : r}${r === 0 ? ' left' : ''}</button>`)}<button class="chip" data-do="padclose">Close</button></div>`;
  return html`${bar}<div class="dockpad">${rirs}${p.f === 'rir' ? html`<p class="padhint">How many more clean reps could you have done?</p>` : keys('padnext', p.f === 'kg' ? 'Next: reps' : 'Log set', p.f === 'kg', 'livekey')}</div>`;
}
export const resumeBar = () => S.active ? html`${restBar()}<button class="resume" data-do="resume">${icon('bar')}<span class="grow">${S.active.name} is still open</span>${icon('up')}</button>` : '';

const at = el => ({ x: S.active.ex[+el.dataset.e], s: S.active.ex[+el.dataset.e]?.sets[+el.dataset.s], e: +el.dataset.e, i: +el.dataset.s });
const redraw = () => { saveActive(); refresh(); };
function openPad(e, s, f) {
  const set = S.active.ex[e].sets[s], id = S.active.ex[e].id, v = f === 'kg' ? toUnit(set.kg) : set[f];
  L.pad = { e, s, f, str: v == null ? '' : String(v), fresh: true, dec: f === 'kg' ? 2 : 0, step: f === 'kg' ? stepOf(id) : 1, min: 0 };
  refresh(); $(`#r${e}-${s}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
}
function complete(e, i, done) {
  const x = S.active.ex[e], s = x.sets[i], lib = exercise(x.id), was = s.done;
  if (!done) { s.done = false; s.pr = null; if (S.active.rest?.set === `${e}-${i}`) stopRest(); return redraw(); }
  if (s.kg == null && !noLoad(lib)) { toast('Put in the weight first'); return openPad(e, i, 'kg'); }
  if (!(s.reps > 0)) return openPad(e, i, 'reps');
  s.kg ??= 0; s.done = true; s.pre = false; if (!was) s.at = Date.now();
  if (s.t !== 'w' && !S.active.editing) { const old = sessions(x.id, S.active.id); s.pr = old.length ? beats(s, [...old.flatMap(o => o.sets), ...x.sets.filter(o => o !== s)], liftOpt(x.id)) : []; }
  // Carry a changed weight down to the sets still to come.
  if (s.t !== 'w') for (const o of x.sets.slice(i + 1)) if (!o.done && o.pre && o.t !== 'w') o.kg = s.kg;
  L.pad = null;
  if (!was && !S.active.editing) { startRest(s.t === 'w' ? Math.min(60, x.rest) : x.rest); if (S.active.rest) S.active.rest.set = `${e}-${i}`; }
  redraw();
}
on({
  minimise: () => { L.open = false; L.pad = null; refresh(); $('#view').scrollTop = 0; },
  resume: () => { L.open = true; wakeAudio(); keepAwake(); refresh(); },
  cell: el => { const { e, i } = at(el); L.pad && L.pad.e === e && L.pad.s === i && L.pad.f === el.dataset.f ? (L.pad = null, refresh()) : openPad(e, i, el.dataset.f); },
  padclose: () => { L.pad = null; refresh(); },
  livekey: el => typeLive(el.dataset.k),
  padnext: () => { const p = L.pad; if (p.f === 'kg') openPad(p.e, p.s, 'reps'); else complete(p.e, p.s, true); },
  rir: el => { const p = L.pad, s = S.active.ex[p.e].sets[p.s], r = +el.dataset.r; s.rir = s.rir === r ? null : r; if (p.f === 'rir') L.pad = null; redraw(); },
  tick: el => { const { e, i } = at(el); complete(e, i, el.checked); },
  copyprev: el => { const { x, s, i } = at(el), p = lastSets(x.id)[x.sets.slice(0, i).filter(o => o.t !== 'w').length]; if (p) { s.kg = p.kg; s.reps = p.reps; s.pre = false; redraw(); } },
  addset: el => { const x = S.active.ex[+el.dataset.e], l = x.sets.at(-1); x.sets.push({ t: 'n', kg: l?.kg ?? null, reps: l?.reps ?? x.lo, rir: null, done: false, pre: true }); redraw(); },
  setmenu: el => { const { x, s, i } = at(el), t = v => () => { s.t = v; s.pr = null; redraw(); }; menu(`Set ${i + 1}`, [{ icon: 'bar', text: 'Working set', go: t('n') }, { icon: 'up', text: 'Warm-up', sub: 'Does not count towards totals or records', go: t('w') }, { icon: 'down', text: 'Drop set', go: t('d') }, { icon: 'flag', text: 'To failure', go: t('f') }, { icon: 'trash', text: 'Delete set', danger: true, go: () => { x.sets.splice(i, 1); L.pad = null; redraw(); toast('Set deleted', () => { x.sets.splice(i, 0, s); redraw(); }); } }]); },
  addex: () => pickExercise({ title: 'Add exercise', go: id => { S.active.ex.push(makeEx(loose(id))); redraw(); setTimeout(() => $(`#ex${S.active.ex.length - 1}`)?.scrollIntoView({ behavior: 'smooth' }), 60); } }),
  exnote: el => noteFor(S.active.ex[+el.dataset.e].id),
  exmenu: el => {
    const i = +el.dataset.e, x = S.active.ex[i], id = x.id, move = d => () => { const [m] = S.active.ex.splice(i, 1); S.active.ex.splice(i + d, 0, m); L.pad = null; redraw(); }, first = x.sets.find(s => s.t !== 'w' && s.kg);
    menu(id, [
      { icon: 'info', text: 'History and how to', go: () => exerciseSheet(id) },
      { icon: 'swap', text: 'Swap exercise', sub: 'Machine taken, or something hurts', go: () => pickExercise({ title: 'Swap for', like: id, go: to => { const kept = x.sets.filter(s => s.done); if (kept.length) S.active.ex.splice(i + 1, 0, makeEx({ ...x, id: to, sets: Math.max(1, x.sets.length - kept.length) })), x.sets = kept; else S.active.ex[i] = makeEx({ ...x, id: to, sets: x.sets.filter(s => s.t !== 'w').length }); redraw(); } }) },
      first && exercise(id).eq !== 'bodyweight' && !exercise(id).assist && !x.sets.some(s => s.t === 'w') && { icon: 'up', text: 'Add warm-up sets', sub: '40, 60 and 80% of your first set', go: () => { const w = warmups(toUnit(first.kg), stepOf(id), ['barbell', 'smith'].includes(exercise(id).eq) ? toUnit(S.cfg.bar) : 0); x.sets.unshift(...w.map(s => ({ t: 'w', kg: toKg(s.kg), reps: s.reps, rir: null, done: false, pre: true }))); redraw(); } },
      { icon: 'clock', text: 'Rest time', sub: mmss(x.rest), go: () => askNumber({ title: 'Rest between sets', value: x.rest, unit: 'seconds', step: 15, dec: 0, max: 900, hint: '0 turns the timer off', onsave: v => { x.rest = v; setCfg({ rests: { ...S.cfg.rests, [id]: v } }); redraw(); } }) },
      { icon: 'note', text: 'Pinned note', sub: 'Seat height, grip, anything you forget', go: () => noteFor(id) },
      { icon: 'plus', text: 'Smallest weight jump', sub: `${stepOf(id)} ${unit()}`, go: () => askNumber({ title: 'Smallest weight jump', value: stepOf(id), unit: unit(), step: 0.5, dec: 2, min: 0.25, max: 50, hint: 'Used when it is time to add weight', onsave: v => { setCfg({ steps_: { ...S.cfg.steps_, [id]: v } }); refresh(); } }) },
      i > 0 && { icon: 'up', text: 'Move up', go: move(-1) }, i < S.active.ex.length - 1 && { icon: 'down', text: 'Move down', go: move(1) },
      { icon: 'trash', text: 'Remove exercise', danger: true, go: () => { S.active.ex.splice(i, 1); L.pad = null; redraw(); toast(`${id} removed`, () => { S.active.ex.splice(i, 0, x); redraw(); }); } },
    ]);
  },
  platecalc: () => { const p = L.pad, kg = toUnit(S.active.ex[p.e].sets[p.s].kg); plateSheet(kg); },
  discard: async () => { const a = S.active; if (a.editing || !a.ex.some(e => e.sets.some(s => s.done)) || await ask('Discard this workout?', 'Every set you logged in it will be gone. This cannot be undone.', 'Discard workout', { danger: true, no: 'Keep it' })) { S.active = null; L.open = false; L.pad = null; letSleep(); saveActive(); refresh(); } },
  finish,
});
function typeLive(k) { const p = L.pad; if (!p || p.f === 'rir') return; press(p, k); const s = S.active.ex[p.e].sets[p.s], v = padValue(p); s[p.f] = p.f === 'kg' ? toKg(v) : v; s.pre = false; redraw(); }
document.addEventListener('keydown', ev => { if (!L.pad || L.pad.f === 'rir' || $('dialog[open]')) return; if (/^[0-9.]$/.test(ev.key)) typeLive(ev.key); else if (ev.key === 'Backspace') typeLive('del'); else if (ev.key === 'Enter' && ev.target.tagName !== 'BUTTON') $('[data-do=padnext]')?.click(); });
const noteFor = id => askText({ title: id, label: 'Shows every time you do this exercise', value: S.cfg.notes[id] ?? '', area: true, onsave: v => { const notes = { ...S.cfg.notes }; if (v) notes[id] = v; else delete notes[id]; setCfg({ notes }); refresh(); } });
function plateSheet(total) {
  const lb = unit() === 'lb', bar = toUnit(S.cfg.bar), p = plates(total, bar, lb ? [45, 35, 25, 10, 5, 2.5] : undefined);
  const look = lb ? { 45: ['--weigh', 88], 35: ['--food', 78], 25: ['--steps', 68], 10: ['--edge', 50], 5: ['--edge', 40], 2.5: ['--edge', 32] } : { 25: ['--train', 88], 20: ['--weigh', 88], 15: ['--food', 78], 10: ['--steps', 66], 5: ['--edge', 52], 2.5: ['--edge', 40], 1.25: ['--edge', 32] };
  sheet(`${n(total, 2)} ${unit()}`, html`<div class="platesline" aria-hidden="true">${p.plates.map(k => html`<span style="--c:var(${look[k][0]});height:${look[k][1]}px">${k}</span>`)}</div><p class="center"><b>${p.plates.length ? `Each side: ${p.plates.join(' + ')}` : 'Just the bar'}</b></p><p class="say center">${total < bar ? `The bar alone is ${n(bar, 1)} ${unit()}.` : p.left ? `${n(p.left, 2)} ${unit()} short with these plates.` : `With a ${n(bar, 1)} ${unit()} bar. Change the bar in settings.`}</p>`);
}

/* ---------- finishing ---------- */
// Help from the pull-up machine is weight taken off, so it is not counted as weight lifted.
export const volume = w => w.ex.filter(e => !exercise(e.id).assist).reduce((s, e) => s + e.sets.filter(isWork).reduce((t, x) => t + (x.kg || 0) * x.reps, 0), 0);
export const setCount = w => w.ex.reduce((s, e) => s + e.sets.filter(isWork).length, 0);
export const prs = w => w.ex.flatMap(e => e.sets.filter(s => s.pr?.length).map(s => ({ id: e.id, s, pr: s.pr })));
// An edit can make or break a record, so they are worked out again against what came before that workout.
const rescore = w => { for (const e of w.ex) { const old = sessions(e.id, w.id).filter(o => o.w.start < w.start).flatMap(o => o.sets); e.sets.forEach((s, i) => { s.pr = s.t === 'w' || !old.length ? [] : beats(s, [...old, ...e.sets.slice(0, i)], liftOpt(e.id, w.day)); }); } };
const rescoreAfter = async (from, skip) => { for (const o of S.workouts.filter(x => x.start > from && x.id !== skip)) { const c = structuredClone(o); rescore(c); if (JSON.stringify(c.ex) !== JSON.stringify(o.ex)) await saveWorkout(c); } };
function finish() {
  const a = S.active, ex = a.ex.map(e => ({ ...e, sets: e.sets.filter(s => s.done) })).filter(e => e.sets.length);
  if (!ex.length) return run0();
  const last = Math.max(...ex.flatMap(e => e.sets.map(s => s.at || a.start))), stale = !a.editing && Date.now() - last > 4 * 36e5;
  const w = { id: a.id, day: a.day, planIdx: a.planIdx, plan: a.plan, name: a.name, start: a.start, end: a.editing ? a.end : stale ? last : Date.now(), note: a.note ?? '', easy: a.easy, inOrder: a.editing ? a.inOrder : a.planIdx != null && a.planIdx === S.cfg.nextIdx % S.cfg.program.length, ex: ex.map(({ id, lo, hi, rir, own, rest, sets }) => ({ id, lo, hi, rir, own, rest, sets: sets.map(({ pre, ...s }) => s) })) };
  if (a.editing) rescore(w);
  const plan = a.planIdx == null ? null : S.cfg.program[a.planIdx], sig = l => l.map(e => `${e.id}:${e.n}`).join(), now = w.ex.map(e => ({ id: e.id, n: e.sets.filter(s => s.t !== 'w').length }));
  const changed = !a.editing && !a.easy && !easy() && (planNow()?.sets ?? 1) === 1 && plan && plan.name === a.name && sig(plan.ex.map(e => ({ id: e.id, n: e.sets }))) !== sig(now), left = a.ex.reduce((s, e) => s + e.sets.filter(x => !x.done && x.t !== 'w').length, 0), best = prs(w);
  sheet(a.editing ? 'Save changes' : 'Finish workout', html`<div class="fourths"><div><b>${Math.max(1, Math.round((w.end - w.start) / 6e4))}</b><small>minutes</small></div><div><b>${setCount(w)}</b><small>sets</small></div><div><b>${n(toUnit(volume(w)))}</b><small>${unit()} lifted</small></div><div><b>${best.length}</b><small>records</small></div></div>
    ${best.length ? html`<div class="list">${best.slice(0, 4).map(b => html`<div class="row">${icon('trophy')}<span class="grow">${b.id}<small>${b.pr[0]}</small></span><b>${setText(b.s, exercise(b.id))}</b></div>`)}</div>` : ''}
    ${left ? html`<p class="say">${left} unfinished ${left === 1 ? 'set' : 'sets'} will be left out.</p>` : ''}
    <label class="field"><span>Day</span><input type="date" id="wday" value="${w.day}" max="${dayKey()}"></label><label class="field"><span>Note for next time (optional)</span><textarea id="wnote" rows="2" maxlength="400">${w.note}</textarea></label>
    ${changed ? html`<label class="switch"><span class="grow">Use today's exercises and sets for ${plan.name} from now on</span><input type="checkbox" switch id="wplan"></label>` : ''}
    <button class="btn main c-train" data-do="savew">${a.editing ? 'Save changes' : 'Save workout'}</button>`);
  on({ savew: async () => {
    const d = $('#wday').value || w.day; if (d !== w.day) { const from = new Date(w.start), to = new Date(`${d}T00:00`); to.setHours(from.getHours(), from.getMinutes()); w.end = to.getTime() + (w.end - w.start); w.start = to.getTime(); w.day = d; if (a.editing) rescore(w); }
    w.note = $('#wnote').value.trim();
    if (!await saveWorkout(w)) return;                                          // keep the live workout if it could not be stored
    // A corrected weight can make or break records set after it.
    if (a.editing) await rescoreAfter(Math.min(a.start, w.start), w.id);
    const cfg = {};
    if (!a.editing && w.inOrder) cfg.nextIdx = (a.planIdx + 1) % S.cfg.program.length;           // a day done out of order leaves the skipped one waiting
    if ($('#wplan')?.checked) cfg.program = S.cfg.program.map((p, i) => i !== a.planIdx ? p : { ...p, ex: w.ex.map(e => ({ id: e.id, sets: Math.max(1, e.sets.filter(s => s.t !== 'w').length), lo: p.ex.find(q => q.id === e.id)?.lo ?? e.lo, hi: p.ex.find(q => q.id === e.id)?.hi ?? e.hi, rir: p.ex.find(q => q.id === e.id)?.rir ?? e.own ?? e.rir, rest: e.rest })) });
    if (Object.keys(cfg).length) await setCfg(cfg);
    S.active = null; L.open = false; L.pad = null; letSleep(); await saveActive(); closeAll(); refresh(); $('#view').scrollTop = 0; toast(a.editing ? 'Changes saved' : 'Workout saved');
  } });
}
async function run0() { if (await ask('No sets logged yet', 'Tick at least one set to save this workout.', 'Discard workout', { danger: true, no: 'Keep going' })) { S.active = null; L.open = false; L.pad = null; letSleep(); saveActive(); refresh(); } }

/* ---------- train tab ---------- */
const planText = d => d.ex.map(e => e.id).join(', ');
export function workoutRow(w) { return html`<button class="row" data-do="openw" data-id="${w.id}"><span class="grow"><b>${w.name}</b><small>${nice(w.day)}, ${setCount(w)} sets, ${Math.max(1, Math.round((w.end - w.start) / 6e4))} min${prs(w).length ? `, ${prs(w).length} record${prs(w).length > 1 ? 's' : ''}` : ''}</small></span>${icon('right')}</button>`; }
export function trainView() {
  const d = nextDay(), i = S.cfg.nextIdx % S.cfg.program.length, past = [...S.workouts].reverse(), wk = doneThisWeek();
  return html`<div class="page"><div class="head"><h1>Train</h1><button class="link" data-do="editplan">${icon('edit')}Edit plan</button></div>
    ${programCard()}
    ${d ? html`<section class="card"><header><div><small>${easy() ? 'Next up, easy week' : 'Next up'}</small><h2>${d.name}</h2></div><small>${wk} of ${S.cfg.perWeek} this week</small></header>
      <div class="list">${d.ex.map(weekly).map(e => html`<button class="row" data-do="exinfo" data-id="${e.id}"><span class="grow">${e.id}</span><span class="num">${e.sets} × ${range(e)}</span></button>`)}</div>
      ${S.active ? '' : html`<button class="btn main c-train" data-do="start" data-i="${i}">Start ${d.name}</button>`}</section>` : ''}
    ${S.active ? '' : html`<div class="section"><h2>Do another one</h2></div><div class="card list">${S.cfg.program.map((p, j) => j === i ? '' : html`<button class="row" data-do="start" data-i="${j}"><span class="grow"><b>${p.name}</b><small>${planText(p)}</small></span>${icon('right')}</button>`)}<button class="row" data-do="start" data-i=""><span class="grow"><b>Empty workout</b><small>Add exercises as you go</small></span>${icon('right')}</button></div>`}
    <div class="section"><h2>History</h2><button class="link" data-do="exlib">All exercises</button></div>
    ${past.length ? html`<div class="card list">${past.slice(0, L.more ? 500 : 8).map(workoutRow)}${past.length > 8 && !L.more ? html`<button class="btn quiet" data-do="morew">Show all ${past.length}</button>` : ''}</div>` : html`<p class="card empty">Your workouts will show up here. The first one sets the numbers to beat.</p>`}</div>`;
}
on({
  start: el => { if (S.active) return toast('Finish the open workout first'); start(el.dataset.i === '' || el.dataset.i == null ? null : +el.dataset.i); },
  morew: () => { L.more = true; refresh(); },
  exinfo: el => exerciseSheet(el.dataset.id), exlib: () => pickExercise({ title: 'All exercises', go: exerciseSheet, stay: true }),
  openw: el => {
    const w = S.workouts.find(x => x.id === el.dataset.id); if (!w) return;
    const s = sheet(w.name, html`<p class="say">${nice(w.day)}, ${Math.max(1, Math.round((w.end - w.start) / 6e4))} minutes, ${n(toUnit(volume(w)))} ${unit()} lifted</p>${w.note ? html`<p class="say">${w.note}</p>` : ''}
      ${w.ex.map(e => { const lib = exercise(e.id); return html`<div><h3>${e.id}</h3><p class="say">${e.sets.map(x => `${x.t === 'w' ? 'warm-up ' : ''}${setText(x, lib)}${x.rir != null ? ` (${x.rir} left)` : ''}`).join(', ')}</p></div>`; })}
      <div class="pair"><button class="btn" data-do="editw">Edit</button><button class="btn" data-do="againw">Do it again</button></div><button class="btn quiet bad" data-do="delw">Delete workout</button>`);
    on({
      editw: () => { if (S.active) return toast('Finish the open workout first'); S.active = { ...structuredClone(w), editing: true, rest: null, ex: structuredClone(w.ex).map(e => ({ ...e, text: 'Tap any number to change it' })) }; L.open = true; saveActive(); closeAll(); refresh(); $('#view').scrollTop = 0; },
      againw: () => { if (S.active) return toast('Finish the open workout first'); S.active = { id: uid(), day: dayKey(), planIdx: null, name: w.name, start: Date.now(), rest: null, easy: !!easy() || undefined, ex: w.ex.map(e => makeEx({ ...loose(e.id), sets: Math.max(1, e.sets.filter(isWork).length), lo: e.lo ?? 8, hi: e.hi ?? 12, rir: e.own ?? S.cfg.program.flatMap(d => d.ex).find(q => q.id === e.id)?.rir ?? e.rir ?? 1, rest: e.rest ?? 90, ...(w.easy && easy() ? { own: e.own } : {}) })) }; L.open = true; wakeAudio(); keepAwake(); saveActive(); closeAll(); refresh(); $('#view').scrollTop = 0; },
      delw: () => { const was = S.cfg.nextIdx, len = S.cfg.program.length; s.close(); dropWorkout(w.id); rescoreAfter(w.start).then(refresh); if (w.inOrder && (w.plan ?? 'cut') === planOf().id && w.planIdx < len && was % len === (w.planIdx + 1) % len && !S.workouts.some(x => x.inOrder && x.start > w.start)) setCfg({ nextIdx: w.planIdx }); refresh(); toast('Workout deleted', () => { saveWorkout(w); rescoreAfter(w.start, w.id).then(refresh); setCfg({ nextIdx: was }); refresh(); }); },
    });
  },
});

/* ---------- exercises ---------- */
export function pickExercise({ title, like, go, stay }) {
  const src = like && exercise(like), used = id => S.workouts.reduce((c, w) => c + w.ex.some(e => e.id === id), 0); let q = '', m = src ? src.m : '';
  const listing = () => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean), rank = e => (src?.swaps?.includes(e.id) ? 1e4 - src.swaps.indexOf(e.id) : 0) + (src && e.comp === src.comp ? 100 : 0) + used(e.id);
    const hit = library().filter(e => e.id !== like && (!m || e.m === m || q) && words.every(w => `${e.id} ${MUSCLES[e.m] ?? ''} ${EQUIPMENT[e.eq] ?? ''}`.toLowerCase().includes(w))).sort((a, b) => rank(b) - rank(a) || a.id.localeCompare(b.id));
    return html`${hit.map(e => html`<button class="row" data-do="pick" data-id="${e.id}"><span class="grow"><b>${e.id}</b><small>${MUSCLES[e.m] ?? 'Other'}, ${(EQUIPMENT[e.eq] ?? '').toLowerCase()}${src?.swaps?.includes(e.id) ? ', best match' : ''}</small></span>${stay ? icon('right') : icon('plus')}</button>`)}<button class="row" data-do="newex">${icon('plus')}<span class="grow">Make your own${q ? `: ${cap(q)}` : ' exercise'}</span></button>`;
  };
  const s = sheet(title, html`<div class="search">${icon('search')}<input type="search" placeholder="Search exercises" aria-label="Search exercises" data-input="exq" autocomplete="off" enterkeyhint="search"></div><div class="chips" id="exm"></div><div class="list" id="exl"></div>`, { cls: 'full' });
  const draw = () => { paint($('#exm', s.el), html`${[['', 'All'], ...Object.entries(MUSCLES)].map(([k, v]) => html`<button class="chip" data-do="exm" data-m="${k}" aria-pressed="${m === k}">${v}</button>`)}`); paint($('#exl', s.el), listing()); };
  draw(); $('#exm [aria-pressed=true]', s.el)?.scrollIntoView({ inline: 'center', block: 'nearest' });
  on({ exq: el => { q = el.value.trim(); paint($('#exl', s.el), listing()); }, exm: el => { m = el.dataset.m; const x = $('#exm', s.el).scrollLeft; draw(); $('#exm', s.el).scrollLeft = x; }, pick: el => { if (!stay) s.close(); go(el.dataset.id); },
    newex: () => customExercise(q, id => { if (!stay) s.close(); else draw(); go(id); }) });
}
function customExercise(name, go) {
  const s = sheet('New exercise', html`<label class="field"><span>Name</span><input id="nx" value="${name ? cap(name) : ''}" maxlength="60" autocomplete="off"></label><label class="field"><span>Main muscle</span><select id="nm">${Object.entries(MUSCLES).map(([k, v]) => html`<option value="${k}">${v}</option>`)}</select></label><label class="field"><span>Equipment</span><select id="nq">${Object.entries(EQUIPMENT).map(([k, v]) => html`<option value="${k}">${v}</option>`)}</select></label><label class="switch"><span class="grow">Works more than one joint (press, row, squat)</span><input type="checkbox" switch id="nc"></label><button class="btn main" data-do="savenx">Save exercise</button>`, { cls: 'top' });
  on({ savenx: () => { const id = $('#nx', s.el).value.trim(); if (!id) return toast('Give it a name'); if (library().some(e => e.id.toLowerCase() === id.toLowerCase())) return toast('That one already exists'); setCfg({ custom: [...S.cfg.custom, { id, m: $('#nm', s.el).value, m2: [], eq: $('#nq', s.el).value, comp: $('#nc', s.el).checked, mine: true }] }); s.close(); go(id); } });
}
export function exerciseSheet(id) {
  const e = exercise(id), past = sessions(id), o = liftOpt(id), sets = past.flatMap(p => p.sets), r = past.map(p => records(p.sets, liftOpt(id, p.w.day))).reduce((a, b) => ({ kg: Math.max(a.kg, b.kg), e1: Math.max(a.e1, b.e1) }), { kg: 0, e1: 0 });
  const best = past.filter(p => !p.w.easy).reverse().map(p => ({ day: p.w.day, v: Math.max(0, ...p.sets.filter(isWork).map(s => e1rm(loadOf(s.kg, liftOpt(id, p.w.day)), s.reps) || 0)) })).filter(p => p.v > 0).map(p => ({ ...p, v: toUnit(p.v) }));
  const top = {}; for (const s of sets.filter(isWork)) if (!top[s.reps] || loadOf(s.kg, o) > loadOf(top[s.reps].kg, o)) top[s.reps] = s;
  sheet(id, html`<p class="say">${MUSCLES[e.m] ?? 'Other'}${e.m2.length ? `, with ${e.m2.map(m => MUSCLES[m].toLowerCase()).join(', ')}` : ''}. ${EQUIPMENT[e.eq] ?? ''}.</p>${e.cue ? html`<div><h3>How to</h3><p class="say">${e.cue}</p></div>` : ''}
    ${past.length ? html`<div class="fourths" style="grid-template-columns:repeat(3,1fr)"><div><b>${S.cfg.hide.kg && o.bw ? '–' : n(toUnit(r.kg), 1)}</b><small>heaviest ${unit()}${o.bw ? ', with body' : ''}</small></div><div><b>${r.e1 && !(S.cfg.hide.kg && o.bw) ? n(toUnit(r.e1), 0) : '–'}</b><small>estimated max</small></div><div><b>${past.length}</b><small>sessions</small></div></div>` : html`<p class="empty">No sets yet. Your best numbers will show here.</p>`}
    ${best.length > 1 && !(S.cfg.hide.kg && o.bw) ? html`<div><h3>Estimated max, ${unit()}</h3>${timeChart({ from: best[0].day, to: best.at(-1).day, lines: [{ name: 'Estimated max', color: 'var(--train)', points: best }], fmt: v => n(v, 0), label: `Estimated one-rep max for ${id} over time` })}</div>` : ''}
    ${Object.keys(top).length ? html`<div><h3>Best at each rep count</h3><p class="say">${Object.entries(top).map(([k, s]) => `${k} reps: ${showKg(s, e)}`).join(', ')}</p></div>` : ''}
    ${past.length ? html`<div><h3>Past sessions</h3><div class="list">${past.slice(0, 12).map(p => html`<div class="row"><span class="grow">${p.sets.filter(isWork).map(s => setText(s, e)).join(', ')}<small>${nice(p.w.day)}</small></span></div>`)}</div></div>` : ''}
    ${S.cfg.notes[id] ? html`<p class="say">Note: ${S.cfg.notes[id]}</p>` : ''}${e.mine ? html`<button class="btn quiet bad" data-do="delex" data-id="${id}">Delete this exercise</button>` : ''}`);
}
on({ delex: el => { setCfg({ custom: S.cfg.custom.filter(e => e.id !== el.dataset.id) }); closeAll(); refresh(); toast('Deleted. Past workouts keep it.'); } });

/* ---------- editing the plan ---------- */
export function planSheet() {
  const s = sheet('Your plan', '', { cls: 'full' });
  const prog = () => S.cfg.program, put = p => { setCfg({ program: p, nextIdx: S.cfg.nextIdx % p.length }); draw(); refresh(); }, edit = (i, f) => put(prog().map((d, j) => j === i ? f(structuredClone(d)) : d));
  const draw = () => s.set(html`${prog().map((d, i) => html`<section><div class="section" style="margin:0"><button class="link" data-do="pname" data-i="${i}"><h2>${d.name}</h2>${icon('edit')}</button><button class="link" data-do="padd" data-i="${i}">${icon('plus')}Add</button></div><div class="list">${d.ex.map((e, j) => html`<button class="row" data-do="pex" data-i="${i}" data-j="${j}"><span class="grow">${e.id}</span><span class="num">${e.sets} × ${e.lo}–${e.hi}</span></button>`)}</div></section>`)}
    <div><h3>Sets a week, if you do every day once</h3><p class="say">${setsOf(prog()).map(([m, v]) => `${MUSCLES[m] ?? 'Other'} ${n(v, 1)}`).join(', ')}. Ten or more is a good target for the muscles you care about most.</p></div>
    <button class="btn" data-do="pday">${icon('plus')}Add a day</button><button class="btn quiet" data-do="preset">Go back to the original plan</button>`);
  draw();
  on({
    pname: el => askText({ title: 'Name this day', label: 'Name. Leave it empty to delete the day', value: prog()[+el.dataset.i].name, max: 30, onsave: v => v ? edit(+el.dataset.i, d => ({ ...d, name: v })) : prog().length > 1 ? put(prog().filter((_, j) => j !== +el.dataset.i)) : toast('Keep at least one day') }),
    padd: el => pickExercise({ title: 'Add exercise', go: id => edit(+el.dataset.i, d => (d.ex.push(loose(id)), d)) }),
    pday: () => put([...prog(), { name: `Day ${prog().length + 1}`, ex: [] }]),
    preset: async () => { if (await ask('Go back to the original plan?', 'Your changes to the plan will be lost. Logged workouts stay.', 'Use the original')) put(structuredClone(planOf().days)); },
    pex: el => {
      const i = +el.dataset.i, j = +el.dataset.j, e = prog()[i].ex[j], num = (k, t, u, max, step = 1, now = e[k]) => ({ icon: 'edit', text: t, sub: `${now} ${u}`, go: () => askNumber({ title: t, value: now, unit: u, dec: 0, min: k === 'rir' ? 0 : 1, max, step, onsave: v => edit(i, d => { if (k === 'rest') { const rests = { ...S.cfg.rests }; delete rests[e.id]; setCfg({ rests }); } d.ex[j][k] = v; if (k === 'lo') d.ex[j].hi = Math.max(v, d.ex[j].hi); if (k === 'hi') d.ex[j].lo = Math.min(v, d.ex[j].lo); return d; }) }) }), mv = d => () => edit(i, p => { const [m] = p.ex.splice(j, 1); p.ex.splice(j + d, 0, m); return p; });
      menu(e.id, [num('sets', 'Sets', 'sets', 12), num('lo', 'Fewest reps', 'reps', 60), num('hi', 'Most reps', 'reps', 60), num('rir', 'Reps to leave in the tank', 'reps', 5), num('rest', 'Rest', 'seconds', 900, 15, S.cfg.rests[e.id] ?? e.rest), { icon: 'swap', text: 'Swap for something else', go: () => pickExercise({ title: 'Swap for', like: e.id, go: id => edit(i, d => { d.ex[j].id = id; return d; }) }) }, j > 0 && { icon: 'up', text: 'Move up', go: mv(-1) }, j < prog()[i].ex.length - 1 && { icon: 'down', text: 'Move down', go: mv(1) }, { icon: 'trash', text: 'Remove', danger: true, go: () => edit(i, d => { d.ex.splice(j, 1); return d; }) }]);
    },
  });
}
on({ editplan: planSheet });
