// Four plans, two for a cut and two for gaining: switch at any time, and come back to an old one where it was left.
import { S, setCfg, refresh, planOf, planWeek, planNow, planStart, endDay, setsOf } from './state.js';
import { PROGRAMS } from './programs.js';
import { MUSCLES } from './program.js';
import { dayKey, addDays, diffDays } from './calc.js';
import { html, icon, on, sheet, ask, toast, closeAll, n, nice } from './ui.js';

const PHASE = { cut: 'a cut', hold: 'maintenance', bulk: 'a lean bulk' };
const days = n => `${n} day${n === 1 ? '' : 's'}`;
const fits = p => p.phase === 'any' || p.phase === S.cfg.phase || (S.cfg.phase === 'hold' && p.phase !== 'cut');
const facts = p => `${p.weeks} weeks, ${days(p.perWeek)} a week, about ${p.minutes} min`;
const strip = (p, w) => html`<div class="weeks" role="img" aria-label="Week ${Math.min(w, p.weeks)} of ${p.weeks}">${p.byWeek.map(b => html`<i class="${b.week < w ? 'past' : b.week === w ? 'now' : ''} ${b.easy ? 'easy' : ''}"></i>`)}</div>`;

/* ---------- on the Train screen ---------- */
export function programCard() {
  const p = planOf(), w = planWeek(), over = w > p.weeks, now = planNow();
  return html`<section class="card c-train"><header><button class="grow" data-do="program" data-id="${p.id}"><small>${over ? 'Plan finished' : `Week ${w} of ${p.weeks}`}</small><h2>${p.name}</h2></button><button class="btn slim" data-do="programs">Change</button></header>
    ${strip(p, w)}<p class="say">${over ? `You did all ${p.weeks} weeks. Pick what comes next, or run it again.` : now.note}</p>
    ${fits(p) ? '' : html`<p class="say">You are on ${PHASE[S.cfg.phase]} now, and this was built for ${PHASE[p.phase]}.</p>`}</section>`;
}

