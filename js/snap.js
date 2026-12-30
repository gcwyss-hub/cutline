// Snap a plate and it logs itself. The photo is saved first, so it survives no signal, a locked phone or a closed app.
import { S, day, setDay, refresh, uid, sum, saveSnap, dropSnap, setAi, forgetAi } from './state.js';
import { html, icon, on, run, sheet, ask, toast, $, n, closeAll } from './ui.js';
import { MEALS, nowMeal, food, item, pool, portionText } from './food.js';
import { read, check, explain, connect, spread, handText, LINES } from './ai.js';

export const ready = () => !!S.ai.key && !!S.ai.models?.[S.ai.line];
const snap = id => S.snaps.find(s => s.id === id), entries = (id, k) => (day(k).food ?? []).filter(f => f.pic === id);
const kcal = v => S.cfg.hide.kcal ? '' : `${n(v)} kcal`;
const busy = new Map(); export const reading = id => busy.has(id);                                                                                    // photo id -> the switch that stops it

/* ---------- the camera button ---------- */
// The two file inputs live outside every screen. A screen can redraw while the camera is open, and an input that was redrawn loses the photo.
const picker = lib => { const i = document.createElement('input'); Object.assign(i, { type: 'file', accept: 'image/*', className: 'sr', tabIndex: -1, multiple: lib }); if (!lib) i.setAttribute('capture', 'environment'); i.setAttribute('aria-hidden', 'true'); document.body.append(i);
  i.addEventListener('change', async () => { const files = [...i.files], { meal, k } = i.to; i.value = ''; if (!files.length) return; closeAll(); await take(files, meal, k); }); return i; };
const pickers = { cam: picker(false), lib: picker(true) };
const pick = (kind, meal) => { if (!ready()) return setup(meal == null || meal === '' ? null : +meal); const i = pickers[kind]; i.to = { meal: meal == null || meal === '' ? nowMeal() : +meal, k: S.day }; i.click(); };

async function draw(file, side, square) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }), cut = square ? Math.min(bmp.width, bmp.height) : 0, f = square ? side / cut : Math.min(1, side / Math.max(bmp.width, bmp.height)), cv = document.createElement('canvas');
  cv.width = square ? side : Math.round(bmp.width * f); cv.height = square ? side : Math.round(bmp.height * f);
  const w = bmp.width * f, h = bmp.height * f; cv.getContext('2d').drawImage(bmp, (cv.width - w) / 2, (cv.height - h) / 2, w, h); bmp.close?.(); return cv;
}
const bytes = cv => new Promise((ok, no) => cv.toBlob(b => b ? b.arrayBuffer().then(ok, no) : no(new Error('empty')), 'image/jpeg', 0.86));
// Redrawing makes the picture small enough to send and drops where and when it was taken.
export async function take(files, meal, k = S.day) {
  let s; try { const list = [...files].slice(0, 4); s = { id: uid(), day: k, meal, t: Date.now(), note: '', state: 'wait', tries: 0, thumb: (await draw(list[0], 240, true)).toDataURL('image/jpeg', 0.72), imgs: await Promise.all(list.map(async f => bytes(await draw(f, 1568)))) }; }
  catch { return toast('That photo could not be opened. Try another one'); }
  await saveSnap(s); refresh(); open(s.id); work(s.id); if (files.length > 4) toast('Only the first 4 photos were used');
}

