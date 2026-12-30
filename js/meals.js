// Meal ideas, the week's meal plan with its shopping list, and the maker for your own meals and smoothies.
import { S, setCfg, day, eaten, sum, NUT, saveFood, dropFood, uid, refresh } from './state.js';
import { dayKey, addDays, diffDays, round, fromKey } from './calc.js';
import { html, icon, on, run, sheet, ask, toast, $, $$, paint, n, nice } from './ui.js';
import { MEALS, nowMeal, food, item, addItems, portion, quickAdd, search, kcalText, serving, target, foodFrom, current as fresh } from './food.js';
import { foodOf, ideaOf, totals, words, before, plain, ideas, allowed, OUT, SLOTS, planWeek, dayTotal, swaps, shopping } from './menu.js';

export const KIND = { b: ['Breakfast', 'cup', 'food'], l: ['Lunch', 'leaf', 'steps'], d: ['Dinner', 'food', 'train'], s: ['Snack', 'apple', 'weigh'], m: ['Smoothie', 'glass', 'sleep'] };
const facts = (t, min) => [min && `${min} min`, kcalText(t.k), `${n(t.p)} g protein`].filter(Boolean).join(', ');
const blob = k => html`<span class="blob c-${KIND[k][2]}">${icon(KIND[k][1])}</span>`;
const four = t => html`<div class="fourths">${[['k', 'kcal'], ['p', 'protein'], ['c', 'carbs'], ['f', 'fat']].map(([k, w]) => html`<div><b>${k === 'k' && S.cfg.hide.kcal ? '–' : n(t[k])}</b><small>${w}</small></div>`)}</div>`;
const out = () => S.cfg.avoid ?? [], goal = () => ({ kcal: S.cfg.kcal, protein: S.cfg.protein, fat: S.cfg.fat });
const slotMeal = k => ({ b: 0, l: 1, d: 2, s: 3 })[k] ?? nowMeal();
const entry = (i, x) => serving({ n: i.n, idea: i.id, ...totals(i, x) }, x);

