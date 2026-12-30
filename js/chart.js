// Charts as inline SVG. Drag a finger across one to read any day; every chart also has its numbers as a table.
import { html, raw, paint, $ } from './ui.js';
import { diffDays, addDays } from './calc.js';
import { nice } from './ui.js';

const kept = new Map(); let seq = 0;
const W = () => Math.min(620, innerWidth) - 64;
export function ticks(lo, hi, want = 4) {
  const span = hi - lo || 1, mag = 10 ** Math.floor(Math.log10(span / want)), step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => span / s <= want) ?? 10 * mag, out = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(6));
  return out;
}
// lines: [{ name, color, points: [{ day, v }], dots, thin }]   ref: { name, v }   band: [{ day, lo, hi }]
export function timeChart({ from, to, lines = [], cols, ref, band, height = 190, fmt = v => String(v), span = 0, zero = false, label }) {
  const id = `c${++seq}`, w = W(), pad = { l: 4, r: 44, t: 12, b: 22 }, n = Math.max(1, diffDays(from, to));
  const all = [...lines.flatMap(l => l.points.map(p => p.v)), ...(cols?.points.map(p => p.v) ?? []), ...(ref ? [ref.v] : []), ...(band?.flatMap(b => [b.lo, b.hi]) ?? [])];
  if (!all.length) return '';
  let lo = zero ? 0 : Math.min(...all), hi = Math.max(...all);
  if (!zero) { const extra = Math.max((hi - lo) * 0.12, (span - (hi - lo)) / 2, 0.1); lo -= extra; hi += extra; } else hi *= 1.1;
  const slot = (w - pad.l - pad.r) / (cols ? n + 1 : n), x = d => pad.l + (cols ? slot / 2 : 0) + diffDays(from, d) * slot, y = v => pad.t + (hi - v) / (hi - lo) * (height - pad.t - pad.b);
  const path = pts => pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.day).toFixed(1)} ${y(p.v).toFixed(1)}`).join('');
  let s = ticks(lo, hi).map(t => `<line class="grid" x1="${pad.l}" x2="${w - pad.r}" y1="${y(t)}" y2="${y(t)}"/><text class="tick" x="${w - pad.r + 8}" y="${y(t) + 4}">${fmt(t)}</text>`).join('');
  if (band?.length > 1) s += `<path class="band" d="${path(band.map(b => ({ day: b.day, v: b.hi })))}${path([...band].reverse().map(b => ({ day: b.day, v: b.lo }))).replace('M', 'L')}Z"/>`;
  if (cols) { const bw = Math.min(24, Math.max(2, slot - 2)), r = Math.min(4, bw / 2); for (const p of cols.points) if (p.v > 0) { const X = x(p.day) - bw / 2, Y = y(p.v), H = y(0) - Y, R = Math.min(r, H); s += `<path fill="${cols.color}" d="M${X} ${Y + H}V${Y + R}Q${X} ${Y} ${X + R} ${Y}H${X + bw - R}Q${X + bw} ${Y} ${X + bw} ${Y + R}V${Y + H}Z"/>`; } }
  if (ref) s += `<line class="ref" x1="${pad.l}" x2="${w - pad.r}" y1="${y(ref.v)}" y2="${y(ref.v)}"/><text class="reflabel" x="${pad.l + 2}" y="${y(ref.v) - 5}">${ref.name}</text>`;
  for (const l of lines) s += (l.dots ? l.points.map(p => `<circle cx="${x(p.day).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="3" fill="${l.color}"/>`).join('') : `<path fill="none" stroke="${l.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" d="${path(l.points)}"/>`)
    + (!l.dots && l.points.length ? `<circle cx="${x(l.points.at(-1).day)}" cy="${y(l.points.at(-1).v)}" r="4.5" fill="${l.color}" stroke="var(--card)" stroke-width="2"/>` : '');
  const marks = n <= 1 ? [from] : [from, addDays(from, Math.round(n / 2)), to];
  s += marks.map((d, i) => `<text class="tick" y="${height - 5}" x="${x(d)}" text-anchor="${i === 0 ? 'start' : i === marks.length - 1 && marks.length > 1 ? 'end' : 'middle'}">${nice(d, { day: 'numeric', month: 'short' })}</text>`).join('');
  const series = [...lines, ...(cols ? [cols] : [])], days = [...new Set(series.flatMap(l => l.points.map(p => p.day)))].sort();
  const rows = days.map(d => ({ day: d, x: x(d), vals: series.map(l => ({ name: l.name, color: l.color, v: l.points.find(p => p.day === d)?.v })).filter(v => v.v != null).map(v => ({ ...v, v: fmt(v.v) })) }));
  kept.set(id, { rows, h: height, b: pad.b, w }); if (kept.size > 60) kept.delete(kept.keys().next().value);
  return html`<div class="chart" data-chart="${id}" tabindex="0" role="img" aria-label="${label}">
    ${lines.length + (cols ? 1 : 0) > 1 ? html`<div class="legend">${series.map(l => html`<span><i class="${l.dots ? 'dot' : 'dash'}" style="background:${l.color}"></i>${l.name}</span>`)}${band ? html`<span><i class="box"></i>Plan</span>` : ''}</div>` : ''}
    <svg viewBox="0 0 ${w} ${height}" width="100%" height="${height}" aria-hidden="true">${raw(s)}<line class="cross" y1="${pad.t}" y2="${height - pad.b}" hidden/></svg><div class="tip" hidden></div></div>
    <details class="numbers"><summary>Show the numbers</summary><div class="scroll"><table><thead><tr><th>Day</th>${series.map(l => html`<th>${l.name}</th>`)}</tr></thead><tbody>${[...rows].reverse().map(r => html`<tr><td>${nice(r.day)}</td>${series.map(l => html`<td>${r.vals.find(v => v.name === l.name)?.v ?? '–'}</td>`)}</tr>`)}</tbody></table>${ref ? html`<p class="say">${ref.name}</p>` : ''}</div></details>`;
}
function show(el, i) {
  const c = kept.get(el.dataset.chart), r = c?.rows[i]; if (!r) return;
  el.dataset.at = i; const line = $('.cross', el), tip = $('.tip', el), scale = $('svg', el).getBoundingClientRect().width / c.w;
  line.removeAttribute('hidden'); line.setAttribute('x1', r.x); line.setAttribute('x2', r.x); tip.hidden = false;
  paint(tip, html`<small>${nice(r.day)}</small>${r.vals.map(v => html`<span><i style="background:${v.color}"></i><b>${v.v}</b> ${v.name}</span>`)}`);
  const w = tip.offsetWidth; tip.style.left = `${Math.max(0, Math.min(el.clientWidth - w, r.x * scale - w / 2))}px`;
}
const hide = el => { $('.cross', el)?.setAttribute('hidden', ''); const t = $('.tip', el); if (t) t.hidden = true; };
const near = (el, px) => { const c = kept.get(el.dataset.chart); if (!c?.rows.length) return -1; const b = $('svg', el).getBoundingClientRect(), at = (px - b.left) / b.width * c.w; return c.rows.reduce((best, r, i) => Math.abs(r.x - at) < Math.abs(c.rows[best].x - at) ? i : best, 0); };
for (const t of ['pointerdown', 'pointermove']) document.addEventListener(t, e => { const el = e.target.closest?.('.chart'); document.querySelectorAll('.chart').forEach(c => { if (c !== el) hide(c); }); if (el) show(el, near(el, e.clientX)); });
document.addEventListener('keydown', e => { const el = e.target.closest?.('.chart'); if (!el || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return; e.preventDefault(); const c = kept.get(el.dataset.chart), at = el.dataset.at == null ? c.rows.length : +el.dataset.at; show(el, Math.max(0, Math.min(c.rows.length - 1, at + (e.key === 'ArrowRight' ? 1 : -1)))); });
document.addEventListener('focusout', e => { const el = e.target.closest?.('.chart'); if (el) hide(el); });

export const spark = (vals, color = 'var(--ink)') => { if (vals.length < 2) return ''; const lo = Math.min(...vals), hi = Math.max(...vals), y = v => 24 - (hi === lo ? 10 : (v - lo) / (hi - lo) * 20), x = i => 3 + i / (vals.length - 1) * 74; return raw(`<svg class="spark" viewBox="0 0 80 28" width="80" height="28" aria-hidden="true"><path fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" d="${vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')}"/><circle cx="${x(vals.length - 1)}" cy="${y(vals.at(-1))}" r="3" fill="${color}"/></svg>`); };
