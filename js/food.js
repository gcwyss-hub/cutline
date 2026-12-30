import { S, day, setDay, eaten, sum, NUT, saveFood, dropFood, uid, refresh, logged } from './state.js';
import { dayKey, addDays, round, clamp } from './calc.js';
import { html, icon, on, run, sheet, menu, askNumber, askText, toast, $, paint, n, nice, press, padValue, keys, closeAll } from './ui.js';
import { FOODS } from './foods.js';
import { waiting, strip, redraw, reading } from './snap.js';
import { ideaRows, mealRow, planned, redrawMeals } from './meals.js';
import { MANY, unitFor } from './menu.js';

export const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
export const nowMeal = () => { const h = new Date().getHours(); return h < 11 ? 0 : h < 16 ? 1 : h < 18 ? 3 : h < 23 ? 2 : 3; };
const BASE = new Map(FOODS.map(f => [f.id, f]));
export const food = id => { const u = S.foods.get(id), b = BASE.get(id); return b ? { ...b, fav: u?.fav, log: u?.log } : u; };
export const kcalText = v => S.cfg.hide.kcal ? '' : `${n(v)} kcal`;
const per = (f, g) => Object.fromEntries(NUT.map(k => [k, f[k] == null ? null : f[k] * g / 100]));
const HOMEMADE = /curry|masala|sabzi|dal|saag|gobi|paneer|bhurji|biryani|josh|rajma|chole/i;

/* ---------- adding and changing ---------- */
export function addItems(items, meal, k = S.day) {
  const fresh = items.map(({ pic, ...i }) => ({ ...i, id: uid(), meal, t: Date.now() })); setDay({ food: [...(day(k).food ?? []), ...fresh] }, k); refresh();
  toast(`${fresh.length === 1 ? fresh[0].n : `${fresh.length} foods`} added to ${MEALS[meal].toLowerCase()}`, () => { const ids = new Set(fresh.map(f => f.id)); setDay({ food: day(k).food.filter(f => !ids.has(f.id)) }, k); refresh(); A.draw?.(); redrawMeals(); });
}
const amount = (f, q, u) => f.s === '1 serving' && u === 's' ? `${n(q, 2)} serving${q === 1 ? '' : 's'}` : u === 'g' ? `${n(q, 1)} g` : q !== 1 && MANY.test(f.s.slice(2)) && f.s.startsWith('1 ') ? `${n(q, 2)} ${unitFor(f.s.slice(2), q)}` : /^\d/.test(f.s) ? (q === 1 ? f.s : `${n(q, 2)} × ${f.s}`) : `${n(q, 2)} ${f.s}`;
export const portionText = (g, words) => words && !/^\d+\s*(g|ml)$/i.test(words) ? `${words}, about ${n(g)} g` : `about ${n(g)} g`;
export const item = (f, q, u, oil = 0) => { const g = u === 'g' ? q : q * f.g, m = per(f, g); m.k += oil * 40; m.f = (m.f ?? 0) + oil * 4.5; return { n: f.n, from: f.id, g, q, u, oil, a: amount(f, q, u) + (oil ? ` + ${oil} tsp oil` : ''), ...m }; };
// The food behind something already logged, with the numbers it was logged with. So opening and saving it changes nothing.
export const foodFrom = (it, id) => { const f = (it.from && food(it.from)) || (it.g ? { id, n: it.n, s: it.said || '1 portion', g: it.g0 ?? it.g } : null); return f && it.u ? { ...f, ...(it.g ? Object.fromEntries(NUT.map(x => [x, it[x] == null ? null : (it[x] - (x === 'k' ? 40 : x === 'f' ? 4.5 : 0) * (it.oil || 0)) / it.g * 100])) : {}), ...(it.u === 's' && it.q && it.g ? { g: it.g / it.q } : {}) } : null; };
// A whole meal as one line in the diary. Its numbers are for q servings.
export const serving = (m, q) => { const a = amount({ s: '1 serving' }, q, 's'); return m.g > 0 ? { ...m, a, g0: m.g / q, q, u: 's', said: '1 serving' } : { ...m, g: undefined, a }; };
function remember(f, q, u) {
  const old = S.foods.get(f.id), log = [...(old?.log ?? []), { t: Date.now(), q, u }].slice(-20);
  saveFood(BASE.has(f.id) ? { id: f.id, kind: 'use', fav: old?.fav, log } : { kind: 'food', ...f, ...old, log });
}
const lastUse = f => f.log?.at(-1) ?? { q: 1, u: 's' };
// Foods eaten often, lately, and around this time of day come first.
const score = f => (f.log ?? []).reduce((s, l) => { const gap = Math.abs(new Date(l.t).getHours() - new Date().getHours()); return s + Math.exp(-(Date.now() - l.t) / 864e5 / 14) * (Math.min(gap, 24 - gap) <= 2 ? 1.5 : 1); }, 0);