/* ---------- reading ---------- */
const names = () => { const seen = new Set(); return pool().sort((a, b) => (b.log?.length ?? 0) - (a.log?.length ?? 0)).map(f => f.n).filter(x => !seen.has(x) && seen.add(x)).slice(0, 220); };
// What a second reading has to respect: portions already changed, oil already taken off, foods already removed.
const now = s => [entries(s.id, s.day).map(f => `${f.n}, ${n(f.g)} g, ${n(f.k)} kcal${f.cf == null ? '' : `, ${n(f.cf)} g cooking fat`}`).join('; '), s.out?.length ? `Not eaten, leave out: ${s.out.join('; ')}` : ''].filter(Boolean).join('. ');
async function work(id) {
  if (busy.has(id)) return; const stop = new AbortController(); busy.set(id, stop); show(id); refresh();
  const go = async lock => {
    if (lock === null || !snap(id)) return;                                                                // another open copy of the app has it
    const s = snap(id);
    try { const got = await read(s.imgs, { meal: MEALS[s.meal], note: s.note, names: names(), now: now(s) }, stop.signal); if (snap(id)) await keep(id, got); }
    catch (e) { const w = await explain(e), cur = snap(id), why = w.wait && cur && entries(id, cur.day).length ? `${w.say.split('. ')[0]}. What was logged stays. Tap Send to try again.` : w.say; if (cur) await saveSnap({ ...cur, state: entries(id, cur.day).length ? 'done' : w.wait && cur.tries < 9 ? 'wait' : 'fail', tries: cur.tries + 1, why, key: !!w.key }); if (snap(id)?.state === 'wait' && cur.tries < 2) setTimeout(() => { const s = snap(id); if (s?.state === 'wait' && s.tries === cur.tries + 1 && ready() && navigator.onLine !== false) work(id); }, 6e4 * 4 ** cur.tries); if (!view || view.id !== id) toast(why); }
  };
  try { await (navigator.locks ? navigator.locks.request(`cutline-${id}`, { ifAvailable: true }, go) : go()); } finally { busy.delete(id); show(id); refresh(); }
}
// A food the app already knows uses the app's own numbers for that weight, so the same dal is the same dal every day.
// Unless this plate clearly has more fat in it than the app's version does.
const TSP = 4.5;
function entry(i, s, known) {
  const f = known.get(i.saved.toLowerCase()), base = { id: uid(), meal: s.meal, t: s.t, pic: s.id, lo: i.lo, hi: i.hi, said: i.amount, g0: i.g }, a = portionText(i.g, i.amount);
  return f && !(i.cf > (f.f ?? 0) * i.g / 100 + TSP) ? { ...item(f, i.g, 'g'), ...base, a } : { n: i.n, g: i.g, q: i.g, u: 'g', oil: 0, a, k: i.k, p: i.p, c: i.c, f: i.f, fi: i.fi, cf: i.cf, ...base };
}
async function keep(id, got) {
  const s = snap(id), old = entries(id, s.day), had = old.length, d = day(s.day);
  if (got.problem) { await saveSnap({ ...s, state: had ? 'done' : 'fail', why: got.problem, key: false }); return; }
  const known = new Map(pool().map(f => [f.n.toLowerCase(), f])), fresh = got.items.map(i => entry(i, s, known));
  await setDay({ food: [...(d.food ?? []).filter(f => f.pic !== id), ...fresh], pics: { ...d.pics, [id]: s.thumb } }, s.day);
  await saveSnap({ ...s, state: 'done', why: '', question: got.question, answers: got.answers, names: fresh.map(f => f.n) });
  if (!view || view.id !== id) { const t = sum(fresh); toast(`${MEALS[s.meal]} logged: ${[kcal(t.k), `${n(t.p)} g protein`].filter(Boolean).join(', ')}`, () => had ? back(s, old) : undo(id)); }
}
// Undoing a second reading goes back to the first one. Undoing a first reading takes the meal out.
async function back(s, old) { await setDay({ food: [...(day(s.day).food ?? []).filter(f => f.pic !== s.id), ...old] }, s.day); await saveSnap(s); refresh(); }
async function undo(id) { const s = snap(id); if (!s) return; const d = day(s.day), { [id]: gone, ...pics } = d.pics ?? {}; await setDay({ food: (d.food ?? []).filter(f => f.pic !== id), pics }, s.day); await dropSnap(id); refresh(); }
// Photos that were waiting for signal are read when the app opens or the signal comes back. Finished ones are thrown away after two days.
export function catchUp() {
  for (const s of S.snaps) if (s.state === 'done' && s.t < Date.now() - 2 * 864e5 && !busy.has(s.id) && view?.id !== s.id) dropSnap(s.id);
  if (ready() && navigator.onLine !== false) for (const s of S.snaps) if (s.state === 'wait' && s.tries < 10) work(s.id);
}
addEventListener('online', catchUp);