/* ---------- ideas ---------- */
const I = { kind: '', fit: false };
const row = (i, act = 'ideaadd') => html`<div class="res idea"><button data-do="idea" data-id="${i.id}">${blob(i.kind[0])}<span><b>${i.n}</b><small>${facts(totals(i), i.min)}</small></span></button><button class="round" data-do="${act}" data-id="${i.id}" aria-label="Add ${i.n}">${icon('plus')}</button></div>`;
export function ideaRows(kind, k = S.day) {
  let list = ideas(kind, out()); if (!I.fit) return list.length ? list.map(i => row(i)) : html`<p class="empty">Nothing left with what you leave out.</p>`;
  const left = S.cfg.kcal - eaten(k).k, need = S.cfg.protein - eaten(k).p; list = list.filter(i => totals(i).k <= left + 30).sort((a, b) => (need > 0 ? totals(b).p - totals(a).p : totals(a).k - totals(b).k));
  return list.length ? list.map(i => row(i)) : html`<p class="empty">${left < 100 ? 'You have eaten about all of today. Nothing here is that small.' : 'Nothing fits in what is left.'}</p>`;
}
function ideasSheet() {
  Object.assign(target, { meal: null, k: S.day });
  const s = sheet('Meal ideas', '', { cls: 'full', closed: () => { I.draw = null; I.fit = false; } });
  I.draw = () => { const e = eaten(target.k), left = S.cfg.kcal - e.k; s.set(html`<div class="chips">${[['', 'All'], ['b', 'Breakfast'], ['l', 'Lunch'], ['d', 'Dinner'], ['s', 'Snacks'], ['m', 'Smoothies']].map(([k, t]) => html`<button class="chip" data-do="ideakind" data-k="${k}" aria-pressed="${I.kind === k}">${t}</button>`)}</div>
    <div class="chips wrap"><button class="chip" data-do="ideafit" aria-pressed="${I.fit}">Fits what is left</button><button class="chip" data-do="ideaout">${out().length ? `Without ${out().map(o => OUT[o]?.[0].toLowerCase()).filter(Boolean).join(', ')}` : 'Leave something out'}</button></div>
    ${I.fit ? html`<p class="say">${[kcalText(Math.max(0, left)), `${n(Math.max(0, S.cfg.protein - e.p))} g protein`].filter(Boolean).join(' and ')} left ${target.k === dayKey() ? 'today' : `on ${nice(target.k)}`}.</p>` : ''}<div>${ideaRows(I.kind, target.k)}</div>`); };
  I.draw();
}
function ideaSheet(id, { x = 1, meal, go, label } = {}) {
  const i = ideaOf(id); if (!i) return; meal ??= target.meal ?? slotMeal(I.draw && I.kind || i.kind[0]);
  const s = sheet(i.n, '', { cls: 'full' }), draw = () => s.set(html`${four(totals(i, x))}
    <div class="six" role="group" aria-label="Servings">${[0.5, 0.75, 1, 1.25, 1.5, 2].map(v => html`<button class="chip" data-do="ideax" data-x="${v}" aria-pressed="${v === x}">${{ 0.5: '½', 0.75: '¾', 1.25: '1¼', 1.5: '1½' }[v] ?? v}</button>`)}</div>
    <section><h3>What goes in for ${x === 1 ? '1 serving' : times(x)}</h3><div class="list">${i.items.map(([name, g]) => html`<div class="row"><span class="grow">${plain(name)}${before(name, g * x) ? html`<small>${before(name, g * x)}</small>` : ''}</span><span class="num">${words(foodOf(name), g * x)}</span></div>`)}</div></section>
    <section><h3>How to make it, about ${i.min} min</h3>${x === 1 ? '' : html`<p class="say">The steps are written for 1 serving. Use the amounts in the list above.</p>`}<ol class="method">${i.how.map(h => html`<li>${h}</li>`)}</ol></section>
    ${go ? '' : html`<div class="chips wrap">${MEALS.map((m, j) => html`<button class="chip" data-do="ideam" data-m="${j}" aria-pressed="${meal === j}">${m}</button>`)}</div>`}
    <button class="btn quiet" data-do="ideaown">${icon('edit')}Change it and keep it as mine</button><div class="foot stack"><button class="btn main c-food" data-do="ideago">${label ?? `Add to ${MEALS[meal].toLowerCase()}`}</button></div>`);
  draw(); on({ ideax: el => { x = +el.dataset.x; draw(); }, ideam: el => { meal = +el.dataset.m; draw(); }, ideago: () => { s.close(); go ? go(x) : (addItems([entry(i, x)], meal, target.k), I.draw?.()); },
    ideaown: () => { s.close(); maker({ kind: i.kind[0] === 'm' ? 'm' : 'x', n: i.n, items: i.items.map(([name, g]) => { const f = fresh(foodOf(name).id), q = round(g * x / f.g, 2), clean = Math.abs(q * 4 - Math.round(q * 4)) < 0.05; return clean ? item(f, Math.round(q * 4) / 4, 's') : item(f, round(g * x), 'g'); }) }); } });
}
on({
  ideas: el => { I.kind = el?.dataset?.k ?? ''; I.fit = !!el?.dataset?.fit; ideasSheet(); }, ideakind: el => { I.kind = el.dataset.k; I.draw(); $('dialog[open]:last-of-type .sheet-body').scrollTop = 0; }, ideafit: () => { I.fit = !I.fit; I.draw(); },
  idea: el => ideaSheet(el.dataset.id), ideaadd: el => { const i = ideaOf(el.dataset.id); addItems([entry(i, 1)], target.meal ?? slotMeal(I.draw && I.kind || i.kind[0]), target.k); I.draw?.(); },
  ideaout: () => { const s = sheet('Leave out', '', {}), draw = () => s.set(html`<p class="say">Ideas and meal plans skip anything made with these.</p><div class="chips wrap">${Object.entries(OUT).map(([k, [t]]) => html`<button class="chip" data-do="outflip" data-k="${k}" aria-pressed="${out().includes(k)}">${t}</button>`)}</div><p class="say">This goes by the main ingredients. With an allergy, check every label yourself.</p><button class="btn main" data-do="close">Done</button>`); draw(); on({ outflip: el => { const k = el.dataset.k; setCfg({ avoid: out().includes(k) ? out().filter(o => o !== k) : [...out(), k] }); draw(); I.draw?.(); W.draw?.(); refresh(); } }); },
});

