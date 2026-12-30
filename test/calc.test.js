import test from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../js/calc.js';
const near = (a, b, e = 0.01) => assert.ok(Math.abs(a - b) <= e, `${a} is not within ${e} of ${b}`);
const run = (n, f) => Array.from({ length: n }, (_, i) => ({ day: c.addDays('2026-12-29', i), ...f(i) }));

test('days cross the new year, leap days and clock changes', () => {
  assert.equal(c.addDays('2026-12-29', 42), '2027-02-09');
  assert.equal(c.addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(c.diffDays('2027-03-13', '2027-03-15'), 2);
  assert.equal(c.dayKey(new Date(2026, 11, 29, 23, 59)), '2026-12-29');
});
test('one-rep max', () => { near(c.e1rm(30, 8), 38); assert.equal(c.e1rm(100, 1), 100); assert.equal(c.e1rm(20, 15), null); assert.equal(c.e1rm(0, 5), null); });
test('trend smooths a spike, treats a gap as elapsed time and stays close to a steady cut', () => {
  const calm = run(10, () => ({ kg: 75 })), spike = c.trend([...calm, { day: c.addDays('2026-12-29', 10), kg: 76.5 }]);
  near(spike.at(-1).trend, 75 + 1.5 * (1 - Math.exp(-1 / 4)));
  near(c.trend([...calm, { day: c.addDays('2026-12-29', 29), kg: 74 }]).at(-1).trend, 74, 0.02);
  const cut = c.trend(run(42, i => ({ kg: 75 - i / 14 })));
  assert.ok(cut.at(-1).trend - cut.at(-1).kg < 0.33, 'the line lags the scale by less than a third of a kilo');
  assert.deepEqual(c.trend([]), []);
});
test('weekly rate recovers a known loss, and stays quiet on thin data', () => {
  near(c.weeklyRate(run(21, i => ({ kg: 75 - i * 0.5 / 7 }))), -0.5);
  assert.equal(c.weeklyRate(run(3, () => ({ kg: 75 }))), null);
  assert.equal(c.weeklyRate(run(5, () => ({ kg: 75 }))), null);
});
test('measured burn recovers a known burn, and needs two weeks of food', () => {
  const w = run(21, i => ({ kg: 75 - i * 0.5 / 7 }));
  near(c.measuredBurn(w, run(21, () => ({ kcal: 2200 }))), 2750, 1);
  assert.equal(c.measuredBurn(w, run(10, () => ({ kcal: 2200 }))), null);
});
test('plates', () => { assert.deepEqual(c.plates(100), { plates: [25, 15], left: 0 }); assert.deepEqual(c.plates(20), { plates: [], left: 0 }); assert.equal(c.plates(101).left, 1); });
const plan = { sets: 3, lo: 8, hi: 10, rir: 2 }, did = (kg, ...r) => r.map(reps => ({ kg, reps, done: true, t: 'n' }));
test('progression: first time, one more rep, then more weight', () => {
  assert.equal(c.setTargets([], null, plan).why, 'new');
  assert.deepEqual(c.setTargets(did(40, 10, 9, 8), null, plan).sets.map(s => s.reps), [10, 10, 8]);
  const up = c.setTargets(did(40, 10, 10, 10), null, plan);
  assert.equal(up.why, 'up'); assert.deepEqual(up.sets[0], { kg: 42.5, reps: 8 }); assert.equal(up.sets.length, 3);
  assert.equal(c.setTargets(did(40, 10, 10), null, plan).why, 'reps', 'two of three sets is not finished');
});
test('progression: a jump that is too big waits for more reps (the worked example from the research)', () => {
  const raise = { sets: 4, lo: 12, hi: 15, rir: 1 };
  assert.equal(c.setTargets(did(8, 15, 15, 15, 15), null, raise, 1).why, 'more');
  assert.equal(c.setTargets(did(8, 18, 18, 18, 18), null, raise, 1).why, 'up');
  assert.equal(c.setTargets(did(30, 8, 8, 8, 8), null, { sets: 4, lo: 6, hi: 8, rir: 2 }, 2).why, 'up');
});
test('progression: one bad day holds, two bad days go lighter', () => {
  assert.equal(c.setTargets(did(40, 8, 7, 6), null, plan).why, 'hold');
  const down = c.setTargets(did(40, 8, 7, 6), did(40, 7, 7, 6), plan);
  assert.equal(down.why, 'down'); assert.equal(down.sets[0].kg, 37.5);
});
test('progression: assisted lifts get less help, and warm-ups never count', () => {
  const help = { bw: 75, assist: true };
  assert.equal(c.setTargets(did(20, 10, 10, 10), null, plan, 2.5, help).sets[0].kg, 17.5);
  assert.equal(c.setTargets(did(20, 10, 10, 10), null, plan, 5, help).why, 'more', 'losing 5 kg of help is a 9% jump, so reps come first');
  assert.equal(c.setTargets([{ kg: 20, reps: 10, done: true, t: 'w' }], null, plan).why, 'new');
});
test('records count bodyweight, and the first session never brags', () => {
  const old = did(10, 8), s = o => ({ done: true, t: 'n', ...o });
  assert.deepEqual(c.beats(s({ kg: 10, reps: 8 }), []), []);
  assert.deepEqual(c.beats(s({ kg: 10, reps: 8 }), old), []);
  assert.deepEqual(c.beats(s({ kg: 12.5, reps: 8 }), old, { bw: 75 }), ['Heaviest', 'Best estimated max']);
  assert.ok(c.beats(s({ kg: 5, reps: 12 }), old).includes('Most reps at this weight'));
});
test('warm-ups, body fat and weeks', () => {
  assert.deepEqual(c.warmups(100, 2.5, 20).map(w => w.kg), [40, 60, 80]);
  assert.deepEqual(c.warmups(25, 2.5, 20).map(w => w.kg), [20]);
  near(c.navy({ waist: 82, neck: 38, cm: 178 }), 14.05); near(c.navy({ waist: 90, neck: 38, cm: 178 }), 20.15); assert.equal(c.navy({ waist: 30, neck: 38, cm: 178 }), null);
  assert.equal(c.weekOf('2026-12-29'), '2026-12-28'); assert.equal(c.weekOf('2027-01-03'), '2026-12-28');
});
test('resting burn matches the published formula', () => near(c.mifflin({ kg: 75, cm: 178, age: 28, sex: 'm' }), 1727.5));
