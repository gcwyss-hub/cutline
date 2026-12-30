import { test } from 'node:test'; import assert from 'node:assert/strict';
import { IDEAS } from '../js/ideas.js'; import { FOODS } from '../js/foods.js';
import { OUT, PARTS, SLOTS, before, unitFor, allowed, dayTotal, foodOf, ideaOf, ideas, planWeek, shopping, swaps, totals, words } from '../js/menu.js';
const goals = [{ kcal: 2200, protein: 180, fat: 62 }, { kcal: 1600, protein: 130, fat: 50 }, { kcal: 2800, protein: 180, fat: 80 }, { kcal: 3400, protein: 180, fat: 95 }];
test('every idea is made of foods the app knows, with steps and honest numbers', () => {
  assert.equal(new Set(IDEAS.map(i => i.id)).size, IDEAS.length); assert.equal(new Set(IDEAS.map(i => i.n)).size, IDEAS.length); assert.equal(new Set(FOODS.map(f => f.id)).size, FOODS.length);
  for (const i of IDEAS) { for (const [name, g] of i.items) assert.ok(foodOf(name) && g > 0, `${i.id}: ${name}`); assert.ok(i.how.length && i.how.length <= 5 && i.min > 0 && i.kind.every(k => 'bldsm'.includes(k)), i.id); const t = totals(i); assert.ok(Math.abs(t.k - (4 * t.p + 4 * t.c + 9 * t.f)) < t.k * 0.15, `${i.id} ${t.k}`); assert.ok(t.p >= (i.kind[0] === 's' ? 9 : 20), `${i.id} protein ${t.p}`); }
  for (const k of 'bldsm') assert.ok(ideas(k).length >= 8, k);
});
test('a week lands on the targets for any size of person', () => {
  for (const g of goals) for (const seed of [1, 77, 4242]) { const w = planWeek(g, { seed }); assert.equal(w.length, 7); for (const d of w) { const t = dayTotal(d); assert.ok(Math.abs(t.k - g.kcal) < g.kcal * 0.04 && t.p > g.protein * 0.96, `${g.kcal} ${t.k} ${t.p}`); assert.ok(t.f > g.fat * 0.7 && t.f < g.fat * 1.4, `${g.kcal} fat ${t.f}`); assert.equal(new Set(Object.values(d).map(x => x[0])).size, Object.keys(d).length); } const mains = w.flatMap(d => [d.l[0], d.d[0]]); assert.ok(new Set(mains).size >= 9, 'varied'); }
});
test('what is left out never shows up', () => {
  for (const o of Object.keys(OUT)) { for (const x of OUT[o][1]) assert.ok(foodOf(x), x); const w = planWeek(goals[0], { out: [o], seed: 3 }); if (w) for (const d of w) for (const [s] of SLOTS) if (d[s]) assert.ok(allowed(ideaOf(d[s][0]), [o])); }
  const veg = ideas('', ['meat', 'fish']).flatMap(i => i.items.map(x => x[0])).join(' '); assert.doesNotMatch(veg, /chicken|beef|turkey|salmon|cod|shrimp|tuna|lamb|steak/i); assert.ok(planWeek(goals[0], { out: ['meat', 'fish'], seed: 5 }));
  for (const [o, re] of [['dairy', /whey|2%|skim|yogurt|cheese|paneer|butter$|ghee|feta/i], ['nuts', /almond|cashew|walnut|peanut/i], ['eggs', /^egg/i], ['wheat', /roti|bread|pasta|couscous|soy sauce|tortilla|pita|bagel|english/i]]) assert.ok(!ideas('', [o]).some(i => i.items.some(([x]) => re.test(x))), o);
  assert.equal(planWeek(goals[0], { out: Object.keys(OUT) }), null);
});
test('swaps keep the day on target, the list adds up, amounts read well', () => {
  const g = goals[0], w = planWeek(g, { seed: 9 }), s = swaps(w[0], 'd', g); assert.ok(s.length > 10 && !s.some(x => x.id === w[0].d[0])); const t = dayTotal({ ...w[0], d: [s[0].id, s[0].x] }); assert.ok(Math.abs(t.k - g.kcal) < g.kcal * 0.08);
  for (const x of s) assert.ok(!Object.values(w[0]).some(v => v[0] === x.id), 'a swap is never something already in that day');
  const one = [{ b: ['x', 1] }, { b: [IDEAS.find(i => i.items.some(x => x[0] === 'Egg, whole, boiled' && x[1] === 100)).id, 1] }], eggs = shopping(one).flatMap(([, l]) => l).find(r => r.label === 'Eggs'); assert.equal(eggs.amount, '2');
  assert.equal(words(foodOf('Milk, 2%'), 366), '1½ cups, 366 g'); assert.equal(words(foodOf('Oats, dry'), 60), '¾ cup, 60 g'); assert.equal(words(foodOf('Egg, whole, boiled'), 100), '2 eggs, 100 g'); assert.equal(words(foodOf('Olive oil'), 5), '1 tsp, 5 g');
  for (const i of IDEAS) for (const [x, g] of i.items) assert.doesNotMatch(words(foodOf(x), g), /tomatos|glasss|pattys|^1 cups|¼ fruit|medium thigh,.*2/, `${i.id} ${x}`);
  assert.equal(unitFor('tomato', 2), 'tomatoes'); assert.equal(unitFor('cups', 1), 'cup'); assert.equal(before('Chicken breast, grilled, skinless', 120), 'about 160 g raw'); assert.equal(before('White rice, cooked', 158), 'about 55 g dry'); assert.equal(before('Banana', 126), '');
});
test('home dishes are bought as what goes into them, and the parts add up to the dish', () => {
  const kcal = { 'Red lentils, dry': 358, 'Chicken thighs, raw, skinless': 121 }; for (const [dish, parts] of Object.entries(PARTS)) { const k = parts.reduce((t, [x, g]) => t + (kcal[x] ?? foodOf(x).k) * g, 0); assert.ok(Math.abs(k - foodOf(dish).k) < foodOf(dish).k * 0.15, `${dish} ${k}`); }
  const i = IDEAS.find(x => x.items.some(y => y[0] === 'Tandoori chicken')), list = shopping([{ d: [i.id, 1] }]).flatMap(([a, l]) => l.map(r => `${a}: ${r.label} ${r.amount}`)); assert.ok(list.includes('Meat and fish: Chicken thighs, raw, skinless 200 g'), list.join('; ')); assert.ok(!list.some(x => /Dishes/.test(x)));
});
