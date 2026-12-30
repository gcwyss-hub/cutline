import { S, day, setDay, setCfg, plates, tracks, eaten, intake, weights, trended, weekNo, endDay, nextDay, workoutsOn, doneThisWeek, planOf, planStart, checkedIn, logged, refresh, average, sessions, liftOpt, toUnit, unit, weightOn, LB } from './state.js';
import { dayKey, addDays, diffDays, weekOf, fromKey, round, clamp, mean, isWork, e1rm, loadOf, weeklyRate, measuredBurn, navy } from './calc.js';
import { html, icon, on, sheet, menu, ask, askNumber, toast, $, n, n1, nice, signed, closeAll, run } from './ui.js';
import { summary, dateBar, addSheet, MEALS } from './food.js';
import { workoutRow } from './train.js';
import { advice, maintenance, suggestMacros, HARD_FLOOR, softFloor, settled } from './coach.js';
import { KEY_LIFTS } from './program.js';

const hm = h => `${Math.floor(h)}h ${String(Math.round(h % 1 * 60)).padStart(2, '0')}m`;

/* ---------- strength index: this week's best against the first two weeks ---------- */
export function strengthWeeks() {
  if (!S.cfg.start) return [];
  const best = (id, a, b) => Math.max(0, ...sessions(id).filter(s => !s.w.easy && s.w.day >= a && s.w.day <= b).flatMap(s => s.sets.filter(isWork).map(x => e1rm(loadOf(x.kg, liftOpt(id, s.w.day)), x.reps) || 0)));
  // A lift that came in with a later program is measured against its own first two weeks.
  const lifts = [...new Set([...KEY_LIFTS, ...planOf().main])], from = Object.fromEntries(lifts.map(id => [id, sessions(id).map(s => s.w.day).filter(k => k >= S.cfg.start).sort()[0]])), base = Object.fromEntries(lifts.map(id => { const a = diffDays(S.cfg.start, from[id] ?? S.cfg.start) < 14 ? S.cfg.start : from[id]; return [id, best(id, a, addDays(a, 13))]; })), out = [];
  for (let w = 1; w <= weekNo(); w++) { const a = addDays(S.cfg.start, (w - 1) * 7), v = lifts.filter(id => base[id]).map(id => best(id, a, addDays(a, 6)) / base[id]).filter(x => x > 0); if (v.length) out.push({ week: w, v: mean(v) * 100 }); }
  return out;
}
// Calories burned, from the log. The first week of a phase is left out, because that is water.
// Water comes back in a week off the cut and looks like a slower burn, so for four weeks only the days before it count.
export const burned = () => { const r = S.cfg.rested, calm = l => settled(S.cfg.start, l).filter(d => !(r >= S.cfg.start && diffDays(r, dayKey()) < 28 && d.day >= r)); return measuredBurn(calm(weights()), calm(intake())); };
export const cards = () => advice({ cfg: S.cfg, today: dayKey(), days: [...S.days.values()].map(d => ({ ...d, sleep: tracks('sleep') ? d.sleep : null, kcal: d.skip ? 0 : eaten(d.day).k })), lifts: strengthWeeks().filter(w => w.week < weekNo()).map(w => w.v), lastPhoto: S.photos.at(-1)?.day ?? null, logs: [...S.days.keys()].filter(logged).length })
  .filter(c => !(S.cfg.dismiss?.[c.id] >= dayKey()));
const checkinDue = () => S.cfg.start && diffDays(S.cfg.start, dayKey()) >= 5 && !Array.from({ length: 7 }, (_, i) => addDays(weekOf(dayKey()), i)).some(k => day(k).checkin);
// One half-logged day bends three weeks of averages, so ask about it once.
function halfDay() { const y = addDays(dayKey(), -1), d = day(y); if (!d.food?.length || d.full || d.skip) return null; const past = intake().filter(i => i.day < y && diffDays(i.day, y) <= 14).map(i => i.kcal).sort((a, b) => a - b); return past.length >= 4 && eaten(y).k < past[past.length >> 1] * 0.6 ? y : null; }

