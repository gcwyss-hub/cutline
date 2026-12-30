// Meal ideas and the week's plan: only the sums, so they can be tested without a screen.
import { FOODS } from './foods.js';
import { IDEAS } from './ideas.js';
import { round } from './calc.js';

const NUT = ['k', 'p', 'c', 'f', 'fi'], F = new Map(FOODS.map(f => [f.n, f])), BY = new Map(IDEAS.map(i => [i.id, i]));
export const foodOf = name => F.get(name), ideaOf = id => BY.get(id);
export const totals = (i, x = 1) => i.items.reduce((t, [name, g]) => { for (const k of NUT) t[k] += (F.get(name)[k] ?? 0) * g * x / 100; t.g += g * x; return t; }, { k: 0, p: 0, c: 0, f: 0, fi: 0, g: 0 });
const T = new Map(IDEAS.map(i => [i.id, totals(i)]));

/* ---------- foods to leave out ---------- */
const has = re => new Set(FOODS.map(f => f.n).filter(x => re.test(x)));
const PLANT = /almond milk|soy milk|oat milk|coconut|peanut butter/i;
export const OUT = {
  meat: ['Meat', has(/chicken|turkey|beef|lamb|mutton|steak|big mac|burger|whopper|hot dog|mcmuffin|mcnuggets|burrito supreme/i)],
  beef: ['Beef', has(/beef|steak|big mac|burger|whopper|hot dog/i)],
  fish: ['Fish', has(/salmon|tilapia|shrimp|tuna|cod,/i)],
  eggs: ['Eggs', has(/\begg|mayonnaise/i)],
  dairy: ['Dairy', new Set([...has(/whey|yogurt|cottage|milk|cheese|paneer|feta|parmesan|mozzarella|cream|kefir|butter|ghee|dahi|raita|lassi|chai|kheer|makhani|tikka masala|tandoori|biryani|naan|latte|pizza/i)].filter(x => !PLANT.test(x)))],
  nuts: ['Nuts', has(/almond|cashew|walnut|peanut|granola|energy bar|butter chicken|butter masala|tikka masala/i)],
  wheat: ['Wheat', has(/roti|paratha|naan|puri|bread|bagel|tortilla|pita|english muffin|couscous|pasta|soy sauce|samosa|pizza|sandwich|burger|big mac|mc|whopper|sub,|hot dog|granola/i)],
};
export const allowed = (i, out = []) => !i.items.some(([name]) => out.some(o => OUT[o]?.[1].has(name)));
export const ideas = (kind, out) => IDEAS.filter(i => (!kind || i.kind.includes(kind)) && allowed(i, out)).sort((a, b) => kind ? (b.kind[0] === kind) - (a.kind[0] === kind) : 0);

