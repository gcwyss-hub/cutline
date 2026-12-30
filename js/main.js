import { S, load, listen, refresh } from './state.js';
import { html, icon, on, paint, $, $$, toast, sheet, closeAll } from './ui.js';
import { dayKey } from './calc.js';
import { todayView, plusSheet, scene, endBreak } from './today.js';
import { trainView, liveView, liveDock, resumeBar, L } from './train.js';
import { foodView } from './food.js';
import { progressView, fillPhotos } from './progress.js';
import { setupView, installView, mustInstall } from './settings.js';
import { tick, keepAwake } from './timer.js';
import { catchUp } from './snap.js';
import { stage, setLook, scrolled } from './stage.js';

let tab = 'today', shown = dayKey();
const VIEWS = { today: todayView, train: trainView, food: foodView, progress: progressView }, TABS = [['today', 'Today', 'home'], ['train', 'Train', 'bar'], ['food', 'Food', 'food'], ['progress', 'Progress', 'chart']];

function render() {
  stuck = false; if (L.pad && !S.active?.ex[L.pad.e]?.sets[L.pad.s]) L.pad = null;                // another open copy finished or changed this workout
  const view = $('#view'), live = S.active && L.open, intro = mustInstall() ? installView : !S.cfg.ready ? setupView : null, at = document.activeElement?.closest?.('#shell') && document.activeElement;
  const key = at?.dataset && Object.entries(at.dataset).map(([k, v]) => `[data-${k}="${CSS.escape(v)}"]`).join('');
  paint(view, intro ? intro() : live ? liveView() : VIEWS[tab]());
  paint($('#dock'), intro ? '' : live ? liveDock() : resumeBar());
  $('#shell').dataset.mode = intro ? 'intro' : live ? 'live' : 'tabs'; $('#tabs').hidden = !!(intro || live);
  if (!$('.pill')) paint($('#tabs'), html`<div class="pill"><i></i>${TABS.map(t => html`<button data-do="tab" data-t="${t[0]}">${icon(t[2])}${t[1]}</button>`)}</div><button class="add" data-do="plus" aria-label="Add something">${icon('plus')}</button>`);
  $('.pill').style.setProperty('--at', TABS.findIndex(t => t[0] === tab)); for (const b of $$('.pill button')) b.dataset.t === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');   // kept between drawings, so the highlight can slide
  setLook(); stage(intro || live ? undefined : scene());
  if (key) { try { $(`#shell ${key}`)?.focus({ preventScroll: true }); } catch { /* the button is gone */ } }                   // redrawing must not lose keyboard focus
  fillPhotos(); tick();
}
on({ tab: el => { const same = tab === el.dataset.t; tab = el.dataset.t; if (tab === 'today' && same) S.day = dayKey(); render(); $('#view').scrollTop = 0; }, plus: plusSheet });

/* ---------- the edges of the screen, for an iPhone Home Screen app ---------- */
// Safari's page zoom shrinks the space kept for the clock and home bar, iOS blurs a band under the clock, and the app can start one clock bar short of the bottom.
const root = document.documentElement, edge = document.body.appendChild(Object.assign(document.createElement('i'), { id: 'edge' }));
function edges() {
  const upright = innerHeight > innerWidth, phone = 'standalone' in navigator && Math.min(screen.width, screen.height) < 500, app = phone && navigator.standalone === true, wide = root.clientWidth / (upright ? Math.min : Math.max)(screen.width, screen.height);
  const z = phone && wide > .3 && wide < 2.1 && Math.abs(wide - 1) > .02 ? wide : 1, short = $('#shell').getBoundingClientRect().bottom - edge.getBoundingClientRect().bottom;
  for (const [k, v] of [['--z', z.toFixed(3)], ['--fog', app && upright ? .4 : 0], ['--gap', `${app && short > 1 && short < 90 * z ? Math.round(short) : 0}px`]]) if (root.style.getPropertyValue(k) !== String(v)) root.style.setProperty(k, v);
}
const still = () => { if ((scrollY || scrollX) && !document.activeElement?.matches?.('input,textarea')) scrollTo(0, 0); };             // only #view and the sheets scroll, never the page behind them
addEventListener('scroll', still); addEventListener('focusout', () => setTimeout(still, 60));
if ('standalone' in navigator && parseFloat(/Version\/([\d.]+)/.exec(navigator.userAgent)?.[1]) >= 27.3) root.dataset.clock = 'auto';   // from here on iOS turns the clock black over a light page; before, it stays white and needs the dark band
if ('standalone' in navigator) $('meta[name=viewport]').content += ',maximum-scale=1';                                              // tapping a text box must not zoom the page
edges(); addEventListener('resize', edges); addEventListener('pageshow', edges); for (const ms of [300, 1000, 2500]) setTimeout(edges, ms);   // iOS corrects its first measurement within about a second