/* ---------- the photo page ---------- */
let view = null;
export const redraw = () => view?.draw();
const show = id => { if (view?.id === id) view.draw(); };
const step = g => g < 40 ? 5 : g < 150 ? 10 : g < 400 ? 25 : 50;
export function open(id) {
  const s0 = snap(id); if (!s0) return;
  const s = sheet(MEALS[s0.meal], '', { cls: 'full snap', closed: () => { view = null; URL.revokeObjectURL(url); } }), url = URL.createObjectURL(new Blob([s0.imgs[0]], { type: 'image/jpeg' })), img = Object.assign(new Image(), { src: url, alt: 'Your photo' });
  let typed = ''; const paint = markup => { const was = $('#snapnote', s.el); if (was) typed = was.value.trim() !== was.defaultValue ? was.value : ''; s.set(markup); $('.plate-photo img', s.el)?.replaceWith(img); const box = $('#snapnote', s.el); if (box && typed && typed.trim() !== box.defaultValue) box.value = typed; };
  view = { id, draw: () => {
    const p = snap(id); if (!p) return s.close(); const list = entries(id, p.day), t = sum(list), reading = busy.has(id), off = reading ? html`disabled` : '', [lo, hi] = spread(list);
    const top = html`<div class="plate-photo ${reading ? 'reading' : ''}"><img alt="">${p.imgs.length > 1 ? html`<span class="tag">${p.imgs.length} photos</span>` : ''}<i></i></div>`;
    if (!list.length) return paint(html`${top}${reading ? html`<div class="center"><h3 role="status">Working out what is on your plate</h3><p class="say">Usually 10 to 30 seconds. You can close this and carry on. It logs itself.</p></div><button class="btn quiet" data-do="snapstop">Stop</button>`
      : html`<div class="center"><h3 role="status">${p.state === 'wait' ? 'Waiting to be read' : 'Not logged yet'}</h3><p class="say">${p.why}</p></div>${p.key ? html`<button class="btn main" data-do="snapsetup">Check the Claude key</button><button class="btn" data-do="snapretry">Try again</button>` : html`<button class="btn main" data-do="snapretry">Try again</button>`}${tell(p, 'Help it with a few words')}<button class="btn quiet bad" data-do="snapdrop">${icon('trash')}Delete this photo</button>`}`);
    paint(html`${top}
      <div class="snap-total"><div><b>${S.cfg.hide.kcal ? n(t.p) : n(t.k)}</b><span>${S.cfg.hide.kcal ? 'g protein' : 'kcal'}</span></div><small role="status">${reading ? 'Reading it again…' : html`Logged to ${MEALS[p.meal].toLowerCase()}${S.cfg.hide.kcal ? '' : html`, ${n(t.p)} g protein`}`}</small>${S.cfg.hide.kcal ? '' : html`<small>A photo cannot show weight or hidden oil. Likely between ${n(Math.round(lo / 10) * 10)} and ${n(Math.round(hi / 10) * 10)}.</small>`}</div>
      ${p.why ? html`<p class="warntext">${p.why}</p>` : ''}
      ${p.question && !reading ? html`<div class="askbox"><b>${p.question}</b><div class="chips wrap">${p.answers.map((a, i) => html`<button class="chip" data-do="snapanswer" data-i="${i}">${a}</button>`)}</div></div>` : ''}
      <div class="list">${list.map(f => html`<div class="amount"><button class="grow" data-do="edititem" data-id="${f.id}" data-k="${p.day}" ${off}><b>${f.n}</b><small>${[f.a, kcal(f.k), `${n(f.p)} g protein`].filter(Boolean).join(', ')}</small></button><button class="round" data-do="snapless" data-id="${f.id}" aria-label="Less ${f.n}" ${off}>${icon('minus')}</button><button class="round" data-do="snapmore" data-id="${f.id}" aria-label="More ${f.n}" ${off}>${icon('plus')}</button></div>`)}</div>
      ${reading ? '' : fat(list)}${tell(p, 'Something wrong? Tell it')}
      <div class="chips wrap">${MEALS.map((m, i) => html`<button class="chip" data-do="snapmeal" data-m="${i}" aria-pressed="${p.meal === i}">${m}</button>`)}</div>
      <button class="btn main" data-do="close">Done</button><button class="btn quiet bad" data-do="snapdrop">${icon('trash')}Take it out of my log</button>`);
  } };
  view.draw();
  s.el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'snapnote') { e.target.blur(); run('snaptell'); } });
}
const tell = (p, label) => html`<div class="tell"><label class="field"><span>${label}</span><input id="snapnote" value="${p.note}" maxlength="200" autocomplete="off" enterkeyhint="send" placeholder="2 rotis, cooked in ghee, ate half"></label><button class="btn slim" data-do="snaptell" ${busy.has(p.id) ? html`disabled` : ''}>Send</button></div>`;
// The oil in a curry is the biggest thing a photo hides, so the guess is shown and can be changed a teaspoon at a time.
const fat = list => { const g = list.reduce((t, f) => t + (f.cf ?? 0), 0); return list.some(f => f.cf != null) ? html`<div class="amount hidden-fat"><span class="grow"><b>Oil, ghee or butter</b><small>${g < 1 ? 'None counted' : `${n(g)} g counted${S.cfg.hide.kcal ? '' : `, ${n(g * 9)} kcal`}. This is a guess`}</small></span><button class="round" data-do="snapdry" aria-label="Less oil" ${g < 1 ? html`disabled` : ''}>${icon('minus')}</button><button class="round" data-do="snapoily" aria-label="More oil">${icon('plus')}</button></div>` : ''; };
const oil = way => () => { const p = snap(view.id), list = entries(p.id, p.day).filter(f => f.cf != null), f = list.reduce((a, b) => (b.cf > a.cf || (b.cf === a.cf && b.k > a.k) ? b : a)), d = way < 0 ? -Math.min(TSP, f.cf) : TSP; patch(f.id, x => ({ ...x, cf: x.cf + d, f: x.f + d, k: x.k + d * 9 })); };
const patch = (id, f) => { const p = snap(view.id); setDay({ food: day(p.day).food.map(x => x.id === id ? f(x) : x) }, p.day); refresh(); view.draw(); };
const nudge = way => el => patch(el.dataset.id, f => { const g = Math.max(Math.min(5, f.g), f.g + way * step(way < 0 ? f.g - 1 : f.g)), r = g / f.g; return { ...f, g, q: g, u: 'g', oil: 0, a: `${n(g)} g`, k: f.k * r, p: f.p * r, c: f.c * r, f: f.f * r, fi: f.fi == null ? null : f.fi * r, ...(f.cf == null ? {} : { cf: f.cf * r }), lo: 0.9, hi: 1.1 }; });
const again = async note => { const p = snap(view.id); if (busy.has(p.id)) return; if (!ready()) return setup();
  const left = entries(p.id, p.day).map(f => f.n), out = left.length ? [...new Set([...(p.out ?? []), ...(p.names ?? [])])].filter(x => !left.includes(x)) : []; $('#toast').replaceChildren();
  await saveSnap({ ...p, out, note: note.slice(0, 400), state: entries(p.id, p.day).length ? 'done' : 'wait', tries: 0, why: '', key: false, question: '', answers: [] }); work(p.id); };