/* ---------- the diary ---------- */
export const dateBar = title => html`<div class="datebar"><button class="round" data-do="day" data-d="-1" aria-label="Day before">${icon('left')}</button><h1>${title ?? (S.day === dayKey() ? 'Today' : S.day === addDays(dayKey(), -1) ? 'Yesterday' : nice(S.day))}</h1><button class="round" data-do="day" data-d="1" aria-label="Day after" ${S.day >= dayKey() ? 'disabled' : ''}>${icon('right')}</button></div>`;
export const macro = (name, v, goal, thin) => html`<div class="macro"><div><span>${name}</span><em>${n(v)} / ${n(goal)} g</em></div><div class="meter ${thin ? 'thin' : ''}" style="--c:var(--food);--v:${clamp(v / goal, 0, 1)}"><i></i></div></div>`;
export function summary(k = S.day) {
  const e = eaten(k), c = S.cfg, left = c.kcal - e.k;
  return html`${c.hide.kcal ? '' : html`<div><span class="big">${n(Math.abs(left))}</span> <span>kcal ${left < 0 ? 'over your target' : 'left'}</span></div>`}
    ${macro('Protein', e.p, c.protein)}<div class="thirds">${macro('Carbs', e.c, c.carbs, 1)}${macro('Fat', e.f, c.fat, 1)}${macro('Fibre', e.fi, c.fibre, 1)}</div>`;
}
export function foodView() {
  const items = day().food ?? [], y = addDays(S.day, -1), past = day(y).food ?? [];
  return html`<div class="page">${dateBar()}<section class="card c-food">${summary()}<small>${S.cfg.hide.kcal ? '' : `${n(eaten().k)} of ${n(S.cfg.kcal)} kcal eaten`}</small></section>
    <div class="cells">${[['bulb', 'Meal ideas', 'ideas', 'food'], ['cal', 'Meal plan', 'week', 'steps'], ['glass', 'My meals', 'mymeals', 'sleep']].map(([i, t, go, c]) => html`<button class="cell pop c-${c}" data-do="${go}"><span class="blob">${icon(i)}</span><span>${t}</span></button>`)}</div>
    ${MEALS.map((m, i) => { const list = items.filter(f => f.meal === i), t = sum(list), plan = planned(S.day, i), prev = past.filter(f => f.meal === i), pt = sum(prev);
      return html`<section class="card meal"><header><div><h2>${m}</h2>${list.length ? html`<small>${[kcalText(t.k), `${n(t.p)} g protein`].filter(Boolean).join(', ')}</small>` : ''}</div>${list.length ? html`<button class="round" data-do="mealmenu" data-m="${i}" aria-label="${m} options">${icon('dots')}</button>` : ''}<button class="round" data-do="addfood" data-m="${i}" aria-label="Add to ${m}">${icon('plus')}</button></header>
        ${waiting(S.day, i)}${strip(S.day, i)}${list.length ? html`<div class="list">${list.map(f => html`<button class="row" data-do="edititem" data-id="${f.id}"><span class="grow">${f.n}<small>${f.a}</small></span><span class="num">${S.cfg.hide.kcal ? `${n(f.p)} g` : n(f.k)}</span></button>`)}</div>`
          : prev.length ? html`<button class="row" data-do="copymeal" data-m="${i}"><span class="grow">Same as the day before<small>${prev.map(f => f.n).slice(0, 3).join(', ')}${prev.length > 3 ? ` and ${prev.length - 3} more` : ''}. ${[kcalText(pt.k), `${n(pt.p)} g protein`].filter(Boolean).join(', ')}</small></span>${icon('copy')}</button>` : ''}${plan.map(({ i: p, x, t }) => html`<div class="res plan"><button data-do="planopen" data-id="${p.id}" data-x="${x}" data-m="${i}"><small>From your meal plan</small><b>${p.n}</b><small>${[kcalText(t.k), `${n(t.p)} g protein`].filter(Boolean).join(', ')}</small></button><button class="round" data-do="plango" data-id="${p.id}" data-x="${x}" data-m="${i}" aria-label="Log ${p.n}">${icon('plus')}</button></div>`)}</section>`; })}
    <button class="btn quiet" data-do="copyday">${icon('copy')}Copy a whole day</button></div>`;
}
on({
  day: el => { const k = addDays(S.day, +el.dataset.d); if (k <= dayKey()) { S.day = k; refresh(); $('#view').scrollTop = 0; } },
  addfood: el => addSheet(el?.dataset?.m != null ? +el.dataset.m : nowMeal()),
  copymeal: el => { const m = +el.dataset.m; addItems((day(addDays(S.day, -1)).food ?? []).filter(f => f.meal === m), m); },
  copyday: () => {
    const days = Array.from({ length: 21 }, (_, i) => addDays(dayKey(), -i)).filter(k => k !== S.day && day(k).food?.length); if (!days.length) return toast('No other day with food yet');
    menu('Copy which day?', days.map(k => ({ icon: 'copy', text: nice(k), sub: [kcalText(eaten(k).k), `${n(eaten(k).p)} g protein`].filter(Boolean).join(', '), go: () => { const items = day(k).food, to = S.day, fresh = items.map(({ pic, ...i }) => ({ ...i, id: uid(), t: Date.now() })); setDay({ food: [...(day(to).food ?? []), ...fresh] }, to); refresh(); toast(`${items.length} foods copied`, () => { const ids = new Set(fresh.map(f => f.id)); setDay({ food: day(to).food.filter(f => !ids.has(f.id)) }, to); refresh(); }); } })));
  },
  mealmenu: el => {
    const m = +el.dataset.m, list = day().food.filter(f => f.meal === m);
    menu(MEALS[m], [{ icon: 'star', text: 'Save as a meal', sub: 'Add all of it again with one tap', go: () => askText({ title: 'Save as a meal', label: 'Name', value: '', max: 40, onsave: v => { if (!v) return; saveFood({ id: uid(), kind: 'meal', n: v, items: list.map(({ id, t, meal, pic, ...f }) => f), log: [{ t: Date.now() }] }); toast(`${v} saved`); } }) },
      { icon: 'trash', text: `Clear ${MEALS[m].toLowerCase()}`, danger: true, go: () => { const k = S.day, gone = day(k).food.filter(f => f.meal === m); setDay({ food: day(k).food.filter(f => f.meal !== m) }, k); refresh(); toast('Cleared', () => { setDay({ food: [...(day(k).food ?? []), ...gone] }, k); refresh(); }); } }]);
  },
  edititem: el => { const k = el.dataset.k ?? S.day, it = day(k).food.find(f => f.id === el.dataset.id); if (!it) return; if (it.pic && reading(it.pic)) return toast('Claude is still reading this photo. Change it in a moment');
    const f = foodFrom(it, `pic-${it.id}`);
    const put = next => { setDay({ food: day(k).food.map(x => x.id === it.id ? { ...x, ...next } : x) }, k); refresh(); redraw(); }, drop = () => { const at = (day(k).food ?? []).findIndex(x => x.id === it.id), gone = day(k).food?.[at]; if (!gone) return refresh(); setDay({ food: day(k).food.filter(x => x.id !== it.id) }, k); refresh(); redraw(); toast('Removed', () => { setDay({ food: (day(k).food ?? []).toSpliced(at, 0, gone) }, k); refresh(); redraw(); }); };
    if (f) portion(f, { q: it.q, u: it.u, oil: it.oil, meal: it.meal, save: 'Save', go: (x, meal) => put({ ...x, meal, lo: 0.9, hi: 1.1, ...(it.cf == null ? {} : { cf: it.cf * x.g / it.g }), ...(food(x.from) ? {} : { from: undefined }) }), drop }); else quickAdd(it.meal, it, put, drop); },
});

