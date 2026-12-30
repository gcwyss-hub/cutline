import test from 'node:test';
import assert from 'node:assert/strict';
// The photo code sits on top of the screen code, which expects a page. These tests only use the parts that check numbers.
globalThis.document ??= { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], body: { append() {} } };
delete globalThis.BroadcastChannel;                                                                         // an open channel would keep the test run alive
const { check, spread, handText } = await import('../js/ai.js');
const one = o => ({ name: 'Dal', saved: '', amount: '1 katori', grams: 150, low: 120, high: 190, kcal: 160, protein: 9, carbs: 21, fat: 4.5, cooking_fat: 3, fibre: 7, ...o }), read = (items, rest = {}) => check(JSON.stringify({ problem: '', items, question: '', answers: [], ...rest }));

test('a clean answer comes through unchanged', () => { const { items: [d], problem } = read([one()]); assert.equal(problem, ''); assert.deepEqual([d.n, d.g, d.k, d.p, d.c, d.f, d.fi], ['Dal', 150, 160, 9, 21, 4.5, 7]); assert.ok(d.lo < 1 && d.hi > 1); });
test('an answer pasted with words around it still works', () => assert.equal(check(`Here you go:\n\`\`\`json\n${JSON.stringify({ items: [one()] })}\n\`\`\`\nEnjoy!`).items.length, 1));
test('impossible numbers are pulled back to something possible', () => {
  const [a] = read([one({ grams: 100, protein: 90, carbs: 90, fat: 20 })]).items; assert.ok(a.p + a.c + a.f <= 100.001);
  assert.ok(read([one({ kcal: 99999 })]).items[0].k <= 150 * 9); assert.ok(read([one({ kcal: 0 })]).items[0].k > 100); assert.ok(read([one({ kcal: null })]).items[0].k > 100);
});
test('rows with no name, no weight or an absurd weight are dropped', () => assert.equal(read([one(), one({ name: ' ' }), one({ grams: 0 }), one({ grams: -5 }), one({ grams: 90000 }), one({ grams: 'lots' }), null]).items.length, 1));
test('nonsense is refused, a stated problem is passed on', () => { for (const bad of ['', 'no idea', '{"items":3}', '{"items":[]}', '[1,2]', '{']) assert.throws(() => check(bad)); assert.equal(read([], { problem: 'Too dark to see' }).problem, 'Too dark to see'); });
test('a question needs at least two answers to tap', () => { assert.equal(read([one()], { question: 'In ghee?', answers: ['Yes'] }).question, ''); assert.deepEqual(read([one()], { question: 'In ghee?', answers: ['Yes', 'No'] }).answers, ['Yes', 'No']); });
test('an untouched photo guess is shown as at least a quarter either way, a label as 5%', () => { const r = o => spread(read([one({ low: 149, high: 151, ...o }), one({ low: 149, high: 151, ...o })]).items).map(Math.round); assert.deepEqual(r({}), [240, 400]); assert.deepEqual(r({ label: true }), [304, 336]); });
test('counted cooking fat is never more than the fat itself', () => { assert.equal(read([one({ cooking_fat: 50 })]).items[0].cf, 4.5); assert.equal(read([one({ cooking_fat: undefined })]).items[0].cf, 0); });
test('the likely range holds the total', () => { const [lo, hi] = spread([{ k: 500, lo: 1, hi: 1 }, { k: 100, lo: 1, hi: 1 }]); assert.deepEqual([lo, hi], [570, 630]); const [l2, h2] = spread([{ k: 400, lo: 0.7, hi: 1.4 }]); assert.deepEqual([Math.round(l2), Math.round(h2)], [280, 560]); });
test('the by-hand question carries the note and the example passes its own check', () => { const t = handText({ meal: 'Lunch', note: 'ate half', names: ['Roti'] }); assert.match(t, /ate half/); assert.equal(check(t.slice(t.lastIndexOf('{"problem"'))).items.length, 1); });
