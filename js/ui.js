// Small tools every screen uses: safe HTML, taps, sheets, the number pad, icons.
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const fmt = v => v == null || v === false || v === true ? '' : Array.isArray(v) ? v.map(fmt).join('') : v instanceof Safe ? v.s : String(v).replace(/[&<>"']/g, c => ESC[c]);
// Everything put into html`` is escaped unless it came from html`` itself. Food names from the internet land here.
// A true or false right after =" is an attribute such as aria-pressed, so it is written out; anywhere else it prints nothing.
export const html = (parts, ...v) => new Safe(parts.reduce((out, p, i) => out + p + (i < v.length ? typeof v[i] === 'boolean' && p.endsWith('="') ? v[i] : fmt(v[i]) : ''), ''));
export const raw = s => new Safe(s);
export const paint = (el, markup) => { el.innerHTML = String(markup); };
export const $ = (q, el = document) => el.querySelector(q);
export const $$ = (q, el = document) => [...el.querySelectorAll(q)];

export const n = (v, p = 0) => v == null || Number.isNaN(v) ? '–' : Number(v).toLocaleString('en', { maximumFractionDigits: p, minimumFractionDigits: 0 });
export const n1 = v => v == null ? '–' : Number(v).toFixed(1);
export const signed = (v, p = 1) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(p)}`;
export const mmss = s => `${s < 0 ? '+' : ''}${Math.floor(Math.abs(s) / 60)}:${String(Math.floor(Math.abs(s) % 60)).padStart(2, '0')}`;
export const nice = (k, o = { weekday: 'short', day: 'numeric', month: 'short' }) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12).toLocaleDateString('en-GB', o); };

const P = {
  cup: '<path d="M5 8h11v6a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 9h1.500a2.500 2.500 0 0 1 0 5H16M8 3v2M12 3v2"/>', glass: '<path d="M6 8h12l-1.500 12h-9zM12 8l2-5h3M7 13h10"/>', apple: '<path d="M12 8c-2-2-7-1.500-7 4 0 4 2.500 8 5 8 1 0 1.200-.5 2-.5s1 .5 2 .5c2.500 0 5-4 5-8 0-5.500-5-6-7-4zM12 8c0-2 1-4 3-5"/>', leaf: '<path d="M5 19c0-9 5-14 15-14 0 10-5 14-11 14-2 0-3-1-4-2M5 19c2-5 5-8 10-10"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>', cal: '<path d="M4 6h16v14H4zM4 11h16M8 3v4M16 3v4"/>', bulb: '<path d="M9 17c0-3-3-4-3-8a6 6 0 0 1 12 0c0 4-3 5-3 8zM10 20.500h4"/>',
  bar: '<path d="M2 12h20M6 6v12M9 8v8M15 8v8M18 6v12"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', food: '<path d="M4 11h16a8 8 0 0 1-16 0ZM8 3v4M12 3v4M16 3v4M9 20h6"/>',
  chart: '<path d="M4 4v16h16M8 14l4-4 3 3 5-6"/>', home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M18.4 5.6l-2.2 2.2M7.8 16.2l-2.2 2.2"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>', left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>', down: '<path d="M5 9l7 7 7-7"/>', up: '<path d="M5 15l7-7 7 7"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', dots: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>',
  clock: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/>', note: '<path d="M5 4h14v11l-5 5H5zM14 20v-5h5M9 9h6M9 13h3"/>', swap: '<path d="M4 8h14l-4-4M20 16H6l4 4"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
  star: '<path d="M12 4l2.5 5.2 5.7.8-4.1 4 1 5.7L12 17l-5.1 2.7 1-5.7-4.1-4 5.7-.8z"/>', scan: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 8v8M11 8v8M14 8v8M16.5 8v8"/>', search: '<circle cx="11" cy="11" r="6"/><path d="M15.5 15.5L20 20"/>', copy: '<path d="M9 9h11v11H9zM15 9V4H4v11h5"/>',
  photo: '<rect x="4" y="5" width="16" height="14" rx="3"/><path d="M4 16l4.500-4.500 4 4 2.500-2.500L20 17M15.500 9.500h.01"/>', camera: '<path d="M4 8h4l2-3h4l2 3h4v11H4z"/><circle cx="12" cy="13" r="3.5"/>', share: '<path d="M12 15V4M8 8l4-4 4 4M6 12v8h12v-8"/>', water: '<path d="M12 3c4 5 6 7.5 6 11a6 6 0 0 1-12 0c0-3.500 2-6 6-11z"/>', moon: '<path d="M19 14.500A8 8 0 0 1 9.500 5a7.500 7.500 0 1 0 9.500 9.500z"/>', shoe: '<path d="M3 17V8l4 1 5 4 7 1.500c1.500.5 2 1.500 2 2.500zM3 17v2h18v-2M9 11l1.500-1.500M12 13l1.500-1.500"/>', scale: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9a6 6 0 0 1 8 0l-2 3h-4z"/>',
  pill: '<path d="M7 17a4.200 4.200 0 0 1 0-6l4-4a4.200 4.200 0 0 1 6 6l-4 4a4.200 4.200 0 0 1-6 0zM9 9l6 6"/>', edit: '<path d="M5 19l1-4L16 5l3 3L9 18zM14 7l3 3"/>', undo: '<path d="M4 9h10a5 5 0 0 1 0 10H9M4 9l4-4M4 9l4 4"/>', info: '<circle cx="12" cy="12" r="8"/><path d="M12 11v5M12 8h.01"/>', warn: '<path d="M12 4l9 16H3zM12 10v4M12 17h.01"/>', trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4c0 3 1.500 4.500 4 4.500M16 6h4c0 3-1.500 4.500-4 4.500M12 13v4M8 20h8M10 17h4"/>', flag: '<path d="M6 21V4h11l-2 4 2 4H6"/>', phone: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>', run: '<circle cx="14" cy="5" r="1.800"/><path d="M8 11l3-2.500 3 2v3.500l3 3M11 14l-2 3-4 .5M14 10.500l3 1.500 2-1"/>', del: '<path d="M9 6h11v12H9l-6-6zM12 10l4 4M16 10l-4 4"/>', heart: '<path d="M12 20S4 15 4 9.500A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 8 2.500C20 15 12 20 12 20z"/>',
};
export const icon = (name, cls = '') => raw(`<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[name] ?? ''}</svg>`);

/* ---------- taps ---------- */
const acts = {};
export const on = map => Object.assign(acts, map);
export const run = (name, el, ev) => acts[name]?.(el, ev);
for (const [type, key] of [['click', 'do'], ['change', 'change'], ['input', 'input']]) document.addEventListener(type, ev => {
  const el = ev.target.closest?.(`[data-${key}]`); if (el && !el.disabled) acts[el.dataset[key]]?.(el, ev);
});

/* ---------- toast ---------- */
let gone;
export function toast(text, undo, ms = undo ? 6000 : 2800) {
  const t = $('#toast'); clearTimeout(gone);
  paint(t, html`<div class="toast"><span>${text}</span>${undo ? html`<button data-do="undo">Undo</button>` : ''}</div>`);
  on({ undo: () => { undo?.(); paint(t, ''); } });
  const top = [...document.querySelectorAll('dialog[open]')].at(-1); (top ?? document.body).append(t);        // a toast behind a sheet is a toast nobody sees
  gone = setTimeout(() => paint(t, ''), ms);
}

/* ---------- sheets ---------- */
export function sheet(title, body, { cls = '', closed } = {}) {
  const el = document.createElement('dialog'), box = document.createElement('div'); box.className = 'sheet-in'; el.append(box); el.className = `sheet ${cls}`;   // only the box is redrawn, so a message beside it survives
  el.setAttribute('aria-label', title);
  const set = (b, t = title) => {
    const at = el.contains(document.activeElement) && document.activeElement, key = at && Object.entries(at.dataset).map(([k, v]) => `[data-${k}="${CSS.escape(v)}"]`).join('');
    const y = $('.sheet-body', el)?.scrollTop ?? 0, xs = $$('.chips', box).map(c => c.scrollLeft);
    paint(box, html`<header><h2>${t}</h2><button class="round" data-do="close" aria-label="Close">${icon('x')}</button></header><div class="sheet-body">${b}</div>`);
    $('.sheet-body', el).scrollTop = y; $$('.chips', box).forEach((c, i) => { if (xs[i]) c.scrollLeft = xs[i]; });
    if (at) (key && $(key, el) || el).focus({ preventScroll: true });                                         // redrawing keeps the keyboard where it was
  };
  set(body); el.tabIndex = -1; document.body.append(el); el.showModal(); el.focus({ preventScroll: true });
  el.addEventListener('click', e => { if (e.target === el) el.close(); });
  el.addEventListener('close', () => { if (el.contains($('#toast'))) document.body.append($('#toast')); el.remove(); closed?.(); });
  return { el, set, close: () => el.close() };
}
on({ close: el => el.closest('dialog')?.close() });
export const closeAll = () => document.querySelectorAll('dialog[open]').forEach(d => d.close());
export const ask = (title, text, yes, { danger = false, no = 'Cancel' } = {}) => new Promise(ok => {
  let said = false;
  const s = sheet(title, html`<p class="say">${text}</p><div class="stack"><button class="btn ${danger ? 'danger' : 'main'}" data-do="yes">${yes}</button><button class="btn" data-do="close">${no}</button></div>`, { closed: () => ok(said) });
  on({ yes: () => { said = true; s.close(); } });
});
export const menu = (title, items) => { const s = sheet(title, html`<div class="list">${items.filter(Boolean).map((it, i) => html`<button class="row ${it.danger ? 'bad' : ''}" data-do="menu" data-i="${i}">${icon(it.icon)}<span class="grow">${it.text}${it.sub ? html`<small>${it.sub}</small>` : ''}</span></button>`)}</div>`); on({ menu: el => { s.close(); items.filter(Boolean)[+el.dataset.i].go(); } }); };

/* ---------- number pad ----------
   The iPhone keyboard covers half the screen and can leave the page the wrong size, so numbers use this instead. */
export function press(p, key) {
  const dec = p.dec ?? 1;
  if (key === 'del') { p.str = p.fresh ? '' : p.str.slice(0, -1); p.fresh = false; return p; }
  if (key === 'up' || key === 'less') { if (p.blank && !p.str) return p; const v = (parseFloat(p.str) || 0) + (key === 'up' ? 1 : -1) * (p.step ?? 1); p.str = String(Math.max(p.min ?? 0, +v.toFixed(3))); p.fresh = true; return p; }
  let s = p.fresh ? '' : p.str; p.fresh = false;
  if (key === '.') { if (dec && !s.includes('.')) s = (s || '0') + '.'; } else if (!(s.includes('.') && s.split('.')[1].length >= dec) && s.replace('.', '').length < 6) s = s === '0' ? key : s + key;
  p.str = s; return p;
}
export const padValue = p => p.str === '' ? null : parseFloat(p.str);
export const keys = (go, label, dec = true, act = 'key') => html`<div class="keys">${['1', '2', '3', 'less', '4', '5', '6', 'up', '7', '8', '9', 'del', '.', '0', 'go'].map(k =>
  k === 'go' ? html`<button class="key go" data-do="${go}">${label}</button>` : html`<button class="key ${'less up del'.includes(k) && k.length > 1 ? 'soft' : ''}" data-do="${act}" data-k="${k}" ${k === '.' && !dec ? raw('disabled') : ''} aria-label="${{ less: 'Less', up: 'More', del: 'Delete', '.': 'Point' }[k] ?? k}">${k === 'less' ? icon('minus') : k === 'up' ? icon('plus') : k === 'del' ? icon('del') : k === '.' && !dec ? '' : k}</button>`)}</div>`;
export function askNumber({ title, value, unit = '', step = 1, dec = 1, min = 0, max = 99999, hint = '', save = 'Save', clear, blank, onsave }) {
  const p = { str: value == null || blank ? '' : String(+(+value).toFixed(dec)), fresh: true, step, dec, min, blank };
  const body = () => html`<div class="padview" aria-live="polite"><b class="${p.fresh && p.str ? 'fresh' : ''}">${p.str || '0'}</b><span>${unit}</span></div><p class="padhint">${hint}</p>${keys('padsave', save, dec > 0)}${clear && value != null ? html`<button class="btn quiet" data-do="padclear">${clear}</button>` : ''}`;
  const s = sheet(title, body(), { cls: 'pad' });
  const draw = () => { const v = $('.padview', s.el); paint(v, html`<b class="${p.fresh && p.str ? 'fresh' : ''}">${p.str || '0'}</b><span>${unit}</span>`); };
  const done = () => { const v = padValue(p); if (v == null) return s.close(); if (v < min || v > max) { paint($('.padhint', s.el), html`<span class="warntext">Enter a number from ${n(min, 1)} to ${n(max, 1)}</span>`); return; } s.close(); onsave(v); };
  on({ key: el => { press(p, el.dataset.k); draw(); }, padsave: done, padclear: () => { s.close(); onsave(null); } });
  s.el.addEventListener('keydown', e => { if (/^[0-9.]$/.test(e.key)) press(p, e.key); else if (e.key === ',') press(p, '.'); else if (e.key === 'Backspace') press(p, 'del'); else if (e.key === 'Enter') { e.preventDefault(); return done(); } else return; draw(); });
}
export const askText = ({ title, value = '', label, area = false, save = 'Save', max = 400, onsave }) => {
  const s = sheet(title, html`<label class="field"><span>${label}</span>${area ? html`<textarea id="asktext" rows="4" maxlength="${max}">${value}</textarea>` : html`<input id="asktext" value="${value}" maxlength="${max}" autocomplete="off" enterkeyhint="done">`}</label><button class="btn main" data-do="textsave">${save}</button>`, { cls: 'top' });
  const go = () => { const v = $('#asktext', s.el).value.trim(); s.close(); onsave(v); };
  on({ textsave: go }); if (!area) $('#asktext', s.el).addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  $('#asktext', s.el).focus();
};

// Hands a file to the iPhone share sheet ("Save to Files"). A plain download link can trap a home-screen app.
export async function giveFile(name, text, type) {
  const file = new File([text], name, { type });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); return true;
}
