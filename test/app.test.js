import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.document ??= { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], body: { append() {} } }; document.createElement ??= () => ({ setAttribute() {}, addEventListener() {}, getContext: () => null, style: {}, classList: { add() {} } });
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} }); globalThis.addEventListener ??= () => {};
delete globalThis.BroadcastChannel; globalThis.setInterval = () => 0;                                        // an open channel or a running clock would keep the test run alive
const { readHealth } = await import('../js/today.js'), { makeEx, volume } = await import('../js/train.js'), { S } = await import('../js/state.js'), { pool, search } = await import('../js/food.js');

const say = o => readHealth(JSON.stringify(o));
test('Health text: units, commas, curly quotes', () => {
  assert.equal(say({ steps: '9,412' }).steps, 9412); assert.equal(say({ steps: '9.412' }).steps, 9412); assert.equal(say({ steps: 9412.6 }).steps, 9413); assert.equal(say({ steps: '9412.625' }).steps, 9413); assert.equal(say({ steps: '12,004.5' }).steps, 12005);
  assert.equal(say({ kg: '74,8 kg' }).kg, 74.8); assert.equal(say({ kg: '165 lb' }).kg, 74.8); assert.equal(say({ sleep: '7,5' }).sleep, 7.5);
  assert.equal(readHealth('{\u201csteps\u201d: 9412}').steps, 9412); assert.equal(readHealth('hello'), null);
});
test('search finds plurals, apostrophes and other spellings', () => {
  const has = (q, re) => assert.ok(search(q).some(f => re.test(f.n)), q);
  has('eggs', /egg/i); has('strawberry', /strawberr/i); has('strawberries', /strawberr/i); has('dahl', /dal/i); has('chapatti', /roti/i); has('prawns', /shrimp/i); has('yoghurt', /yogurt|dahi/i); has('mcdonalds', /McDonald/); has('sandwiches', /sandwich/i);
  assert.match(search('fries')[0].n, /fries/i); assert.ok(!search('peas').some(f => /peanut/i.test(f.n)));
});
test('pakora is four pieces by weight and by calories', () => { const f = pool().find(x => x.n === 'Pakora'); assert.equal(f.g, 48); assert.equal(f.k, 248); });
test('an easy week lightens the real load, and is not the new normal', () => {
  const plan = { id: 'Incline DB Press', sets: 4, lo: 6, hi: 8, rir: 1, rest: 120 }, sets = kg => Array.from({ length: 4 }, () => ({ t: 'w', kg, reps: 8, rir: 1, done: true }));
  const w = (id, day, kg, easy) => ({ id, day, start: Date.parse(day), easy, ex: [{ ...plan, sets: sets(kg) }] });
  S.workouts = [w('a', '2027-01-04', 30), w('b', '2027-01-11', 27, true)];
  const next = makeEx(plan); assert.ok(next.sets.filter(s => s.t === 'w').every(s => s.kg >= 30)); assert.equal(next.own, 1);
  S.workouts = [];
});