/* ---------- finding food ---------- */
const A = {};
export const target = A;
const plain = t => t.toLowerCase().replace(/['’]/g, ''), forms = w => w.length < 4 ? [w] : [w, w.replace(/s$/, ''), w.replace(/oes$/, 'o'), w.replace(/(ch|sh|x)es$/, '$1'), w.replace(/ies$/, 'y'), w.replace(/y$/, 'ies')];   // eggs finds egg, strawberry finds strawberries
const matches = (f, words) => { const t = plain(`${f.n} ${f.brand ?? ''} ${f.also ?? ''}`), parts = t.split(/[^\p{L}\d]+/u); return words.every(w => t.includes(w) || forms(w).some(x => parts.some(y => y.endsWith(x)))); };
// A built-in food whose numbers were fixed is replaced by the fixed one everywhere.
export const current = id => [...S.foods.values()].find(f => f.was === id) ?? food(id);
const fixed = () => new Set([...S.foods.values()].map(f => f.was).filter(Boolean));
export const pool = () => { const was = fixed(); return [...FOODS.filter(f => !was.has(f.id)).map(f => food(f.id)), ...[...S.foods.values()].filter(f => f.kind === 'food')]; };
const row = f => { const u = lastUse(f), i = item(f, u.q, u.u); return html`<div class="res"><button data-do="portion" data-id="${f.id}"><b>${f.n}</b><small>${[f.brand, i.a, kcalText(i.k), `${n(i.p)} g protein`].filter(Boolean).join(', ')}</small></button><button class="round" data-do="quickfood" data-id="${f.id}" aria-label="Add ${f.n}">${icon('plus')}</button></div>`; };
const wordsOf = q => plain(q).split(/\s+/).filter(Boolean);
export const search = q => { const words = wordsOf(q); if (!words.length) return []; const first = f => forms(words[0]).some(x => plain(f.n).startsWith(x)), whole = f => forms(words.join(' ')).includes(plain(f.n).split(',')[0]);   // egg is an egg before it is an egg curry
  return pool().filter(f => matches(f, words)).sort((a, b) => score(b) - score(a) || whole(b) - whole(a) || first(b) - first(a) || a.n.length - b.n.length); };
function results() {
  const words = wordsOf(A.q);
  if (words.length) {
    const hit = search(A.q).slice(0, 40), meals = [...S.foods.values()].filter(f => f.kind === 'meal' && matches(f, words));
    return html`${meals.map(mealRow)}${hit.map(row)}${!hit.length && !meals.length ? html`<p class="empty">Nothing saved matches "${A.q}".</p>` : ''}${A.online ? html`<h3 style="margin-top:12px">From Open Food Facts</h3>${A.online === 'busy' ? html`<p class="empty">Searching…</p>` : A.online.length ? A.online.map(row) : html`<p class="empty">${A.fail ?? 'Nothing found online. Add it yourself below.'}</p>`}` : html`<button class="btn" data-do="online">${icon('search')}Search packaged foods online</button>`}<button class="btn" style="margin-top:10px" data-do="scan">${icon('scan')}Scan the barcode</button><button class="btn quiet" data-do="newfood">${icon('plus')}Add "${A.q}" yourself</button>`;
  }
  if (A.tab === 'meals') { const m = [...S.foods.values()].filter(f => f.kind === 'meal').sort((a, b) => score(b) - score(a)); return html`<div class="pair"><button class="btn slim" style="width:100%" data-do="mbopen" data-k="m">${icon('glass')}Make a smoothie</button><button class="btn slim" style="width:100%" data-do="mbopen" data-k="x">${icon('food')}Make a meal</button></div>${m.length ? m.map(mealRow) : html`<p class="empty">Meals you make are kept here and take one tap to log.</p>`}`; }
  if (A.tab === 'ideas') return ideaRows(['b', 'l', 'd', 's'][A.meal], A.k);
  if (A.tab === 'fav') { const l = pool().filter(f => f.fav); return l.length ? l.map(row) : html`<p class="empty">Open any food and tap the star to keep it here.</p>`; }
  if (A.tab === 'all') return pool().sort((a, b) => a.n.localeCompare(b.n)).map(row);
  const recent = pool().filter(f => f.log?.length).sort((a, b) => score(b) - score(a)).slice(0, 25), have = new Set(recent.map(f => f.id));
  const start = ['Whey protein powder', 'Chicken breast, grilled, skinless', 'Egg, whole, boiled', 'Roti / chapati, with a little fat', 'White rice, cooked', 'Dal, thick', 'Paneer', 'Greek yogurt, nonfat, plain', 'Oats, dry', 'Banana', 'Milk, 2%', 'Chai, milk and sugar'].map(x => current(`b:${x}`)).filter(f => f && !have.has(f.id));
  return html`${recent.map(row)}${recent.length < 8 ? html`${recent.length ? html`<h3 style="margin-top:12px">Good places to start</h3>` : ''}${start.map(row)}` : ''}`;
}
export function addSheet(meal = nowMeal()) {
  Object.assign(A, { meal, q: '', tab: 'recent', online: null, fail: null, k: S.day });
  const s = sheet(`Add to ${MEALS[meal].toLowerCase()}`, html`<div class="search">${icon('search')}<input type="search" id="fq" placeholder="Search food" aria-label="Search food" data-input="fq" autocomplete="off" autocorrect="off" enterkeyhint="search"></div>
    <div class="photo-pair c-food"><button class="btn main" data-do="snap" data-m="${meal}">${icon('camera')}Take a photo</button><button class="btn" data-do="snaplib" data-m="${meal}" aria-label="Choose from my photos">${icon('photo')}</button></div>
    <div class="pair" style="grid-template-columns:1fr 1fr 1fr"><button class="btn slim" style="width:100%;padding:6px" data-do="scan">${icon('scan')}Scan</button><button class="btn slim" style="width:100%;padding:6px" data-do="quickadd">Quick add</button><button class="btn slim" style="width:100%;padding:6px" data-do="newfood">New food</button></div>
    <div class="chips" id="ft"></div><div id="fr"></div>`, { cls: 'full', closed: () => { A.draw = null; } });
  A.draw = () => { paint($('#ft', s.el), html`${[['recent', 'Recent'], ['meals', 'My meals'], ['ideas', 'Ideas'], ['fav', 'Starred'], ['all', 'All foods']].map(([k, v]) => html`<button class="chip" data-do="ft" data-t="${k}" aria-pressed="${!A.q && A.tab === k}">${v}</button>`)}`); paint($('#fr', s.el), html`${results()}`); };
  A.draw(); $('#fq', s.el).addEventListener('keydown', e => { if (e.key === 'Enter' && A.q) { e.target.blur(); online(); } });
}
on({
  fq: el => { A.q = el.value.trim(); A.online = null; A.draw(); }, ft: el => { A.tab = el.dataset.t; A.q = ''; $('#fq').value = ''; A.draw(); },
  quickfood: el => { const f = found(el.dataset.id), u = lastUse(f); addItems([item(f, u.q, u.u)], A.meal, A.k); remember(f, u.q, u.u); A.draw?.(); },
  portion: el => openFood(found(el.dataset.id)),
  mealopts: el => { const m = S.foods.get(el.dataset.id); menu(m.n, [{ icon: 'plus', text: `Add to ${MEALS[A.meal ?? nowMeal()].toLowerCase()}`, sub: m.items.map(i => i.n).join(', '), go: () => run('addmeal', el) }, { icon: 'edit', text: 'Change it', sub: 'Name, ingredients, amounts and servings', go: () => run('mbopen', el) }, { icon: 'trash', text: 'Delete this meal', danger: true, go: () => run('mealgone', el) }]); },
  foodnew: ({ n: name, saved }) => foodForm({ n: name }, saved),
  online: () => online(), quickadd: () => quickAdd(A.meal), newfood: () => foodForm({ n: A.q }), scan: () => scanSheet(),
});
const found = id => food(id) ?? (Array.isArray(A.online) ? A.online.find(f => f.id === id) : null);
const openFood = f => portion(f, { ...lastUse(f), meal: A.meal, save: 'Add', go: (x, meal, q, u) => { addItems([x], meal, A.k); remember(f, q, u); A.draw?.(); } });

export function portion(f, { q, u, oil = 0, meal, save, go, drop }) {
  const p = { str: String(+(+q).toFixed(2)), fresh: true, dec: 2, step: u === 'g' ? 10 : 0.5, min: 0 }; let star = current(f.id)?.fav;
  const s = sheet(f.n, '', { cls: 'pin' }), val = () => padValue(p) ?? 0;
  const draw = () => { const i = item(f, val(), u, oil);
    s.set(html`${f.brand ? html`<p class="say">${f.brand}</p>` : ''}<div class="padview" style="min-height:56px"><b class="${p.fresh ? 'fresh' : ''}" style="font-size:52px">${p.str || '0'}</b><span>${u === 'g' ? 'g' : `× ${f.s}`}</span></div>
      <div class="chips wrap"><button class="chip" data-do="pu" data-u="s" aria-pressed="${u === 's'}">${f.s}${/\bg\b/.test(f.s) ? '' : ` (${n(f.g)} g)`}</button><button class="chip" data-do="pu" data-u="g" aria-pressed="${u === 'g'}">Grams</button>${u === 's' ? [0.5, 1, 1.5, 2, 3].map(x => html`<button class="chip" data-do="pq" data-q="${x}">${{ 0.5: '½', 1.5: '1½' }[x] ?? x}</button>`) : ''}${HOMEMADE.test(f.n) ? html`<button class="chip" data-do="poil" aria-pressed="${oil > 0}">${oil ? `+ ${oil} tsp oil` : 'Extra oil or ghee'}</button>` : ''}</div>
      <div class="fourths">${[['k', 'kcal'], ['p', 'protein'], ['c', 'carbs'], ['f', 'fat']].map(([k, t]) => html`<div><b>${k === 'k' && S.cfg.hide.kcal ? '–' : n(i[k])}</b><small>${t}</small></div>`)}</div>${f.odd ? html`<p class="warntext">These numbers do not add up. Check the label before you trust them.</p>` : ''}
      ${meal == null ? '' : html`<div class="chips wrap">${MEALS.map((m, j) => html`<button class="chip" data-do="pm" data-m="${j}" aria-pressed="${meal === j}">${m}</button>`)}</div>`}
      ${keys('pgo', save, true, 'pk')}
      <div class="pair"><button class="btn quiet" data-do="pstar">${icon('star')}${star ? 'Starred' : 'Star'}</button>${drop ? html`<button class="btn quiet bad" data-do="pdrop">${icon('trash')}Remove</button>` : html`<button class="btn quiet" data-do="pfix">${icon('edit')}Fix numbers</button>`}</div>${!drop && S.foods.get(f.id)?.kind === 'food' ? html`<button class="btn quiet bad" data-do="pdel">Delete this food</button>` : ''}${f.about ? html`<small class="center">${f.about}</small>` : ''}${f.code ? html`<small>Food data from <a href="https://world.openfoodfacts.org/product/${f.code}">Open Food Facts</a>, under the ODbL licence.</small>` : ''}`); };
  draw();
  on({ pk: el => { press(p, el.dataset.k); draw(); }, pq: el => { p.str = el.dataset.q; p.fresh = true; draw(); }, pm: el => { meal = +el.dataset.m; draw(); }, poil: () => { oil = (oil + 1) % 4; draw(); },
    pu: el => { if (el.dataset.u === u) return; const v = val(); u = el.dataset.u; p.str = String(round(u === 'g' ? v * f.g : v / f.g, u === 'g' ? 0 : 2) || 1); p.step = u === 'g' ? 10 : 0.5; p.fresh = true; draw(); },
    pstar: () => { star = !star; const old = S.foods.get(f.id), now = current(f.id); saveFood(now?.was === f.id ? { ...now, fav: star } : BASE.has(f.id) ? { ...(old ?? { id: f.id, kind: 'use', log: [] }), fav: star } : { kind: 'food', ...f, ...old, fav: star }); draw(); A.draw?.(); },
    pfix: () => { s.close(); foodForm(f); }, pdrop: () => { s.close(); drop(); }, pdel: () => { const old = S.foods.get(f.id); s.close(); dropFood(f.id); A.draw?.(); toast('Deleted. What you logged stays', () => { saveFood(old); A.draw?.(); }); },
    pgo: () => { const v = val(); if (!(v > 0)) return toast('How much did you have?'); if (item(f, v, u, oil).k > 6000) return toast('That is far too much food for one entry. Check the amount'); s.close(); go(item(f, v, u, oil), meal, v, u); } });
}

const numIn = (id, label, v = '') => html`<label class="field"><span>${label}</span><input id="${id}" inputmode="decimal" autocomplete="off" value="${v == null || v === '' ? '' : round(v, 1)}"></label>`;
const read = (id, root) => { const v = parseFloat($(`#${id}`, root).value.replace(',', '.')); return Number.isFinite(v) && v >= 0 ? v : null; };
export function quickAdd(meal, old, put, drop) {
  const s = sheet(old ? 'Edit entry' : 'Quick add', html`<div class="pair">${numIn('qk', 'Calories', old?.k)}${numIn('qp', 'Protein, g', old?.p)}${numIn('qc', 'Carbs, g', old?.c)}${numIn('qf', 'Fat, g', old?.f)}</div><label class="field"><span>Name (optional)</span><input id="qn" maxlength="60" value="${old?.n ?? ''}" autocomplete="off"></label><button class="btn main" data-do="qsave">${old ? 'Save' : `Add to ${MEALS[meal].toLowerCase()}`}</button>${drop ? html`<button class="btn quiet bad" data-do="qdrop">Remove</button>` : html`<p class="say">Leave calories empty and they are worked out from the rest.</p>`}`, { cls: 'top' });
  $('#qk', s.el).focus();
  on({ qdrop: () => { s.close(); drop(); }, qsave: () => { const p = read('qp', s.el) ?? 0, c = read('qc', s.el) ?? 0, f = read('qf', s.el) ?? 0, k = read('qk', s.el) ?? p * 4 + c * 4 + f * 9; if (!k) return toast('Put in calories or macros'); if (k > 6000) return toast('That is more than 6,000 kcal. Check the number'); const x = { n: $('#qn', s.el).value.trim() || 'Quick add', a: 'Quick add', k, p, c, f, fi: old?.fi ?? null }; s.close(); put ? put(x) : addItems([x], meal, A.k); A.draw?.(); } });
}
export function foodForm(f = {}, saved) {
  const has = f.k != null, g = f.g || 100, v = x => has && f[x] != null ? f[x] * g / 100 : '';
  const s = sheet(has ? 'Fix the numbers' : 'New food', html`<p class="say">Copy the label. Every number is for one serving.</p><label class="field"><span>Name</span><input id="nn" value="${f.n ?? ''}" maxlength="80" autocomplete="off"></label><div class="pair"><label class="field"><span>Serving</span><input id="ns" value="${f.s ?? '1 serving'}" maxlength="30" autocomplete="off"></label>${numIn('ng', 'Grams in it', g)}${numIn('nk', 'Calories', v('k'))}${numIn('np', 'Protein, g', v('p'))}${numIn('nc', 'Carbs, g', v('c'))}${numIn('nf', 'Fat, g', v('f'))}${numIn('nfi', 'Fibre, g (optional)', v('fi'))}</div><button class="btn main" data-do="nsave">Save food</button>`, { cls: 'top' });
  on({ nsave: () => {
    const name = $('#nn', s.el).value.trim(), gr = read('ng', s.el), [p, c, fat] = ['np', 'nc', 'nf'].map(i => read(i, s.el) ?? 0), k = read('nk', s.el) ?? p * 4 + c * 4 + fat * 9;
    if (!name) return toast('Give it a name'); if (!(gr > 0)) return toast('How many grams is one serving?'); if (p + c + fat > gr * 1.05) return toast('Protein, carbs and fat weigh more than the serving. Check the label');
    if (k > gr * 9.1) return toast('That is more calories than pure fat. Check the label');
    const x = 100 / gr, mine = { id: f.id && !BASE.has(f.id) ? f.id : uid(), kind: 'food', n: name, brand: f.brand, code: f.code, also: f.also, was: name !== f.n ? undefined : BASE.has(f.id) ? f.id : f.was, s: $('#ns', s.el).value.trim() || '1 serving', g: gr, k: k * x, p: p * x, c: c * x, f: fat * x, fi: read('nfi', s.el) == null ? null : read('nfi', s.el) * x, log: food(f.id)?.log ?? [], fav: food(f.id)?.fav };
    saveFood(mine); s.close(); A.draw?.(); if (saved) saved(mine); else if (A.draw) openFood(mine); else toast('Food saved');
  } });
}

/* ---------- Open Food Facts ---------- */
const get = async url => { const c = new AbortController(), t = setTimeout(() => c.abort(), 8000); try { return await fetch(url, { signal: c.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }); } finally { clearTimeout(t); } };
// Shoppers type these in, so names arrive as "SKYR" and brands as "western-family".
const neat = t => { t = String(t).replace(/\s+/g, ' ').trim(); return t.length > 3 && t === t.toUpperCase() ? t[0] + t.slice(1).toLowerCase() : t; }, brandName = t => /^[a-z0-9-]+$/.test(t) ? t.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') : t;
export function fromOff(p) {
  const m = p.nutriments ?? {}, num = v => Number.isFinite(+v) && v !== '' && v != null ? Math.max(0, +v) : null, k = num(m['energy-kcal_100g']) ?? (num(m['energy-kj_100g']) != null ? m['energy-kj_100g'] / 4.184 : null); if (k == null || !p.product_name) return null;
  const pr = num(m.proteins_100g) ?? 0, c = num(m.carbohydrates_100g) ?? 0, f = num(m.fat_100g) ?? 0, g = num(p.serving_quantity) || 100, brand = [].concat(p.brands ?? []).join(', ').split(',')[0].replace(/^[a-z]{2}:/, '').trim();
  return { id: `off:${p.code}`, kind: 'food', code: String(p.code), n: neat(p.product_name).slice(0, 80), brand: brandName(brand).slice(0, 40) || undefined, s: g === 100 ? '100 g' : (String(p.serving_size || '').replace(/^([\d.]+?)(?:\.0+)?\s*g$/i, '$1 g').slice(0, 24) || `${n(g)} g`), g, k, p: pr, c, f, fi: num(m.fiber_100g), odd: pr + c + f > 105 || Math.abs(k - (4 * pr + 4 * c + 9 * f)) > Math.max(25, k * 0.25) };
}
const FIELDS = 'code,product_name,brands,serving_size,serving_quantity,nutriments';
async function online() {
  const q = A.q; if (!q) return; A.online = 'busy'; A.fail = null; A.draw?.(); let got = [];
  try { const r = await get(`https://search.openfoodfacts.org/search?q=${encodeURIComponent(q.replace(/[+\-&|!(){}[\]^"~*?:\\/]/g, ' ').trim())}&langs=en&page_size=24&fields=${FIELDS}`); if (!r.ok) throw 0; got = ((await r.json()).hits ?? []).map(fromOff).filter(Boolean); }
  catch { A.fail = navigator.onLine === false ? 'You are offline. Add it yourself below and it will be saved.' : 'The food database did not answer. Try again, or add it yourself below.'; }
  if (A.q === q) { A.online = got; A.draw?.(); }
}
async function lookup(code) {
  const own = [...S.foods.values()].find(f => f.code && f.code.replace(/^0+/, '') === code.replace(/^0+/, '')); if (own) return own;
  const r = await get(`https://world.openfoodfacts.org/api/v3/product/${code}?fields=${FIELDS}`), b = await r.json().catch(() => null);
  return b?.product && b.result?.id !== 'product_not_found' ? fromOff({ ...b.product, code: b.product.code ?? code }) : null;
}
function scanSheet() {
  let stream, live = true, busy = false; const stop = () => { live = false; stream?.getTracks().forEach(t => t.stop()); };
  const s = sheet('Scan a barcode', html`<div class="scanbox"><video playsinline muted autoplay></video></div><p class="say center" id="scansay" role="status">Starting the camera…</p><div class="pair"><button class="btn" data-do="typecode">Type the number</button><label class="btn">${icon('camera')}Use a photo<input class="sr" type="file" accept="image/*" capture="environment" data-change="codephoto"></label></div>`, { cls: 'full', closed: stop });
  const say = t => { const el = $('#scansay', s.el); if (el) el.textContent = t; };
  const use = async code => { if (busy) return; busy = true; say(`Found ${code}. Looking it up…`);
    try { const f = await lookup(code); s.close(); if (f) openFood(f); else { toast('Not in the database. Copy the label once and it is saved'); foodForm({ code, n: '' }); } }
    catch { busy = false; say('Could not reach the food database. Check your signal and scan again.'); } };
  const reader = import('../vendor/barcode.js').then(m => m.reader());
  (async () => {
    const video = $('video', s.el);
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } }); if (!live) return stop(); video.srcObject = stream; await video.play(); say('Point it at the barcode'); }
    catch { return say('No camera access. Type the number, or use a photo. If you blocked it by mistake, close the app fully and open it again.'); }
    let d; try { d = await reader; } catch { return say('The scanner did not load. Type the number instead.'); }
    while (live) { if (!busy && video.readyState >= 2) { try { const [hit] = await d.detect(video); if (hit) await use(hit.rawValue); } catch { /* a blurred frame: try the next one */ } } await new Promise(r => setTimeout(r, 160)); }
  })();
  on({ typecode: () => askNumberCode(use), codephoto: async el => { const file = el.files[0]; if (!file) return; say('Reading the photo…'); try { const [hit] = await (await reader).detect(await createImageBitmap(file)); hit ? use(hit.rawValue) : say('No barcode found in that photo. Try closer and straight on.'); } catch { say('Could not read that photo.'); } } });
}
const askNumberCode = use => { const s = sheet('Barcode number', html`<label class="field"><span>The digits under the bars</span><input id="bc" inputmode="numeric" maxlength="14" autocomplete="off" enterkeyhint="done"></label><button class="btn main" data-do="bcgo">Look it up</button>`, { cls: 'top' }); $('#bc', s.el).focus(); on({ bcgo: () => { const v = $('#bc', s.el).value.replace(/\D/g, ''); if (v.length < 8) return toast('A barcode has at least 8 digits'); s.close(); use(v); } }); };