const coachCard = c => html`<section class="card coach ${c.tone}"><header><h2>${c.title}</h2>${c.tone === 'care' && c.id === 'stop' ? '' : html`<button class="round" data-do="dismiss" data-id="${c.id}" aria-label="Hide for now">${icon('x')}</button>`}</header><p class="say">${c.text}</p>${c.act ? html`<button class="btn slim" data-do="${c.act.do}" data-to="${c.act.to ?? ''}">${S.cfg.hide.kcal && c.act.do === 'kcal' ? c.act.to === 500 ? 'Eat more for a week' : c.act.to > 0 ? 'Eat a little more' : 'Eat a little less' : c.act.label}</button>` : ''}</section>`;
const cell = (ic, name, value, go, done, color) => html`<button class="cell c-${color} ${done ? 'done' : ''}" data-do="${go}"><span class="top">${icon(ic)}${name}</span><b>${value}</b></button>`;

const FIVE = { train: 'bar', food: 'food', steps: 'shoe', sleep: 'moon', weigh: 'scale' };
// The one thing worth doing next, in the order a day goes.
function nextThing(k) {
  const d = day(k), c = S.cfg, nx = nextDay(), go = (color, ic, text, act, i = '') => html`<button class="btn main go c-${color}" data-do="${act}" data-i="${i}">${icon(ic)}${text}</button>`;
  if (k !== dayKey()) return html`<button class="btn go" data-do="goday" data-k="${dayKey()}">Back to today</button>`;
  if (S.active) return go('train', 'bar', `Back to ${S.active.name}`, 'resume');
  if (!d.kg && new Date().getHours() < 11) return go('weigh', 'scale', 'Weigh in', 'logkg');
  if (nx && !d.rest && !workoutsOn(k).length && doneThisWeek() < c.perWeek) return go('train', 'bar', `Start ${nx.name}`, 'start', c.nextIdx % c.program.length);
  if (!d.kg) return go('weigh', 'scale', 'Weigh in', 'logkg');
  if (eaten(k).p < c.protein) return go('food', 'camera', 'Photo of my food', 'snap');
  return '';
}
export const scene = () => { const c = S.cfg, k = S.day; return { targets: plates(k).map(p => ({ id: p.id, v: p.v, done: p.done })), day: c.start ? Math.max(0, Math.min(c.weeks * 7, diffDays(c.start, k) + 1)) : 0, days: c.weeks * 7 }; };
export function todayView() {
  const k = S.day, now = k === dayKey(), d = day(k), c = S.cfg, ps = plates(k), on_ = ps.filter(p => p.done).length, t = trended().filter(p => p.day <= k), last = t.at(-1), week = t.filter(p => diffDays(p.day, k) <= 7)[0], did = workoutsOn(k), nx = nextDay(), W = weekNo(k), y = now && halfDay(), D = c.start ? diffDays(c.start, k) + 1 : 0;
  const where = !c.start ? '' : k < c.start ? `Starts ${nice(c.start)}` : c.phase === 'cut' ? k >= endDay() ? 'Cut finished' : `Day ${D} of ${c.weeks * 7}` : c.phase === 'hold' ? `Maintenance, week ${W}` : `Lean bulk, week ${W}`;
  const extras = 3 + c.habits.length + tracks('steps') + tracks('sleep'), mon = addDays(diffDays(k, dayKey()) < 7 ? dayKey() : addDays(k, 3), -6), kg = last?.trend ?? c.startKg, moved = week && week !== last ? `${signed(last.trend - week.trend)} kg this week` : '';
  return html`<div class="page"><section class="stage"><div class="bar"><span>${[now ? `Today, ${nice(k)}` : nice(k), c.hide.kg ? '' : where].filter(Boolean).join('. ')}</span><button class="round" data-do="settings" aria-label="Settings">${icon('gear')}</button></div>
      <h1 class="sr">Today</h1><button class="now" data-do="logkg">${c.hide.kg ? html`${c.start ? 'Your plan' : 'Today'}<b>${c.start && D > 0 ? `Day ${D}` : on_}</b>${c.start && D > 0 ? `${on_} of ${ps.length} targets hit` : `of ${ps.length} targets hit`}` : html`${last ? 'Weight trend' : 'Starting weight'}<b>${kg ? kg.toFixed(1) : '–'}<small>kg</small></b>${[d.kg ? `Scale ${now ? 'today' : 'that day'} ${d.kg.toFixed(1)}` : !now ? '' : last ? 'Not weighed in yet today' : 'From setup. Weigh in to start your trend', moved].filter(Boolean).join('. ')}`}</button>${nextThing(k)}</section>
    <section class="rack" data-n="${ps.length}" style="--n:${ps.length}" aria-label="Targets for the day">${ps.map(p => html`<button class="plate c-${p.id} ${p.done ? 'on' : ''}" data-do="plate" data-p="${p.id}" style="--v:${p.v}"><span class="disc">${icon(p.done ? 'check' : FIVE[p.id])}</span><span>${p.name}<small>${p.id === 'weigh' && c.hide.kg && d.kg ? 'Done' : p.id === 'food' && c.hide.kcal && !p.done && eaten(k).k ? 'Logged' : p.say}</small></span></button>`)}</section>
    <section class="card c-food">${summary(k)}<div class="photo-pair c-food"><button class="btn main" data-do="snap">${icon('camera')}Photo of my food</button><button class="btn" data-do="addfood" aria-label="Add food another way">${icon('plus')}</button></div></section>
    <div class="days">${Array.from({ length: 7 }, (_, i) => addDays(mon, i)).map(x => html`<button data-do="goday" data-k="${x}" ${x === k ? html`aria-current="date"` : ''} ${x > dayKey() ? 'disabled' : ''} aria-label="${nice(x)}, ${plates(x).filter(p => p.done).length} of ${ps.length} done"><small>${nice(x, { weekday: 'narrow' })}</small>${fromKey(x).getDate()}<i style="--v:${x > dayKey() ? 0 : plates(x).filter(p => p.done).length / ps.length}"></i></button>`)}</div>
    ${y ? html`<section class="card coach"><h2>Did you log everything yesterday?</h2><p class="say">It came to ${c.hide.kcal ? 'much less food' : `${n(eaten(y).k)} kcal, a lot less`} than usual. A half-logged day throws off your averages.</p><div class="pair"><button class="btn slim" style="width:100%" data-do="fullday" data-k="${y}" data-v="full">That was all</button><button class="btn slim" style="width:100%" data-do="fullday" data-k="${y}" data-v="skip">Leave it out</button></div></section>` : ''}
    ${now && checkinDue() ? html`<section class="card coach"><h2>Weekly check-in</h2><p class="say">Your averages for the week and a few quick questions. Takes under a minute.</p><button class="btn slim" data-do="checkin">Start check-in</button></section>` : ''}
    ${now ? cards().slice(0, 2).map(coachCard) : ''}
    ${did.length ? html`<section class="card c-train">${did.map(workoutRow)}</section>` : now && !S.active && nx ? html`<button class="card c-train" data-do="tab" data-t="train"><header><div><small>${d.rest ? 'Resting today. Next up' : 'Next workout'}</small><h2>${nx.name}</h2></div><small>${doneThisWeek()} of ${c.perWeek} this week</small></header><span class="say">${nx.ex.map(e => e.id).join(', ')}</span></button>` : ''}
    <div class="cells ${extras % 3 === 1 && extras % 2 === 0 ? 'two' : ''}">${tracks('steps') && cell('shoe', 'Steps', d.steps ? n(d.steps) : 'Add', 'logsteps', d.steps >= c.steps, 'steps') || ''}${tracks('sleep') && cell('moon', 'Sleep', d.sleep ? hm(d.sleep) : 'Add', 'logsleep', d.sleep >= c.sleep, 'sleep') || ''}${cell('water', 'Water', d.water ? `${n(d.water / 1000, 2)} L` : 'Add', 'logwater', d.water >= c.water, 'water')}
      ${c.habits.map((h, i) => html`<button class="cell" data-do="habit" data-i="${i}" aria-pressed="${!!d.habits?.[h]}"><span class="top">${icon(d.habits?.[h] ? 'check' : 'pill')}${h}</span><b>${d.habits?.[h] ? 'Taken' : 'Not yet'}</b></button>`)}${cell('run', 'Cardio', d.cardio?.length ? `${d.cardio.reduce((s, x) => s + x.min, 0)} min` : 'Add', 'logcardio', false, 'train')}${cell('scale', 'Waist', d.tape?.waist ? `${n1(d.tape.waist)} cm` : 'Add', 'logtape', false, 'weigh')}</div></div>`;
}
const put = (patch, k, msg) => { const old = day(k), back = Object.fromEntries(Object.keys(patch).map(x => [x, old[x]])); setDay(patch, k); refresh(); if (msg) toast(msg, () => { setDay(back, k); refresh(); }); };
export function logKg() {
  const k = S.day, d = day(k), prev = weights().filter(w => w.day < k).sort((a, b) => a.day < b.day ? 1 : -1)[0]?.kg ?? S.cfg.startKg;
  askNumber({ title: 'Weigh in', value: d.kg ?? prev, unit: 'kg', step: 0.1, dec: 1, min: 30, max: 300, hint: 'First thing in the morning gives the steadiest line', blank: S.cfg.hide.kg, clear: d.kg ? 'Remove this weigh-in' : null, onsave: v => put({ kg: v }, k, v == null ? 'Removed' : 'Weigh-in saved') });
}
on({
  goday: el => { S.day = el.dataset.k; refresh(); }, dismiss: el => { setCfg({ dismiss: { ...S.cfg.dismiss, [el.dataset.id]: addDays(dayKey(), 6) } }); refresh(); },
  fullday: el => { setDay({ [el.dataset.v]: true }, el.dataset.k); refresh(); },
  plate: el => ({ train: () => { const k = S.day, d = day(k), has = workoutsOn(k).length; if (has) return document.querySelector('[data-do=openw]')?.click(); const i = S.cfg.nextIdx % S.cfg.program.length;
      menu('Training', [S.active ? { icon: 'bar', text: `Go back to ${S.active.name}`, go: () => $('[data-do=resume]')?.click() } : k === dayKey() && { icon: 'bar', text: `Start ${nextDay().name}`, go: () => run('start', { dataset: { i } }) }, d.rest ? { icon: 'undo', text: 'Not a rest day after all', go: () => put({ rest: false }, k) } : { icon: 'moon', text: 'Rest day', sub: 'Rest is part of the plan. The plate goes on.', go: () => put({ rest: true }, k, 'Rest day set') }]); },
    food: () => { closeAll(); addSheet(); }, steps: () => logSteps(), sleep: () => logSleep(), weigh: logKg })[el.dataset.p](),
  logkg: logKg, logsteps: () => logSteps(), logsleep: () => logSleep(),
  logwater: () => { const k = S.day, s = sheet('Water', ''), draw = () => s.set(html`<p class="center"><span class="big">${n((day(k).water ?? 0) / 1000, 2)}</span> <span>of ${n(S.cfg.water / 1000, 1)} L</span></p><div class="meter c-water" style="--v:${clamp((day(k).water ?? 0) / S.cfg.water, 0, 1)}"><i></i></div><div class="pair">${[250, 500, 750, 1000].map(v => html`<button class="btn" data-do="drink" data-v="${v}">+ ${v < 1000 ? `${v} ml` : '1 L'}</button>`)}</div><button class="btn quiet" data-do="drink" data-v="-250">Take off 250 ml</button>`); draw(); on({ drink: el => { setDay({ water: Math.max(0, (day(k).water ?? 0) + +el.dataset.v) }, k); draw(); refresh(); } }); },
  habit: el => { const h = S.cfg.habits[+el.dataset.i], d = day(); setDay({ habits: { ...d.habits, [h]: !d.habits?.[h] } }); refresh(); },
  logcardio: () => { const k = S.day, list = day(k).cardio ?? []; menu('Cardio', [...['Walk', 'Bike', 'Run', 'Stairs', 'Sport', 'Other'].map(t => ({ icon: 'run', text: t, go: () => askNumber({ title: t, value: 20, unit: 'minutes', step: 5, dec: 0, min: 1, max: 600, onsave: v => put({ cardio: [...list, { type: t, min: v }] }, k, `${t} saved`) }) })), ...list.map((c, i) => ({ icon: 'trash', text: `Remove ${c.type.toLowerCase()}, ${c.min} min`, danger: true, go: () => put({ cardio: list.filter((_, j) => j !== i) }, k, 'Removed') }))]); },
  logtape: () => tapeSheet(), checkin: () => checkin(), paste: () => pasteHealth(),
});
const logSteps = () => { const k = S.day; askNumber({ title: 'Steps', value: day(k).steps, unit: 'steps', step: 500, dec: 0, max: 100000, hint: `Your target is ${n(S.cfg.steps)}`, clear: 'Remove', onsave: v => put({ steps: v }, k, 'Steps saved') }); };
function logSleep() {
  const k = S.day, d = day(k), prev = Object.values(S.cfg.bed ?? {}).length ? S.cfg.bed : { from: '23:00', to: '07:00' }, b = d.bed ?? prev;
  const s = sheet('Sleep last night', html`<div class="pair"><label class="field"><span>Fell asleep</span><input type="time" id="sf" value="${b.from}" data-input="sleepin"></label><label class="field"><span>Woke up</span><input type="time" id="st" value="${b.to}" data-input="sleepin"></label></div><p class="center"><span class="big" id="sh"></span></p><button class="btn main" data-do="sleepsave">Save</button>${d.sleep ? html`<button class="btn quiet" data-do="sleepclear">Remove</button>` : ''}`, { cls: 'top' });
  const len = () => { const [a, c] = ['sf', 'st'].map(i => { const [h, m] = ($(`#${i}`, s.el).value || '0:0').split(':').map(Number); return h + m / 60; }); return round((c - a + 24) % 24, 2); }, show = () => { $('#sh', s.el).textContent = hm(len()); };
  show(); on({ sleepin: show, sleepclear: () => { s.close(); put({ sleep: null, bed: null }, k, 'Removed'); }, sleepsave: () => { const v = len(); if (v < 0.5) return toast('Check the times'); const bed = { from: $('#sf', s.el).value, to: $('#st', s.el).value }; s.close(); setCfg({ bed }); put({ sleep: v, bed }, k, 'Sleep saved'); } });
}
export const TAPE = { waist: 'Waist, at the navel', neck: 'Neck', chest: 'Chest', shoulders: 'Shoulders', arm: 'Upper arm, flexed', thigh: 'Thigh', hips: 'Hips' };
export const lastTape = f => [...S.days.values()].filter(d => d.tape?.[f]).sort((a, b) => a.day < b.day ? 1 : -1)[0];
function tapeSheet() {
  const k = S.day; let mine = { ...day(k).tape }; const s = sheet('Tape measure', '');
  const draw = () => { const bf = navy({ waist: mine.waist ?? lastTape('waist')?.tape.waist, neck: mine.neck ?? lastTape('neck')?.tape.neck, cm: S.cfg.cm }); s.set(html`<p class="say">Relaxed, tape level, same time of day. Every two weeks is plenty. Waist is the one that matters most on a cut.</p><div>${Object.entries(TAPE).map(([f, t]) => html`<button class="pick" data-do="tapef" data-f="${f}"><span>${t}</span>${mine[f] ? html`<b>${n1(mine[f])} cm</b>` : html`<span class="todo">${lastTape(f) ? `Last ${n1(lastTape(f).tape[f])}` : 'Add'}</span>`}</button>`)}</div>${bf && S.cfg.sex === 'm' ? html`<p class="say">Waist, neck and height suggest roughly ${Math.max(3, Math.round(bf - 4))} to ${Math.round(bf + 4)}% body fat. Tape estimates are loose, so watch the waist, not this number.</p>` : ''}<button class="btn main" data-do="close">Done</button>`); };
  draw(); on({ tapef: el => { const f = el.dataset.f; askNumber({ title: TAPE[f], value: mine[f] ?? lastTape(f)?.tape[f], unit: 'cm', step: 0.5, dec: 1, min: 10, max: 250, clear: mine[f] ? 'Remove' : null, onsave: v => { if (v == null) delete mine[f]; else mine[f] = v; setDay({ tape: { ...mine } }, k); draw(); refresh(); } }); } });
}