/* ---------- the week ---------- */
const W = { i: 0 }, sound = m => m?.days?.length === 7 && m.days.every(d => ['b', 'l', 'd', 's'].every(s => ideaOf(d?.[s]?.[0])) && (!d.x || ideaOf(d.x[0])));
const make = (seed = Date.now() % 1e9) => { const days = planWeek(goal(), { out: out(), seed }); if (days) setCfg({ menu: { start: dayKey(), kcal: S.cfg.kcal, protein: S.cfg.protein, avoid: out(), days, got: {} } }); return !!days; };
const current = () => { const m = S.cfg.menu; return sound(m) && diffDays(m.start, dayKey()) >= 0 && diffDays(m.start, dayKey()) < 7 ? m : null; };
const logged = (k, id, meal) => (day(k).food ?? []).some(f => f.idea === id && f.meal === meal);
// What the plan says for one meal of one day, for the food diary. Nothing once it is logged.
export const planned = (k, meal) => { const m = current(), d = m?.days[diffDays(m.start, k)]; return d ? SLOTS.filter(([s, j]) => j === meal && d[s] && allowed(ideaOf(d[s][0]), out()) && !logged(k, d[s][0], meal)).map(([s]) => ({ i: ideaOf(d[s][0]), x: d[s][1], t: totals(ideaOf(d[s][0]), d[s][1]) })) : []; };
const times = x => x === 1 ? '' : `${({ 0.5: '½', 0.75: '¾', 1.25: '1¼', 1.5: '1½' })[x] ?? x} serving${x < 1 ? '' : 's'}`;
function weekSheet() {
  if (!current() && !make()) return toast('Too much is left out to fill a day. Allow something again under Meal ideas');
  const s = sheet('Meal plan', '', { cls: 'full', closed: () => { W.draw = null; } }); W.i = Math.max(0, diffDays(S.cfg.menu.start, dayKey()));
  W.draw = () => { const m = S.cfg.menu, k = addDays(m.start, W.i), d = m.days[W.i], t = dayTotal(d), stale = m.kcal !== S.cfg.kcal || m.protein !== S.cfg.protein || String([...(m.avoid ?? [])].sort()) !== String([...out()].sort()), short = S.cfg.protein - t.p;
    s.set(html`<div class="chips">${m.days.map((_, j) => { const key = addDays(m.start, j); return html`<button class="chip" data-do="menuday" data-i="${j}" aria-pressed="${j === W.i}">${key === dayKey() ? 'Today' : fromKey(key).toLocaleDateString('en-GB', { weekday: 'long' })}</button>`; })}</div>
      ${stale ? html`<div class="warn"><p class="say">Your targets or what you leave out have changed since this plan was made.</p><button class="btn slim" data-do="menunew">Make it fit</button></div>` : ''}
      ${four(t)}<p class="say center">${S.cfg.hide.kcal ? '' : `Your target is ${n(S.cfg.kcal)} kcal and `}${S.cfg.hide.kcal ? 'Your target is ' : ''}${n(S.cfg.protein)} g protein.${short > S.cfg.protein * 0.05 ? ` This day is about ${n(short)} g under. Swap a meal or add a protein shake.` : ''}</p>
      <div>${SLOTS.filter(([s2]) => d[s2]).map(([sl, meal, name]) => { const [id, x] = d[sl], i = ideaOf(id), done = logged(k, id, meal); return html`<div class="res idea"><button data-do="menuidea" data-s="${sl}">${blob(i.kind[0])}<span><small>${name}${x === 1 ? '' : `, ${times(x)}`}</small><b>${i.n}</b><small>${facts(totals(i, x), i.min)}</small></span></button><button class="round" data-do="menuswap" data-s="${sl}" aria-label="Swap ${i.n}">${icon('swap')}</button>${k <= dayKey() ? html`<button class="round" data-do="menulog" data-s="${sl}" aria-label="${done ? `${i.n} is logged` : `Log ${i.n}`}" ${done ? 'disabled' : ''}>${icon(done ? 'check' : 'plus')}</button>` : ''}</div>`; })}</div>
      <div class="pair"><button class="btn" data-do="shop">${icon('list')}Shopping list</button><button class="btn" data-do="menunew" data-ask="1">${icon('undo')}New week</button></div><button class="btn quiet" data-do="ideaout">${out().length ? `Without ${out().map(o => OUT[o]?.[0].toLowerCase()).filter(Boolean).join(', ')}` : 'Leave something out'}</button>`); };
  const log = (sl, x) => { const m = S.cfg.menu, [id, x0] = m.days[W.i][sl]; addItems([entry(ideaOf(id), x ?? x0)], SLOTS.find(z => z[0] === sl)[1], addDays(m.start, W.i)); W.draw?.(); };
  const put = (sl, v) => { const m = S.cfg.menu; setCfg({ menu: { ...m, days: m.days.map((d, j) => j === W.i ? { ...d, [sl]: v } : d) } }); W.draw?.(); refresh(); };
  W.draw();
  on({ menuday: el => { W.i = +el.dataset.i; W.draw(); }, menulog: el => log(el.dataset.s),
    menuidea: el => { const sl = el.dataset.s, [id, x] = S.cfg.menu.days[W.i][sl], k = addDays(S.cfg.menu.start, W.i), today = k <= dayKey(), meal = SLOTS.find(z => z[0] === sl)[1]; Object.assign(target, { meal, k: today ? k : dayKey() }); ideaSheet(id, { x, label: today ? logged(k, id, meal) ? 'Log it again' : 'Log it' : 'Keep this portion', go: v => { if (v !== x) put(sl, [id, v]); if (today) log(sl, v); } }); },
    menunew: async el => { if (el.dataset.ask && !await ask('Make a new week?', 'Seven new days from today. What you already logged stays.', 'New week')) return; if (!make()) return toast('Too much is left out to fill a day. Allow something again'); W.i = 0; W.draw?.(); refresh(); },
    menuswap: el => { const sl = el.dataset.s, d = S.cfg.menu.days[W.i], list = swaps(d, sl, goal(), out()).slice(0, 14), s2 = sheet(`Swap ${SLOTS.find(z => z[0] === sl)[2].toLowerCase()}`, html`<p class="say">The ones at the top fit the rest of the day best.</p><div>${list.map(({ id, x }) => { const i = ideaOf(id); return html`<div class="res idea"><button data-do="swapto" data-id="${id}" data-x="${x}">${blob(i.kind[0])}<span><b>${i.n}</b><small>${[times(x), facts(totals(i, x), i.min)].filter(Boolean).join(', ')}</small></span></button></div>`; })}</div>`, { cls: 'full' }); on({ swapto: z => { s2.close(); put(sl, [z.dataset.id, +z.dataset.x]); } }); },
    shop: () => shopSheet() });
}
function shopSheet() {
  const from = Math.max(0, diffDays(S.cfg.menu.start, dayKey())), list = shopping(S.cfg.menu.days.slice(from)), s = sheet('Shopping list', '', { cls: 'full' });
  const got = () => S.cfg.menu.got ?? {}, draw = () => s.set(html`<p class="say">Everything for ${7 - from === 1 ? 'today' : `the next ${7 - from} days`}, for one person. Meat, rice and pasta are in raw or dry weight.</p>
    ${list.map(([a, rows]) => html`<section><h3>${a}</h3><div class="list">${rows.map(r => html`<button class="row buy" data-do="shoptick" data-id="${r.label}" aria-pressed="${!!got()[r.label]}"><i>${got()[r.label] ? icon('check') : ''}</i><span class="grow">${r.label}</span><span class="num">${r.amount}</span></button>`)}</div></section>`)}${navigator.share ? html`<button class="btn" data-do="shopshare">${icon('share')}Send the list</button>` : ''}`);
  draw(); on({ shoptick: el => { const id = el.dataset.id, m = S.cfg.menu; setCfg({ menu: { ...m, got: { ...got(), [id]: !got()[id] } } }); draw(); }, shopshare: () => navigator.share({ text: list.map(([a, rows]) => `${a}\n${rows.filter(r => !got()[r.label]).map(r => `${r.label}: ${r.amount}`).join('\n')}`).join('\n\n') }).catch(() => {}) });
}
on({ week: () => weekSheet(), plango: el => addItems([entry(ideaOf(el.dataset.id), +el.dataset.x)], +el.dataset.m), planopen: el => { Object.assign(target, { meal: +el.dataset.m, k: S.day }); ideaSheet(el.dataset.id, { x: +el.dataset.x, meal: +el.dataset.m }); } });
// After an Undo, what is on screen has to follow.
export const redrawMeals = () => { I.draw?.(); W.draw?.(); Y.draw?.(); };