/* ---------- a plan for the week ---------- */
export const SLOTS = [['b', 0, 'Breakfast'], ['l', 1, 'Lunch'], ['d', 2, 'Dinner'], ['s', 3, 'Snack'], ['x', 3, 'Second snack']];
const STEP = [0.75, 1, 1.25, 1.5, 2], random = seed => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
const poolFor = (slot, out) => { const main = slot === 's' || slot === 'x' ? i => ['s', 'm'].includes(i.kind[0]) : i => i.kind.includes(slot); return IDEAS.filter(i => main(i) && allowed(i, out)); };
export const dayTotal = d => SLOTS.reduce((t, [s]) => { const i = d?.[s] && T.get(d[s][0]); if (i) for (const k of NUT) t[k] += i[k] * d[s][1]; return t; }, { k: 0, p: 0, c: 0, f: 0, fi: 0 });
const miss = (k, p, f, goal) => Math.abs(k - goal.kcal) / goal.kcal * 14 + Math.max(0, goal.protein - p) / goal.protein * 12 + (Math.max(0, f - goal.fat * 1.2) * 2 + Math.max(0, goal.fat * 0.85 - f) * 5) / goal.fat, cost = (t, goal) => miss(t.k, t.p, t.f, goal);
// The best portions for these meals, out of every mix of portion sizes. Normal portions win when it is close.
function portions(pick, goal, big) {
  const slots = Object.keys(pick), steps = big ? STEP : STEP.slice(0, 4), part = slots.map(s => { const t = T.get(pick[s].id); return steps.map(x => [t.k * x, t.p * x, t.f * x, Math.abs(x - 1) * 0.16]); }), now = []; let c = Infinity, at;
  const walk = (n, k, p, f, extra) => { if (n === slots.length) { const v = miss(k, p, f, goal) + extra; if (v < c) { c = v; at = [...now]; } return; } for (let j = 0; j < steps.length; j++) { const v = part[n][j]; now[n] = steps[j]; walk(n + 1, k + v[0], p + v[1], f + v[2], extra + v[3]); } };
  walk(0, 0, 0, 0, 0); return { c, d: Object.fromEntries(slots.map((s, j) => [s, [pick[s].id, at[j]]])) };
}
export function planWeek(goal, { out = [], seed = 1, days = 7 } = {}) {
  const rand = random(seed), used = new Map(), slots = ['b', 'l', 'd', 's', ...(goal.kcal >= 2700 ? ['x'] : [])], pools = Object.fromEntries(slots.map(s => [s, poolFor(s, out)])), week = [];
  if (['b', 'l', 'd', 's'].some(s => !pools[s].length)) return null;
  // A lot of protein on few calories needs leaner meals, so then the leaner of two random ones is taken.
  const lean = goal.protein * 4 / goal.kcal > 0.34, share = i => T.get(i.id).p / T.get(i.id).k, draw = l => { const a = l[Math.floor(rand() * l.length)]; if (!lean) return a; const b = l[Math.floor(rand() * l.length)]; return share(b) > share(a) ? b : a; };
  for (let d = 0; d < days; d++) {
    let best = null;
    for (let t = 0; t < (goal.kcal > 3000 ? 40 : lean ? 400 : 150); t++) {
      const pick = {}, names = new Set(); let again = 0;
      for (const s of slots) { let i; for (let k = 0; k < 6; k++) { i = draw(pools[s]); if (!names.has(i.id) && !(used.get(i.id) > 0 && k < 5)) break; } if (names.has(i.id)) again += 3; names.add(i.id); pick[s] = i; again += used.get(i.id) ?? 0; }
      const p = portions(pick, goal, goal.kcal > 3000); p.c += again * 0.5; if (!best || p.c < best.c) best = p;
    }
    for (const s of slots) used.set(best.d[s][0], (used.get(best.d[s][0]) ?? 0) + 1);
    week.push(best.d);
  }
  return week;
}
// Every other meal for one slot, each at the portion that suits the rest of that day best.
export function swaps(d, slot, goal, out = []) {
  const steps = goal.kcal > 3000 ? STEP : STEP.slice(0, 4);
  return poolFor(slot, out).filter(i => !Object.values(d).some(v => v[0] === i.id)).map(i => steps.map(x => ({ id: i.id, x, c: cost(dayTotal({ ...d, [slot]: [i.id, x] }), goal) + Math.abs(x - 1) * 0.16 })).sort((a, b) => a.c - b.c)[0]).sort((a, b) => a.c - b.c);
}