/* ---------- plus button ---------- */
export function plusSheet() {
  const s = sheet(S.day === dayKey() ? 'Add' : `Add to ${nice(S.day)}`, html`<button class="btn main c-food" data-do="plusgo" data-g="snap">${icon('camera')}Photo of my food</button><div class="cells">${[['food', 'Food', 'addfood', 'food'], ['scale', 'Weight', 'logkg', 'weigh'], ['water', 'Water', 'logwater', 'water'], tracks('steps') && ['shoe', 'Steps', 'logsteps', 'steps'], tracks('sleep') && ['moon', 'Sleep', 'logsleep', 'sleep'], ['run', 'Cardio', 'logcardio', 'train'], ['photo', 'Progress photo', 'photoadd', 'weigh'], ['edit', 'Measure', 'logtape', 'weigh'], (tracks('steps') || tracks('sleep')) && ['heart', 'From Health', 'paste', 'train']].filter(Boolean).map(([i, t, g, c]) => html`<button class="cell pop c-${c}" data-do="plusgo" data-g="${g}"><span class="blob">${icon(i)}</span><span>${t}</span></button>`)}</div>`);
  on({ plusgo: el => { const g = el.dataset.g; s.close(); const b = document.createElement('button'); b.dataset.do = g; b.hidden = true; document.body.append(b); b.click(); b.remove(); } });
}
// A Shortcut on the iPhone copies today's Health numbers; this reads them. Web apps cannot read Apple Health directly.
export function readHealth(text) {
  let o; try { o = JSON.parse(text.replace(/[\u201c-\u201f\u2033]/g, '"')); } catch { return null; } if (!o || typeof o !== 'object') return null;
  const num = (v, lo, hi, by = 1) => { const x = parseFloat(v) * by; return x >= lo && x <= hi ? x : null; }, dec = v => String(v ?? '').replace(',', '.');
  const out = { steps: num(String(o.steps ?? '').trim().replace(/^(\d{1,3})[.,'’\s](?=\d{3}(\D|$))/, '$1'), 1, 1e5), kg: num(dec(o.kg), 30, 300, /lb|pound/i.test(o.kg) ? LB : 1), sleep: num(dec(o.sleep), 0.5, 20) };
  if (out.steps) out.steps = Math.round(out.steps); if (out.kg) out.kg = round(out.kg, 1); if (out.sleep) out.sleep = round(out.sleep, 2);
  const clean = Object.fromEntries(Object.entries(out).filter(([, v]) => v)); return Object.keys(clean).length ? { day: /^\d{4}-\d\d-\d\d$/.test(o.date) && o.date <= dayKey() ? o.date : null, ...clean } : null;
}
async function pasteHealth() {
  let text = ''; try { text = await navigator.clipboard.readText(); } catch { return toast('Allow paste, then try again'); }
  const h = readHealth(text); if (!h && /steps|kg|sleep/.test(text)) return toast('The copied text could not be read. Check the Text step in your shortcut', null, 6000); if (!h) return sheet('Nothing from Health yet', html`<p class="say">Run your Health shortcut first. It copies your numbers, then this button pastes them. Setting it up takes about two minutes, and the steps are in Settings.</p><button class="btn main" data-do="healthguide">Show me how</button>`);
  const { day: k = null, ...v } = h, to = k ?? S.day, usual = weightOn(to);
  if (v.kg && usual && Math.abs(v.kg / usual - 1) > 0.15 && !await ask('Is that weight right?', S.cfg.hide.kg ? 'It is far from your usual weight. If Health shows pounds, change the shortcut to kilograms.' : `Health says ${v.kg} kg and your trend is ${n1(usual)} kg. If Health shows pounds, change the shortcut to kilograms.`, 'Save it')) return;
  put(v, to, `Added ${[v.steps && `${n(v.steps)} steps`, v.kg && (S.cfg.hide.kg ? 'weight' : `${v.kg} kg`), v.sleep && hm(v.sleep)].filter(Boolean).join(', ')}`);
}

/* ---------- weekly check-in ---------- */
const ASK = { energy: ['Energy', 'Drained', 'Great'], mood: ['Mood', 'Irritable', 'Good'], hunger: ['Hunger', 'Always on my mind', 'Easy'], rested: ['Recovery', 'Still sore', 'Fresh'], gym: ['Training', 'Weak', 'Strong'] };
const FLAGS = { faint: 'Dizziness, fainting or chest pain', binge: 'Binge eating, or feeling out of control with food', guilt: 'Guilt or anxiety about missing a log or a workout', injury: 'Trained through illness or injury' };
function checkin() {
  const scores = {}, flags = new Set(), k = dayKey(), wk = (f, back = 0) => average(f, 7, addDays(k, -1 - back)), kg = [wk(x => day(x).kg), wk(x => day(x).kg, 7)], burn = burned();
  const s = sheet('Weekly check-in', ''), stat = (l, v, g) => html`<div class="pick"><span>${l}</span><b>${v}${g ? html` <small>${g}</small>` : ''}</b></div>`;
  const draw = () => { const y = $('.sheet-body', s.el)?.scrollTop ?? 0; s.set(html`<div>${S.cfg.hide.kg || !kg[0] ? '' : stat('Average weight', `${kg[0].toFixed(1)} kg`, kg[1] ? `${signed(kg[0] - kg[1])} on last week` : '')}${S.cfg.hide.kcal ? '' : stat('Calories a day', n(wk(x => day(x).skip ? 0 : eaten(x).k)), `of ${n(S.cfg.kcal)}`)}${stat('Protein a day', `${n(wk(x => day(x).skip ? 0 : eaten(x).p))} g`, `of ${n(S.cfg.protein)}`)}${tracks('steps') ? stat('Steps a day', n(wk(x => day(x).steps)), `of ${n(S.cfg.steps)}`) : ''}${tracks('sleep') ? stat('Sleep', wk(x => day(x).sleep) ? hm(wk(x => day(x).sleep)) : '–', `of ${hm(S.cfg.sleep)}`) : ''}${stat('Workouts', S.workouts.filter(w => w.day >= addDays(k, -7) && w.day < k).length, `of ${S.cfg.perWeek}`)}${burn && !S.cfg.hide.kcal ? stat('You burn about', `${n(Math.round(burn / 10) * 10)} kcal`, 'a day') : ''}</div>
      ${Object.entries(ASK).map(([id, [t, lo, hi]]) => html`<div><h3>${t}</h3><div class="scale5" style="margin:8px 0 4px">${[0, 1, 2, 3, 4].map(v => html`<button class="chip" data-do="ckscore" data-id="${id}" data-v="${v}" aria-pressed="${scores[id] === v}" aria-label="${t} ${v + 1} of 5">${v + 1}</button>`)}</div><div style="display:flex;justify-content:space-between"><small>${lo}</small><small>${hi}</small></div></div>`)}
      <div><h3>Any of these this week?</h3>${Object.entries(FLAGS).map(([id, t]) => html`<label class="switch"><span class="grow">${t}</span><input type="checkbox" switch data-change="ckflag" data-id="${id}" ${flags.has(id) ? html`checked` : ''}></label>`)}</div><button class="btn main" data-do="cksave">Save check-in</button><small class="center">Stays on this phone. Not a diagnosis.</small>`); $('.sheet-body', s.el).scrollTop = y; };
  draw(); on({ ckscore: el => { scores[el.dataset.id] = +el.dataset.v; draw(); }, ckflag: el => { el.checked ? flags.add(el.dataset.id) : flags.delete(el.dataset.id); }, cksave: () => { if (Object.keys(scores).length < 3) return toast('Answer at least three of the five'); setDay({ checkin: { scores, flags: [...flags] } }, k); s.close(); refresh(); $('#view').scrollTop = 0; const c = cards()[0]; toast(c && c.rank < 6 ? 'Saved. See the note on Today' : 'Saved. You are on track'); } });
}

/* ---------- changing the plan ---------- */
export function setKcal(kcal, extra = {}) { const p = extra.protein ?? S.cfg.protein, f = extra.fat ?? S.cfg.fat; return setCfg({ ...(kcal === S.cfg.kcal ? {} : { back: null }), ...extra, kcal, carbs: Math.max(0, Math.round((kcal - p * 4 - f * 9) / 4)) }); }
// A week at maintenance ends by itself: `back` holds the day and the target to go back to.
export const endBreak = () => { const b = S.cfg.back; if (b && dayKey() >= b.day) setKcal(b.kcal); };
on({
  kcal: async el => { const old = { ...S.cfg }, week = +el.dataset.to === 500, to = Math.max(HARD_FLOOR, S.cfg.kcal + +el.dataset.to); await setKcal(to, week ? { back: old.back ?? { day: addDays(dayKey(), 7), kcal: old.kcal }, rested: dayKey() } : {}); setCfg({ dismiss: { ...S.cfg.dismiss, ...Object.fromEntries(['fast', 'slow', 'break', 'gain', 'low'].map(i => [i, addDays(dayKey(), 6)])) } }); refresh(); toast(S.cfg.hide.kcal ? 'Target updated' : `New target: ${n(to)} kcal${week ? ' for 7 days' : ''}`, () => { setCfg({ kcal: old.kcal, carbs: old.carbs, back: old.back ?? null, rested: old.rested ?? null, dismiss: old.dismiss ?? {} }); refresh(); }); },
  deload: () => { setCfg({ deload: addDays(dayKey(), 6), dismiss: { ...S.cfg.dismiss, strength: addDays(dayKey(), 13) } }); refresh(); toast('Easy week set for the next 7 days', () => { setCfg({ deload: null }); refresh(); }); },
  phase: async el => changePhase(el.dataset.to), review: () => review(),
});
export async function changePhase(to) {
  // A log with meals missing makes the burn look tiny, so it is only trusted near the formula, and leaving a cut never lowers the target.
  const kg = weightOn(dayKey()) ?? S.cfg.startKg, form = maintenance({ ...S.cfg, kg }), seen = burned(), burn = (seen && !(form && seen < form * 0.8) ? seen : form) ?? S.cfg.kcal + 500, floor = softFloor(kg), least = Math.max(floor, S.cfg.phase === 'bulk' ? 0 : S.cfg.back?.kcal ?? S.cfg.kcal);
  const kcal = Math.round((to === 'bulk' ? Math.max(least, burn * 1.07) : to === 'hold' ? Math.max(least, burn) : Math.max(HARD_FLOOR, Math.min(floor, burn * 0.9), burn - Math.min(500, burn * 0.2))) / 50) * 50, m = suggestMacros(kcal, kg), protein = to === 'cut' ? m.protein : Math.round(kg * 2 / 5) * 5;
  const eat = S.cfg.hide.kcal ? 'Your food target changes' : `Eat about ${n(kcal)} kcal`, T = { hold: ['Move to maintenance?', `${eat} to hold your weight. Give it 2 to 4 weeks before you build.`], bulk: ['Start a lean bulk?', `${eat}. Aim to gain around ${n(kg * 0.0025 * 1000 / 10) * 10} g a week. Slow is what keeps it lean.`], cut: ['Start a new cut?', `${eat} for ${S.cfg.weeks} weeks. Set your goal weight in settings.`] }[to];
  if (!await ask(T[0], T[1], 'Yes, change it')) return;
  await setKcal(kcal, { plan: { id: planOf().id, start: planStart() }, protein, fat: m.fat, phase: to, start: dayKey(), startKg: round(kg, 1), deload: to === 'hold' ? addDays(dayKey(), 6) : null, dismiss: {}, back: null, ...(to === 'bulk' || (to === 'cut' && !(S.cfg.goalKg < kg)) ? { goalKg: null } : {}) }); closeAll(); refresh(); toast('Plan updated');
}
function review() {
  const c = S.cfg, k = dayKey(), t = trended(), a = t.find(p => p.day >= c.start), b = t.at(-1), lifts = strengthWeeks(), wa = [...S.days.values()].filter(d => d.tape?.waist && d.day >= c.start).sort((x, y) => x.day < y.day ? -1 : 1), days = Math.max(1, diffDays(c.start, k)), rate = a && b && a !== b ? (a.trend - b.trend) / Math.max(1, diffDays(a.day, b.day)) * 7 / b.trend * 100 : 0;
  const line = (l, v) => v ? html`<div class="pick"><span>${l}</span><b>${v}</b></div>` : '';
  sheet('Your cut', html`<div>${line('Weight trend', !c.hide.kg && a && b && `${a.trend.toFixed(1)} to ${b.trend.toFixed(1)} kg`)}${line('Waist', wa.length > 1 && `${n1(wa[0].tape.waist)} to ${n1(wa.at(-1).tape.waist)} cm`)}${line('Strength', lifts.length > 1 && `${Math.round(lifts.at(-1).v)}% of where you started`)}${line('Workouts', S.workouts.filter(w => w.day >= c.start).length)}${line('Average protein', `${n(average(x => eaten(x).p, days))} g`)}${line('Average sleep', tracks('sleep') && average(x => day(x).sleep, days) && hm(average(x => day(x).sleep, days)))}</div>
    <p class="say">Next is 2 to 4 weeks at maintenance, then a slow lean bulk. Muscle is what turns lean into the look you are after, and it takes a lot longer than a cut: think in years of steady training, not weeks.</p>
    <button class="btn main" data-do="phase" data-to="hold">Move to maintenance</button>${c.weeks < 8 && rate <= 1 && b && c.goalKg && b.trend > c.goalKg ? html`<button class="btn quiet" data-do="extend">Keep cutting for 2 more weeks</button>` : ''}`);
  on({ extend: () => { setCfg({ weeks: 8 }); closeAll(); refresh(); toast('Cut extended to 8 weeks, and that is the limit'); } });
}