on({
  snap: el => pick('cam', el?.dataset?.m), snaplib: el => pick('lib', el?.dataset?.m),
  snapopen: el => open(el.dataset.id), snapless: nudge(-1), snapmore: nudge(1), snapdry: oil(-1), snapoily: oil(1), snapstop: () => busy.get(view?.id)?.abort(), snapretry: () => again($('#snapnote').value.trim()),
  snaptell: () => { const v = $('#snapnote').value.trim(); if (!v) return $('#snapnote').focus(); again(v); }, snapanswer: el => { const p = snap(view.id); if (!p.question) return; const box = $('#snapnote'), said = box.value.trim(); box.value = box.defaultValue = said; again([said, `${p.question} ${p.answers[+el.dataset.i]}`].filter(Boolean).join('. ')); },
  snapmeal: async el => { const p = snap(view.id), meal = +el.dataset.m; await saveSnap({ ...p, meal }); if (entries(p.id, p.day).length) await setDay({ food: day(p.day).food.map(f => f.pic === p.id ? { ...f, meal } : f) }, p.day); refresh(); view.draw(); },
  snapdrop: async () => { const p = snap(view.id), gone = entries(p.id, p.day), pic = day(p.day).pics?.[p.id]; busy.get(p.id)?.abort(); await undo(p.id); view?.draw(); toast('Taken out', async () => { await saveSnap(p); if (gone.length) await setDay({ food: [...(day(p.day).food ?? []), ...gone], pics: { ...day(p.day).pics, [p.id]: pic } }, p.day); refresh(); }); },
});