/* ---------- amounts in words, and what to buy ---------- */
// The table names foods the way they were measured. In a recipe the plain word reads better.
const PLAIN = { 'Egg, whole, boiled': 'Eggs', 'Egg whites, liquid': 'Egg whites', 'Egg whites, cooked': 'Egg whites', 'Chicken breast, grilled, skinless': 'Chicken breast, cooked weight', 'Chicken thigh, grilled, skinless': 'Chicken thigh, cooked weight', 'Shrimp, boiled': 'Shrimp, cooked weight', 'Salmon, baked, no oil': 'Salmon, cooked weight', 'Tuna, canned in water, drained': 'Canned tuna, drained', 'Sirloin steak, lean, grilled': 'Sirloin steak, cooked weight' };
export const plain = name => PLAIN[name] ?? name;
const PART = { 0.25: '¼', 0.5: '½', 0.75: '¾' }, count = t => { const w = Math.floor(t + 1e-9), r = round(t - w, 2); return `${w || ''}${PART[r] ?? ''}` || '0'; };
export const MANY = /^((medium|large|small) )?(cup|egg|slice|scoop|banana|tomato|roti|clove|date|cake|bagel|muffin|container|kiwi|orange|avocado|guava|fillet|patty|steak|glass|white|sheet|block|thigh|breast|spear|pita)$/;
const ODD = { patty: 'patties', tomato: 'tomatoes', glass: 'glasses' };
export const unitFor = (u, q) => { const one = u.replace(/^(cup|slice|spear)s$/, '$1'); return q > 1 && MANY.test(one) ? one.replace(/\w+$/, w => ODD[w] ?? `${w}s`) : one; };
export function words(f, g) {
  const m = /^(\d+)(?:\/(\d+))? (.+)$/.exec(f.s), gram = `${round(g)} g`; if (!m || m[3] === 'g' || m[3] === 'patty' || /^\d+ g /.test(f.s)) return gram;
  let total = g / f.g * (m[1] / (m[2] ?? 1)); if (m[3] === 'tbsp' && total < 0.9) { m[3] = 'tsp'; total *= 3; }
  const near = Math.round(total * 4) / 4; if (!near || Math.abs(near - total) / total > 0.08) return gram;
  return `${count(near)} ${unitFor(m[3].replace(/ \(.*\)$/, ''), near)}, ${gram}`;
}
// Plans use cooked weights, shops sell raw and dry. label, weight to buy for 1 g on the plate, grams in one piece when it is counted.
const BUY = {
  'Chicken breast, grilled, skinless': ['Chicken breast, raw', 1.35], 'Chicken thigh, grilled, skinless': ['Chicken thighs, raw, skinless', 1.35], 'Chicken, ground, cooked': ['Ground chicken, raw', 1.35], 'Turkey, ground, cooked': ['Ground turkey, raw', 1.35],
  'Beef, ground, cooked': ['Ground beef, raw', 1.35], 'Beef, 95% lean ground, cooked': ['Extra lean ground beef, raw', 1.35], 'Sirloin steak, lean, grilled': ['Sirloin steak, raw', 1.35], 'Salmon, baked, no oil': ['Salmon, raw', 1.25], 'Salmon, grilled in oil': ['Salmon, raw', 1.25],
  'Tilapia, grilled': ['Tilapia, raw', 1.25], 'Cod, baked': ['Cod, raw', 1.25], 'Shrimp, boiled': ['Shrimp, raw, peeled', 1.25], 'White rice, cooked': ['White rice, dry', 0.36], 'Brown rice, cooked': ['Brown rice, dry', 0.38], 'Pasta, cooked': ['Pasta, dry', 0.45], 'Quinoa, cooked': ['Quinoa, dry', 0.36],
  'Couscous, cooked': ['Couscous, dry', 0.4], 'Rice noodles, cooked': ['Rice noodles, dry', 0.4], 'Potato, boiled': ['Potatoes', 1.05], 'Sweet potato, baked': ['Sweet potatoes', 1.25], 'Lentils, boiled': ['Lentils, dry', 0.42], 'Chickpeas, boiled': ['Chickpeas, canned, drained', 1], 'Kidney beans, boiled': ['Kidney beans, canned, drained', 1],
  'Black beans, boiled': ['Black beans, canned, drained', 1], 'Egg, whole, boiled': ['Eggs', 1, 50], 'Egg, fried in butter': ['Eggs', 0.93, 50], 'Egg whites, cooked': ['Egg whites, carton', 1.05], 'Egg whites, liquid': ['Egg whites, carton', 1], 'Green peas, cooked': ['Green peas, frozen', 1], 'Sweet corn, cooked': ['Sweet corn, frozen or canned', 1], 'Edamame, shelled, cooked': ['Edamame, shelled, frozen', 1],
  'Dahi / yogurt, whole milk': ['Plain yogurt, whole milk', 1], 'Garlic, raw': ['Garlic cloves', 1, 3], 'Lemon juice': ['Lemons', 1, 45], 'Popcorn, air popped': ['Popcorn kernels', 1],
  Banana: ['Bananas', 1, 126], Apple: ['Apples', 1, 200], Orange: ['Oranges', 1, 154], Kiwi: ['Kiwis', 1, 69], Pear: ['Pears', 1, 178], Peach: ['Peaches', 1, 150], Avocado: ['Avocados', 1, 150], Tomato: ['Tomatoes', 1, 125], 'Onion, raw': ['Onions', 1, 110], 'Red bell pepper': ['Red bell peppers', 1, 119], 'Carrot, raw': ['Carrots', 1, 61], 'Zucchini, raw': ['Zucchini', 1, 196],
  'Roti / chapati, with a little fat': ['Roti', 1, 52], 'Roti / chapati, no fat': ['Roti', 1, 40], 'Bread, whole wheat': ['Whole wheat bread, slices', 1, 36], 'Tortilla, whole wheat': ['Whole wheat tortillas', 1, 45], 'Pita, whole wheat': ['Whole wheat pitas', 1, 64], 'English muffin, whole wheat': ['Whole wheat English muffins', 1, 66], 'Bagel, whole wheat': ['Whole wheat bagels', 1, 105], 'Rice cake': ['Rice cakes', 1, 9],
};
// Home dishes are bought as what goes into them, for 1 g of the finished dish. The recipes give the same amounts.
export const PARTS = {
  'Rajma curry': [['Kidney beans, boiled', 100 / 225], ['Onion, raw', 40 / 225], ['Tomato', 60 / 225], ['Olive oil', 9 / 225]], 'Chole / chana masala': [['Chickpeas, boiled', 90 / 200], ['Onion, raw', 30 / 200], ['Tomato', 50 / 200], ['Olive oil', 7 / 200]],
  'Dal, thick': [['Red lentils, dry', 65 / 200], ['Olive oil', 7 / 200]], 'Tandoori chicken': [['Chicken thighs, raw, skinless', 200 / 150], ['Dahi / yogurt, whole milk', 30 / 150], ['Olive oil', 7 / 150]], 'Raita, plain': [['Dahi / yogurt, whole milk', 100 / 150], ['Cucumber', 50 / 150]],
};
const AISLE = [['Meat and fish', /chicken breast|chicken thigh|ground|steak|salmon|tilapia|cod|shrimp|tuna|turkey|jerky/i], ['Dishes to make or buy', /curry|masala|chole|rajma|dal\b|dal,|biryani|saag|sabzi|gobi|tandoori|butter chicken|rogan|palak|bhurji|raita|dosa|idli|naan|paratha/i],
  ['Eggs, dairy and soy', /egg|milk|yogurt|dahi|cheese|cottage|paneer|feta|parmesan|mozzarella|cream|kefir|^butter|ghee|tofu|tempeh|edamame/i], ['Bread, grains and beans', /chickpeas|kidney beans|black beans|lentils|oats|rice|pasta|noodles|bread|roti|tortilla|pita|muffin|bagel|quinoa|couscous|granola|popcorn/i], ['Fruit and vegetables', /banana|apple|orange$|oranges|kiwi|pear|peach|avocado|tomato|onion|pepper|carrot|zucchini|berries|cherries|mango|grape|melon|papaya|guava|pineapple|pomegranate|broccoli|spinach|cucumber|cauliflower|lettuce|mushroom|kale|beans, raw|asparagus|cabbage|potato|ginger|garlic|lemon|peas|corn, frozen/i],
  ['Everything else', /./]];