/* ---------- making your own ---------- */
const START = {
  m: [['Liquid', ['Milk, 2%', 'Milk, skim', 'Almond milk, unsweetened', 'Soy milk, unsweetened', 'Oat milk, unsweetened', 'Coconut water', 'Kefir, low fat', 'Greek yogurt, nonfat, plain', 'Orange juice', 'Coffee, black']], ['Protein', ['Whey protein powder', 'Greek yogurt, nonfat, plain', 'Peanut butter powder', 'Cottage cheese, 2%', 'Tofu, regular', 'Hemp seeds, hulled']],
    ['Fruit', ['Banana', 'Strawberries', 'Blueberries', 'Mango', 'Raspberries', 'Cherries', 'Pineapple', 'Peach', 'Kiwi', 'Dates, medjool', 'Avocado']], ['Extras', ['Oats, dry', 'Peanut butter', 'Chia seeds', 'Flaxseed, ground', 'Spinach, raw', 'Kale, raw', 'Cocoa powder, unsweetened', 'Honey', 'Ginger, raw', 'Almonds, raw']]],
  x: [['Protein', ['Chicken breast, grilled, skinless', 'Egg, whole, boiled', 'Egg whites, liquid', 'Beef, 95% lean ground, cooked', 'Turkey, ground, cooked', 'Salmon, baked, no oil', 'Shrimp, boiled', 'Tuna, canned in water, drained', 'Paneer', 'Tofu, extra firm', 'Greek yogurt, nonfat, plain', 'Dal, thick']], ['Carbs', ['White rice, cooked', 'Brown rice, cooked', 'Roti / chapati, with a little fat', 'Oats, dry', 'Pasta, cooked', 'Potato, boiled', 'Sweet potato, baked', 'Bread, whole wheat', 'Tortilla, whole wheat', 'Quinoa, cooked', 'Chickpeas, boiled', 'Black beans, boiled']],
    ['Vegetables', ['Broccoli, raw', 'Spinach, raw', 'Red bell pepper', 'Tomato', 'Onion, raw', 'Cucumber', 'Mushrooms, raw', 'Lettuce, romaine', 'Carrot, raw', 'Green peas, cooked', 'Cauliflower, raw']], ['Extras', ['Olive oil', 'Ghee', 'Butter', 'Avocado', 'Cheddar cheese', 'Feta', 'Soy sauce', 'Salsa', 'Hummus', 'Almonds, raw', 'Honey']]],
};
const M = {}, short = t => t.replace(/,? (unsweetened|nonfat|plain|raw|dry|cooked|boiled|grilled|skinless|hulled|ground|baked|no oil|drained)\b/g, '').replace(/ \/ .*$/, '').replace(/,$/, '');
// One serving of a made meal goes into the diary as one line, so changing it later is one tap.
export const mine = (m, x = 1) => { const t = sum(m.items), g = m.items.every(i => i.g > 0) ? m.items.reduce((s, i) => s + i.g, 0) : null, of = x / (m.serves || 1); return serving({ n: m.n, mine: m.id, g: g && g * of, ...Object.fromEntries(NUT.map(k => [k, t[k] * of])) }, x); };
export function maker({ id, kind = 'x', n: name = '', serves = 1, items = [], log } = {}) {
  const smooth = kind === 'm', was = JSON.stringify([name, serves, items]), keep = { meal: target.meal ?? nowMeal(), k: target.k ?? S.day };
  Object.assign(M, { id, kind, serves, log, items: items.map(i => ({ ...i })), group: 0, q: '' });
  const s = sheet(id ? 'Change it' : smooth ? 'Make a smoothie' : 'Make a meal', html`<label class="field"><span>Name</span><input id="mbn" maxlength="40" autocomplete="off" placeholder="${smooth ? 'My smoothie' : 'My meal'}" value="${name}"></label><div id="mbsum" aria-live="polite"></div>
    <div class="search">${icon('search')}<input type="search" id="mbq" placeholder="Search an ingredient" aria-label="Search an ingredient" data-input="mbq" autocomplete="off" autocorrect="off" enterkeyhint="search"></div><div id="mbadd" class="stack"></div><section><h3>What is in it</h3><div id="mblist"></div></section><section><h3>How many servings it makes</h3><div id="mbmany"></div></section>
    <div class="foot"><div class="pair"><button class="btn" data-do="mbsave">Save</button><button class="btn main c-food" data-do="mbsave" data-log="1">Save and add to ${MEALS[keep.meal].toLowerCase()}</button></div></div>`, { cls: 'full', closed: () => { M.draw = null; if (done || !M.items.length) return; const left = { id, kind, n: $('#mbn', s.el).value, serves: M.serves, items: M.items }; if (JSON.stringify([left.n, left.serves, left.items]) !== was) toast('Closed without saving', () => { Object.assign(target, keep); maker(left); }); } });
  let done = false; $('#mbq', s.el).addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
  const add = f => { const at = M.items.findIndex(i => i.from === f.id && i.u === 's'), i = M.items[at]; if (i) M.items[at] = { ...i, ...item(foodFrom(i), i.q + 1, 's', i.oil) }; else M.items.push(item(f, 1, 's')); M.draw(); };
  const chips = () => html`<div class="chips">${START[M.kind].map(([t], i) => html`<button class="chip" data-do="mbg" data-i="${i}" aria-pressed="${M.group === i}">${t}</button>`)}</div><div class="chips wrap">${START[M.kind][M.group][1].map(x => fresh(foodOf(x).id)).map(f => { const at = M.items.find(i => i.from === f.id); return html`<button class="chip" data-do="mbadd" data-id="${f.id}">${at ? `${at.u === 'g' ? '✓' : n(at.q, 2)} ` : '+ '}${short(f.n)}</button>`; })}</div>`;
  const hits = () => { const l = search(M.q).slice(0, 12); return html`<div>${l.map(f => { const i = item(f, 1, 's'); return html`<div class="res"><button data-do="mbadd" data-id="${f.id}"><b>${f.n}</b><small>${[f.brand, i.a, kcalText(i.k), `${n(i.p)} g protein`].filter(Boolean).join(', ')}</small></button><button class="round" data-do="mbadd" data-id="${f.id}" aria-label="Add ${f.n}">${icon('plus')}</button></div>`; })}${l.length ? '' : html`<p class="empty">Nothing matches "${M.q}".</p>`}<button class="btn quiet" data-do="mbnew">${icon('plus')}Add "${M.q}" yourself</button></div>`; };
  M.draw = () => { const at = document.activeElement, key = s.el.contains(at) && at.dataset.do && Object.entries(at.dataset).map(([k, v]) => `[data-${k}="${CSS.escape(v)}"]`).join(''), x = $('#mbadd .chips', s.el)?.scrollLeft, t = sum(M.items), one = Object.fromEntries(NUT.map(k => [k, t[k] / M.serves]));
    paint($('#mbsum', s.el), html`${four(one)}<small class="center">${M.serves === 1 ? 'All of it' : `One of ${M.serves} servings`}</small>`);
    paint($('#mbmany', s.el), html`<div class="chips wrap" role="group" aria-label="How many servings it makes">${[1, 2, 3, 4, 6].map(v => html`<button class="chip" data-do="mbserves" data-v="${v}" aria-pressed="${M.serves === v}">${v}</button>`)}</div>`);
    paint($('#mblist', s.el), M.items.length ? html`${M.items.map((i, j) => html`<div class="res"><button data-do="mbedit" data-i="${j}"><b>${i.n}</b><small>${[i.a, kcalText(i.k), `${n(i.p)} g protein`].filter(Boolean).join(', ')}</small></button><button class="round" data-do="mbdrop" data-i="${j}" aria-label="Remove ${i.n}">${icon('x')}</button></div>`)}` : html`<p class="empty">Tap ${smooth ? 'a liquid, a protein and some fruit' : 'a protein, a carb and some vegetables'} above. Tap one twice for two.</p>`);
    paint($('#mbadd', s.el), M.q ? hits() : chips()); if (x) for (const c of $$('#mbadd .chips', s.el).slice(0, 1)) c.scrollLeft = x; if (key) $(key, s.el)?.focus({ preventScroll: true }); };
  M.draw();
  on({
    mbq: el => { M.q = el.value.trim(); M.draw(); }, mbg: el => { M.group = +el.dataset.i; M.draw(); }, mbserves: el => { M.serves = +el.dataset.v; M.draw(); }, mbadd: el => { const f = food(el.dataset.id); if (f) { add(f); if (M.q) { M.q = ''; $('#mbq', s.el).value = ''; $('#mbq', s.el).blur(); M.draw(); } } },
    mbdrop: el => { M.items.splice(+el.dataset.i, 1); M.draw(); }, mbnew: () => run('foodnew', { n: M.q, saved: f => { M.q = ''; if ($('#mbq', s.el)) $('#mbq', s.el).value = ''; add(f); } }),
    mbedit: el => { const j = +el.dataset.i, i = M.items[j], f = foodFrom(i, `mb-${uid()}`), put = x => { M.items[j] = { ...i, ...x, ...(x.from && !food(x.from) ? { from: undefined } : {}) }; M.draw?.(); }, drop = () => { M.items.splice(j, 1); M.draw?.(); };
      if (f) portion(f, { q: i.q, u: i.u, oil: i.oil, save: 'Save', go: put, drop }); else quickAdd(0, i, put, drop); },
    mbsave: el => { if (!M.items.length) return toast('Add at least one ingredient'); const typed = $('#mbn', s.el).value.trim(), lead = M.items.find(i => START.m[2][1].includes(i.n)) ?? M.items[0], m = { ...(S.foods.get(M.id) ?? {}), id: M.id ?? uid(), kind: 'meal', made: true, type: M.kind, serves: M.serves, n: typed || `${short(lead.n)} ${smooth ? 'smoothie' : 'meal'}`, items: M.items };
      m.log = el.dataset.log ? [...(m.log ?? []), { t: Date.now() }].slice(-20) : m.log ?? []; saveFood(m); done = true; s.close(); if (el.dataset.log) addItems([mine(m)], keep.meal, keep.k); else toast(`${m.n} saved under My meals`); target.draw?.(); Y.draw?.(); },
  });
}
const Y = {};
function mineSheet() {
  Object.assign(target, { meal: null, k: S.day }); const s = sheet('My meals', '', { cls: 'full', closed: () => { Y.draw = null; } });
  Y.draw = () => { const l = [...S.foods.values()].filter(f => f.kind === 'meal').sort((a, b) => (b.log?.at(-1)?.t ?? 0) - (a.log?.at(-1)?.t ?? 0));
    s.set(html`<div class="pair"><button class="btn" data-do="mbopen" data-k="m">${icon('glass')}Smoothie</button><button class="btn" data-do="mbopen" data-k="x">${icon('food')}Meal</button></div>${l.length ? html`<div>${l.map(mealRow)}</div>` : html`<p class="empty">Build a meal or a smoothie from anything you like. The calories and protein add up as you go, and next time it is one tap.</p>`}`); };
  Y.draw();
}
export const mealRow = m => { const t = m.made ? mine(m) : sum(m.items); return html`<div class="res idea"><button data-do="mealopts" data-id="${m.id}"><span class="blob c-${m.type === 'm' ? 'sleep' : 'food'}">${icon(m.type === 'm' ? 'glass' : 'food')}</span><span><b>${m.n}</b><small>${[`${m.items.length} foods`, kcalText(t.k), `${n(t.p)} g protein`].filter(Boolean).join(', ')}</small></span></button><button class="round" data-do="addmeal" data-id="${m.id}" aria-label="Add ${m.n}">${icon('plus')}</button></div>`; };
on({
  mymeals: () => mineSheet(), mbopen: el => { const m = el.dataset.id && S.foods.get(el.dataset.id); maker(m ? { id: m.id, kind: m.type ?? 'x', n: m.n, serves: m.serves ?? 1, items: m.items } : { kind: el.dataset.k }); },
  addmeal: el => { const m = S.foods.get(el.dataset.id); addItems(m.made ? [mine(m)] : m.items, target.meal ?? nowMeal(), target.k); saveFood({ ...m, log: [...(m.log ?? []), { t: Date.now() }].slice(-20) }); Y.draw?.(); },
  mealgone: el => { const m = S.foods.get(el.dataset.id); dropFood(m.id); target.draw?.(); Y.draw?.(); toast('Deleted', () => { saveFood(m); target.draw?.(); Y.draw?.(); }); },
});