// The keyboard takes half the screen. While you type in a sheet its pinned buttons let go, and the box you type in moves clear of the keyboard, a search box to the very top. Afterwards the sheet goes back to where it was.
const TYPED = 'input:not([type=checkbox],[type=range],[type=file],[type=date],[type=time]),textarea', typed = () => { const el = document.activeElement; return el?.matches?.(TYPED) ? el : null; };
let rest, held;                                                                                                                      // held: the sheet that was moved, where it was, and where it was put
const near = (a, b) => Math.abs(a - b) < 3;
function lift() {
  const el = typed(), body = el?.closest('.typing .sheet-body'); if (!body || held?.body !== body || visualViewport.scale > 1.01 || (held.el === el && !near(body.scrollTop, held.at))) return;   // scrolled by hand since: leave it
  const box = (el.closest('.search,.field') ?? el).getBoundingClientRect(), b = body.getBoundingClientRect(), low = Math.min(b.bottom, visualViewport.offsetTop + visualViewport.height) - 12;
  if (el.type === 'search' || box.top < b.top) body.scrollTop += box.top - b.top - 8; else if (box.bottom > low) body.scrollTop += Math.min(box.bottom - low, box.top - b.top - 8);
  Object.assign(held, { el, at: body.scrollTop });
}
function letGo() {
  if (held?.at != null) { const { body, at, from } = held; if (near(body.scrollTop, at) || (body.scrollTop < at && near(body.scrollTop, body.scrollHeight - body.clientHeight))) body.scrollTop = from; }
  held = null;
}
if (matchMedia('(pointer:coarse)').matches && window.visualViewport) {
  // Changes wait a moment: iOS moves the focus in the middle of a tap, and a button that moved under the finger would miss it.
  for (const t of ['focusin', 'focusout']) document.addEventListener(t, () => {
    const body = typed()?.closest('dialog.sheet .sheet-body'); if (body && body !== held?.body) { letGo(); held = { body, from: body.scrollTop }; }
    clearTimeout(rest); rest = setTimeout(() => { const d = typed()?.closest('dialog.sheet'); if (!d) letGo(); for (const x of $$('dialog.typing')) if (x !== d) x.classList.remove('typing'); d?.classList.add('typing'); lift(); }, 350);
  });
  let tall = visualViewport.height; visualViewport.addEventListener('resize', () => { const was = tall; tall = visualViewport.height; if (tall < was - 1) lift(); });
}

$('#view').addEventListener('scroll', e => scrolled(e.target.scrollTop), { passive: true });

/* ---------- updates: a new version waits for a tap, and never lands mid-workout ---------- */
async function updates() {
  if (!('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }); let asked = 0;
    const offer = () => { if (reg.waiting && navigator.serviceWorker.controller && !S.active && !$('dialog[open]')) { paint($('#toast'), html`<div class="toast"><span>A new version is ready</span><button data-do="updatenow">Update</button></div>`); } };
    on({ updatenow: () => { navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true }); reg.waiting?.postMessage('update-now'); } });
    reg.addEventListener('updatefound', () => reg.installing?.addEventListener('statechange', e => { if (e.target.state === 'installed') offer(); }));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - asked > 36e5) { asked = Date.now(); reg.update().catch(() => {}); offer(); } });
    offer();
  } catch { /* offline support is a bonus: the app works without it */ }
}
// The day turns over by itself. A sheet left open since yesterday would save to yesterday, so coming back after a while closes it.
let hidden = Date.now(), stuck = false;                                            // stuck: the storage did not open, so there is nothing to draw
function newDay(back) {
  if (stuck) { S.day = shown = dayKey(); return; }
  if (document.visibilityState !== 'visible' || shown === dayKey()) return;
  if ($('dialog[open]')) { if (!back) return; closeAll(); }
  if (back || S.day === shown) S.day = dayKey(); shown = dayKey(); endBreak(); if (!L.pad) render();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') { hidden = Date.now(); return; } catchUp(); newDay(Date.now() - hidden > 18e5); });
document.addEventListener('close', () => newDay(false), true); setInterval(() => newDay(false), 6e4);

listen(render, msg => toast(msg, null, 8000));
load().then(async () => {
  endBreak();
  if (S.active) {
    const last = Math.max(S.active.start, ...S.active.ex.flatMap(e => e.sets.map(s => s.at || 0))); L.open = true; keepAwake();
    if (!S.active.editing && Date.now() - last > 4 * 36e5) { S.active.rest = null; setTimeout(() => { const s = sheet('Still training?', html`<p class="say">${S.active.name} was left open more than 4 hours ago.</p><button class="btn main" data-do="stalefinish">Finish it</button><button class="btn" data-do="close">Keep going</button>`); on({ stalefinish: () => { s.close(); $('[data-do=finish]')?.click(); } }); }, 50); }
  }
  render(); updates(); catchUp();
}).catch(() => { stuck = true; paint($('#view'), html`<div class="page"><h1 class="mid">Cutline could not open its storage</h1><p class="say">Close the app fully and open it again. If you are in a private tab, use a normal one. Nothing has been deleted.</p><label class="btn">Restore a backup<input class="sr" type="file" accept=".json,application/json" data-change="restore"></label></div>`); });
