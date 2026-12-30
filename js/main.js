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
  stuck = false;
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
  if (stuck || document.visibilityState !== 'visible' || shown === dayKey()) return;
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