/* ---------- the library ---------- */
const row = p => html`<button class="row" data-do="program" data-id="${p.id}"><span class="grow"><b>${p.name}</b><small>${p.goal}</small><small>${facts(p)}</small></span>${p.id === planOf().id ? html`<span class="tag c-train">On now</span>` : icon('right')}</button>`;
export function programsSheet() {
  const part = (t, phase) => html`<section><h3>${t}</h3><div class="list">${PROGRAMS.filter(p => p.phase === phase).sort((a, b) => a.perWeek - b.perWeek).map(row)}</div></section>`, cut = part('Cut', 'cut'), gain = part(S.cfg.phase === 'cut' ? 'Gain, for after your cut' : 'Gain', 'bulk');
  sheet('Plans', html`<p class="say">Change whenever you like. Your history and records stay, and the plan you leave is kept where it was.</p>${S.cfg.phase === 'cut' ? [cut, gain] : [gain, cut]}`);
}
// From 4 days to 3 in the middle of a cut stays in the same week.
const alongside = p => planOf().phase === p.phase && planOf().weeks === p.weeks && planWeek() <= p.weeks;
function warning(p) {
  if (fits(p)) return '';
  if (S.cfg.phase === 'cut') return `You are on a cut${endDay() > dayKey() ? ` until ${nice(endDay(), { day: 'numeric', month: 'long' })}` : ''}. This plan needs more food to pay off, so it is better saved for after.`;
  return `You are on ${PHASE[S.cfg.phase]}. This plan is built for ${PHASE[p.phase]}, so it does less than you could do now.`;
}
export function programSheet(id) {
  const p = PROGRAMS.find(x => x.id === id), mine = planOf().id === id, kept = S.cfg.kept?.[id], list = mine ? S.cfg.program : kept?.program ?? p.days, w = mine ? planWeek() : 0, warn = warning(p), along = !mine && alongside(p) && planWeek() > 1, to = along ? planWeek() : kept && kept.week <= p.weeks ? kept.week : 1, back = to > 1;
  sheet(p.name, html`<p class="say">${p.about}</p>
    <div class="fourths three"><div><b>${p.weeks}</b><small>weeks</small></div><div><b>${p.perWeek}</b><small>days a week</small></div><div><b>${p.minutes}</b><small>minutes</small></div></div>
    ${warn ? html`<p class="warn">${warn}</p>` : ''}
    ${mine ? html`<div class="pair"><button class="btn" data-do="editplan">Edit exercises</button><button class="btn" data-do="weekagain" ${w > 1 ? '' : 'disabled'}>Repeat last week</button></div>${w > 1 ? html`<button class="btn quiet" data-do="useplan" data-id="${id}" data-week="1">Start over from week 1</button>` : ''}`
      : html`<button class="btn main c-train" data-do="useplan" data-id="${id}" data-week="${to}">${along ? `Switch and stay in week ${to}` : back ? `Carry on from week ${to}` : 'Start this plan'}</button>${back ? html`<button class="btn quiet" data-do="useplan" data-id="${id}" data-week="1">Start from week 1</button>` : ''}`}
    ${list.map(d => html`<section><h3>${d.name}</h3><div class="list">${d.ex.map(e => html`<button class="row" data-do="exinfo" data-id="${e.id}"><span class="grow">${e.id}</span><span class="num">${e.sets} × ${e.lo === e.hi ? e.lo : `${e.lo}–${e.hi}`}</span></button>`)}</div></section>`)}
    ${p.why ? html`<section><h3>Why it is built this way</h3><ul class="why">${p.why.map(x => html`<li>${x}</li>`)}</ul></section>` : ''}
    <section><h3>Week by week</h3><div class="list">${p.byWeek.map(b => html`<div class="row"><b class="wkno">${b.week}</b><span class="grow">${b.note}</span>${b.week === w ? html`<span class="tag c-train">Now</span>` : ''}</div>`)}</div></section>
    <div><h3>Sets a week</h3><p class="say">${setsOf(list).filter(([, v]) => v >= 2).map(([m, v]) => `${MUSCLES[m] ?? 'Other'} ${n(v, 1)}`).join(', ')}.</p></div>
    <div><h3>You need</h3><p class="say">${p.equipment}</p></div><div><h3>Not for you if</h3><p class="say">${p.notFor}</p></div>`, { cls: 'full' });
}
// The program being left is kept with its edits, its next workout and its week.
async function use(id, week) {
  if (S.active) return toast('Finish the open workout first');
  const p = PROGRAMS.find(x => x.id === id), was = planOf().id, kept = { ...S.cfg.kept }, old = { plan: S.cfg.plan ?? { id: was, start: planStart() }, program: S.cfg.program, nextIdx: S.cfg.nextIdx, perWeek: S.cfg.perWeek, kept: S.cfg.kept ?? {}, deload: S.cfg.deload };
  if (id === was && !await ask('Start over from week 1?', 'Your exercises, history and records stay.', 'Start over')) return;
  if (id !== was) { kept[was] = { program: S.cfg.program, nextIdx: S.cfg.nextIdx, week: planWeek() }; }
  const mine = id === was ? { program: S.cfg.program } : kept[id]; delete kept[id];
  const start = id !== was && alongside(p) && week === planWeek() ? planStart() : addDays(dayKey(), -7 * (week - 1));
  await setCfg({ plan: { id, start }, program: mine?.program ?? structuredClone(p.days), nextIdx: week > 1 ? mine?.nextIdx ?? 0 : 0, perWeek: p.perWeek, kept, deload: null });
  closeAll(); refresh(); toast(`${p.name}, week ${week}`, () => { setCfg(old); refresh(); });
}
on({
  programs: () => programsSheet(), program: el => programSheet(el.dataset.id), useplan: el => use(el.dataset.id, +el.dataset.week),
  weekagain: () => { const plan = S.cfg.plan ?? null, start = planStart(), to = Math.max(1, Math.min(planWeek(), planOf().weeks + 1) - 1), from = addDays(dayKey(), -7 * (to - 1) - (diffDays(start, dayKey()) % 7)); setCfg({ plan: { id: planOf().id, start: from } }); closeAll(); refresh(); toast(`Back to week ${to}`, () => { setCfg({ plan }); refresh(); }); },
});
