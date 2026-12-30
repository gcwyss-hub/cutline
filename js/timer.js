// Rest timer, sound and keeping the screen on. The timer is an end time, never a count, so a locked phone cannot make it drift.
import { S, saveActive } from './state.js';
import { $, html, paint, mmss, on, icon } from './ui.js';

let audio, lock, rang = null;
export function wakeAudio() {
  if (S.cfg.sound === 'off') return;
  try {
    if ('audioSession' in navigator) navigator.audioSession.type = S.cfg.sound === 'loud' ? 'playback' : 'transient';   // "transient" plays over music without stopping it
    audio ??= new AudioContext(); if (audio.state !== 'running') audio.resume();
  } catch { /* no sound on this device: the colour change still shows */ }
}
function beep() {
  if (!audio || audio.state !== 'running') return;
  for (const [i, hz] of [660, 660, 990].entries()) { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * 0.18; o.frequency.value = hz; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.5, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.16); }
}
export async function keepAwake() {
  if (!S.active || !S.cfg.awake || lock || document.visibilityState !== 'visible') return;
  try { lock = await navigator.wakeLock?.request('screen'); lock?.addEventListener('release', () => { lock = null; }); } catch { lock = null; }   // low power mode can refuse
}
export const letSleep = () => { lock?.release().catch(() => {}); lock = null; };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { keepAwake(); tick(); } });
document.addEventListener('pointerup', () => { if (S.active) keepAwake(); });

export function startRest(sec, name) { if (!sec) return stopRest(); S.active.rest = { ends: Date.now() + sec * 1000, total: sec, name }; rang = null; wakeAudio(); }
export function stopRest() { if (S.active) S.active.rest = null; }
export const restBar = () => S.active?.rest ? html`<div class="rest" id="rest" role="timer" aria-label="Rest timer"><b></b><span class="grow"><small></small></span><button class="round" data-do="rest" data-n="-15" aria-label="15 seconds less">−15</button><button class="round" data-do="rest" data-n="15" aria-label="15 seconds more">+15</button><button class="round" data-do="rest" data-n="skip" aria-label="Skip rest">${icon('x')}</button></div>` : '';
export function tick() {
  const r = S.active?.rest, el = $('#rest'); 
  if (r && el) {
    const left = (r.ends - Date.now()) / 1000, over = left <= 0;
    $('b', el).textContent = mmss(over ? -Math.floor(-left) || 0 : Math.ceil(left));
    $('small', el).textContent = over ? 'Go. Next set' : 'Rest';
    el.style.setProperty('--v', Math.max(0, Math.min(1, left / r.total)));
    if (over && !el.classList.contains('over')) el.classList.add('over');
    if (over && rang !== r.ends) { rang = r.ends; if (left > -2) { el.classList.add('flash'); beep(); } }
  }
  const c = $('#clock'); if (c && S.active) c.textContent = mmss((Date.now() - S.active.start) / 1000);
}
setInterval(tick, 250);
on({ rest: el => { const r = S.active?.rest; if (!r) return; if (el.dataset.n === 'skip') stopRest(); else { r.ends = Math.max(Date.now(), r.ends) + el.dataset.n * 1000; r.total = Math.max(15, r.total + +el.dataset.n); $('#rest').classList.remove('over', 'flash'); } saveActive(); if (!S.active.rest) $('#rest')?.remove(); tick(); } });