// What to weigh out before cooking, for foods the plan counts cooked.
export const before = (name, g) => { const [label, x, one] = BUY[name] ?? []; return !x || one || Math.abs(x - 1) < 0.1 ? '' : `about ${Math.max(5, Math.round(g * x / 5) * 5)} g ${/, dry/.test(label) ? 'dry' : 'raw'}`; };
const WET = /^(milk|almond milk|soy milk|oat milk|coconut water|kefir|orange juice|olive oil)/i;
export function shopping(days) {
  const sum = new Map(), put = (name, g) => { if (/^coffee/i.test(name)) return; if (PARTS[name]) return PARTS[name].forEach(([x, share]) => put(x, g * share)); const [label, x, one] = BUY[name] ?? [name.replace(/ \/ .*/, ''), 1], at = sum.get(label) ?? { label, g: 0, one }; at.g += g * x; sum.set(label, at); };
  for (const d of days) for (const [s] of SLOTS) { const i = d?.[s] && ideaOf(d[s][0]); if (i) for (const [name, g] of i.items) put(name, g * d[s][1]); }
  const amount = r => r.one ? `${Math.max(1, Math.ceil(r.g / r.one - 0.1))}` : r.g >= 1000 ? `${round(r.g / 1000, 1)} ${WET.test(r.label) ? 'litres' : 'kg'}` : `${Math.max(5, Math.round(r.g / (r.g < 60 ? 5 : 10)) * (r.g < 60 ? 5 : 10))} ${WET.test(r.label) ? 'ml' : 'g'}`;
  const rows = [...sum.values()].map(r => ({ ...r, amount: amount(r), aisle: AISLE.find(([, re]) => re.test(r.label))[0] }));
  return AISLE.map(([a]) => [a, rows.filter(r => r.aisle === a).sort((x, y) => x.label.localeCompare(y.label))]).filter(([, l]) => l.length);
}