/* ---------- in the food diary ---------- */
export const waiting = (k, meal) => S.snaps.filter(s => s.day === k && s.meal === meal && !entries(s.id, k).length && s.state !== 'done').map(s => html`<button class="row" data-do="snapopen" data-id="${s.id}"><img class="thumb ${busy.has(s.id) ? 'reading' : ''}" src="${s.thumb}" alt=""><span class="grow">${busy.has(s.id) ? 'Reading your photo' : s.state === 'wait' ? 'Photo waiting to be read' : 'Photo not logged yet'}<small>${busy.has(s.id) ? 'It logs itself in a moment' : s.why || 'Tap to read it now'}</small></span></button>`);
export const strip = (k, meal) => { const ids = [...new Set((day(k).food ?? []).filter(f => f.meal === meal && f.pic).map(f => f.pic))].filter(id => day(k).pics?.[id]); return ids.length ? html`<div class="thumbs">${ids.map(id => snap(id) ? html`<button data-do="snapopen" data-id="${id}" aria-label="Open this photo"><img class="thumb" src="${day(k).pics[id]}" alt=""></button>` : html`<img class="thumb" src="${day(k).pics[id]}" alt="Photo of this meal">`)}</div>` : ''; };

/* ---------- connecting Claude ---------- */
let page = null, hand = null;                                                                               // hand: the meal whose plus was tapped, for logging by hand
const KEYS = 'https://platform.claude.com/keys/api-keys', LIMITS = 'https://platform.claude.com/spending/spend-limits';
const link = (u, t) => html`<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
const body = () => S.ai.key ? html`<p class="say">Connected. Take a photo of your food and it is logged for you.</p>
    <div class="list">${Object.entries(LINES).filter(([l]) => S.ai.models?.[l]).map(([l, [t, cost]]) => html`<button class="row" data-do="aline" data-l="${l}" aria-pressed="${S.ai.line === l}"><span class="grow">${t}<small>${S.ai.models[l].name}, ${cost}</small></span>${S.ai.line === l ? icon('check') : ''}</button>`)}</div><small>Costs are rough guesses. ${link('https://platform.claude.com/spending/cost', 'See what you really spent')}.</small>
    ${privacy()}<button class="btn quiet bad" data-do="aioff">Remove my key from this phone</button>`
  : html`<p class="say">Take a photo and Claude works out the food, the portions, the calories and the protein, then logs it. This app has no server, so it uses your own Claude key.</p><p class="say">Expect a good guess, not a measurement. Against weighed meals, photo guesses miss by about a quarter on average, and protein often reads low. Fixing a portion takes one tap.</p>
    <ol class="steps"><li><span>Open the ${link(KEYS, 'Claude Console')} and sign in. It is separate from the Claude app, with its own credit. Max, Ultra and Team plans include some, which you claim on claude.ai under Settings, Billing.</span></li><li><span>Create a key just for this app, in a workspace of its own, and give that workspace a small ${link(LIMITS, 'monthly limit')}, such as $5.</span></li><li><span>Paste the key here.</span></li></ol>
    <label class="field"><span>Claude key</span><input id="aikey" class="hush" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="sk-ant-" enterkeyhint="done"></label><p class="warntext" id="aisay" role="status"></p><button class="btn main" data-do="aion">Connect</button>
    ${privacy()}<div class="askbox"><b>No key? Use the Claude app by hand</b><small>Slower, but it works with the app you already have.</small><button class="btn slim" data-do="byhand">Show me how</button></div>`;
const privacy = () => html`<div class="note"><b>What leaves your phone</b><p class="say">Only when you take a food photo: the photo, your note, what you corrected, and the names of foods in this app. They go straight to Anthropic, which keeps them for up to 30 days. Your weight, workouts and progress photos are never sent.</p><p class="say">The key is stored on this phone and left out of backups. Other pages on the same github.io address could read it, which is why it should have a small limit.</p></div>`;
export function setup(meal = null) { hand = meal; page = sheet('Photo tracking', body(), { cls: 'full', closed: () => { page = null; } }); }
on({
  snapsetup: () => setup(), aline: async el => { await setAi({ line: el.dataset.l }); page?.set(body()); }, aioff: async () => { if (await ask('Remove the key?', 'Photo tracking stops until you add one again. To cancel the key itself, delete it in the Claude Console.', 'Remove it', { danger: true })) { await forgetAi(); page?.set(body()); refresh(); } },
  aion: async el => {
    const input = $('#aikey'), key = input.value.trim(), say = t => { const o = $('#aisay'); if (o) o.textContent = t; };
    if (!/^sk-ant-\S{20,}$/.test(key)) return say('A Claude key starts with sk-ant- and is quite long. Copy all of it.'); if (key.startsWith('sk-ant-admin')) return say('That is an admin key, which can manage your whole account. Make a normal API key instead.');
    el.disabled = true; say('Checking the key…');
    try { await connect(key); page?.set(body()); refresh(); toast('Photo tracking is on'); catchUp(); } catch (e) { say((await explain(e)).say); el.disabled = false; }
  },
  byhand: () => {
    const meal = hand ?? nowMeal(), k = S.day, about = () => ({ meal: MEALS[meal], note: '', names: names() });
    const s = sheet('With the Claude app', html`<ol class="steps"><li><span>Copy the question.</span></li></ol><button class="btn" data-do="hcopy">${icon('copy')}Copy the question</button><ol class="steps" start="2"><li><span>In the Claude app, add your photo, paste, and send.</span></li><li><span>Copy the answer and come back here.</span></li></ol><button class="btn main" data-do="hpaste">Paste the answer</button><p class="warntext" id="hsay" role="status"></p>`, { cls: 'full' });
    on({ hcopy: async () => { try { await navigator.clipboard.writeText(handText(about())); toast('Copied. Now open the Claude app'); } catch { toast('Copying was blocked. Try again'); } },
      hpaste: async () => { const say = t => { const o = $('#hsay', s.el); if (o) o.textContent = t; }; let t; try { t = await navigator.clipboard.readText(); } catch { return say('Pasting was blocked. Tap Paste when your iPhone asks.'); }
        try { const got = check(t); if (got.problem) return say(got.problem); const x = { id: uid(), meal, t: Date.now() }, known = new Map(pool().map(f => [f.n.toLowerCase(), f])), fresh = got.items.map(i => { const { pic, ...e } = entry(i, x, known); return e; }); await setDay({ food: [...(day(k).food ?? []), ...fresh] }, k); closeAll(); refresh(); toast(`${fresh.length === 1 ? '1 food' : `${fresh.length} foods`} logged to ${MEALS[meal].toLowerCase()}`, () => { const ids = new Set(fresh.map(f => f.id)); setDay({ food: day(k).food.filter(f => !ids.has(f.id)) }, k); refresh(); }); } catch { say('That does not look like the answer. Copy the whole reply from Claude and try again.'); } } });
  },
});
