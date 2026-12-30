// The 3D scene on Today, and the day or night look that goes with it.
// Screens are redrawn as text, so the canvas is made once and carried from one drawing to the next.
import { S } from './state.js';
import { $ } from './ui.js';

const dark = matchMedia('(prefers-color-scheme: dark)'), still = matchMedia('(prefers-reduced-motion: reduce)');
export const night = () => S.cfg.look === 'night' || S.cfg.look !== 'day' && dark.matches;
export function setLook() {
  document.documentElement.dataset.look = night() ? 'night' : 'day';
  $('meta[name=theme-color]').content = night() ? '#0c1016' : '#f4f5f7'; scene?.light({ dark: night(), date: new Date() });
}
dark.addEventListener('change', setLook);

let canvas, scene, lost = 0, loading, want, seen = true, flat = false;
const box = () => $('#view .stage'), awake = () => { const b = box(); return b && canvas?.parentNode === b && seen && document.visibilityState === 'visible' && !$('dialog[open]'); };
const gate = () => { if (scene) awake() ? scene.resume() : scene.pause(); };
const watch = new IntersectionObserver(e => { seen = e.at(-1).isIntersecting; gate(); });
new MutationObserver(gate).observe(document.body, { childList: true });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') scene?.light({ dark: night(), date: new Date() }); gate(); });
addEventListener('resize', () => { if (canvas?.isConnected) scene?.resize(); });

function drop() { scene?.destroy(); scene = null; canvas?.remove(); canvas = null; }
function giveUp() { drop(); flat = true; box()?.classList.add('flat'); }
async function build() {
  const { create } = await (loading ??= import('./scene.js')); if (scene || flat || !box()) return;
  const cv = canvas = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true'); box().prepend(cv);
  try { scene = create(cv, { dark: night(), date: new Date(), reduce: still.matches }); } catch { scene = null; }
  if (!scene) return giveUp();                                                                             // no 3D on this phone: the numbers still show on a plain background
  // iPhones drop the 3D memory of apps left in the background. Build it again, but not for ever.
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); if (cv !== canvas) return; drop(); if (++lost > 3) giveUp(); else setTimeout(stage, 400); });
  scene.set(want); gate(); requestAnimationFrame(() => requestAnimationFrame(() => cv.classList.add('live')));
}
// Called after every drawing of the screen, with what the scene should show.
export function stage(data = want) {
  want = data; const b = box(); watch.disconnect(); if (!b) return gate();
  if (flat) return b.classList.add('flat');
  watch.observe(b);
  if (!scene) return build().catch(giveUp);
  if (canvas.parentNode !== b) { b.prepend(canvas); scene.resize(); }
  scene.set(want); gate();
}

/* ---------- a finger turns it ---------- */
let from;
document.addEventListener('pointerdown', e => { from = e.target.closest?.('.stage') && !e.target.closest('.go,.round') ? { x: e.clientX, y: e.clientY, id: e.pointerId } : null; });
document.addEventListener('pointermove', e => {
  if (!scene) return; if (from?.id === e.pointerId) { const dx = e.clientX - from.x; from.x = e.clientX; from.far = (from.far ?? 0) + Math.abs(dx); scene.spin?.(dx); }
  else if (e.pointerType === 'mouse' && e.target.closest?.('.stage')) scene.tilt(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1);
});
document.addEventListener('click', e => { if (from?.far > 8 && e.target.closest?.('.stage')) { e.stopPropagation(); e.preventDefault(); } from = null; }, true);   // the end of a turn is not a tap
export const scrolled = y => scene?.tilt(0, Math.min(1, y / 400));
