import test from 'node:test';
import assert from 'node:assert/strict';
import { advice, softFloor, suggestKcal, suggestMacros, maintenance, minGoal, lossRate, settled } from '../js/coach.js';
import { addDays } from '../js/calc.js';
const start = '2026-12-29', cfg = { phase: 'cut', start, weeks: 6, startKg: 75, goalKg: 72, kcal: 2200, lastBackup: '2099-01-01' };
const make = (n, perWeek, more = () => ({})) => Array.from({ length: n }, (_, i) => ({ day: addDays(start, i), kg: 75 - perWeek * i / 7, kcal: 2200, sleep: 7.5, ...more(i) }));
const ids = (days, n, o = {}) => advice({ cfg: { ...cfg, ...o.cfg }, today: addDays(start, n), days, lastPhoto: '2099-01-01', ...o }).map(a => a.id);

test('targets', () => {
  assert.equal(maintenance({ kg: 75, cm: 178, age: 28 }), 2680); assert.equal(suggestKcal(2680), 2200); assert.equal(suggestKcal(1600), 1500);
  assert.deepEqual(suggestMacros(2200, 75), { protein: 180, fat: 61, carbs: 233 }); assert.equal(softFloor(75), 1790); assert.equal(minGoal(178), 58.6);
});
test('a cut on plan gets no warnings', () => { assert.deepEqual(ids(make(25, 0.5), 24), []); });
test('no verdict on speed in the first two weeks, however fast it looks', () => { assert.deepEqual(ids(make(12, 2), 11), ['water']); });
test('too fast is caught after two checks, and much too fast at once', () => {
  assert.ok(ids(make(28, 0.85), 27).includes('fast'));
  assert.equal(advice({ cfg, today: addDays(start, 27), days: make(28, 1.3), lastPhoto: '2099-01-01' }).find(a => a.id === 'fast').act.to, 500);
});
test('slow only suggests less food when food is logged and the floor allows it', () => {
  assert.ok(ids(make(28, 0.02), 27).includes('slow'));
  assert.ok(ids(make(28, 0.02, i => ({ kcal: i % 2 ? 2200 : 0 })), 27).includes('log'));
  assert.ok(!ids(make(28, 0.02), 27, { cfg: { kcal: 1800 } }).includes('slow'));
});
test('eating too little is flagged, and eating to plan is not', () => {
  assert.ok(ids(make(10, 0.5, i => ({ kcal: i > 5 ? 1500 : 2200 })), 9).includes('low'));
  assert.ok(!ids(make(10, 0.5, i => ({ kcal: i > 8 ? 1500 : 2200 })), 9).includes('low'));
});
test('health answers come before everything else', () => {
  const d = make(43, 0.5); d[40].checkin = { scores: {}, flags: ['faint'] };
  assert.equal(ids(d, 42)[0], 'stop'); assert.equal(ids(d, 42)[1], 'finish');
});
test('the cut ends on its date, and early if weight goes a kilo under', () => {
  assert.ok(!ids(make(42, 0.4), 41).includes('finish')); assert.ok(ids(make(43, 0.4), 42).includes('finish')); assert.ok(ids(make(35, 1), 34).includes('finish'));
});
test('two poor check-ins, short sleep and slipping lifts each speak up', () => {
  const d = make(20, 0.5, () => ({ sleep: 6 })); for (const i of [6, 13]) d[i].checkin = { scores: { energy: 1, mood: 0, hunger: 3 }, flags: [] };
  const got = ids(d, 19, { lifts: [99, 94, 93] }); for (const id of ['break', 'sleep', 'strength']) assert.ok(got.includes(id), id);
});
test('speed needs ten weigh-ins over two weeks', () => { assert.equal(lossRate(make(9, 0.5), addDays(start, 20)), null); assert.ok(Math.abs(lossRate(make(21, 0.5), addDays(start, 20)) - 0.68) < 0.03); });
test('the first week is water, so it never counts towards speed', () => {
  const water = i => ({ kg: 75 - Math.min(i, 6) * 0.3 - 0.5 * i / 7 }), d = make(20, 0.5, water);
  assert.equal(settled(start, d)[0].day, addDays(start, 7)); assert.equal(settled(null, d).length, 20);
  assert.ok(!ids(d, 19).includes('fast')); assert.ok(!ids(make(29, 0.5, water), 28).includes('fast'));
});
test('a week off the cut answers the poor check-ins that led to it', () => {
  const d = make(20, 0.5); for (const i of [6, 13]) d[i].checkin = { scores: { energy: 1, mood: 0, hunger: 3 }, flags: [] };
  assert.ok(ids(d, 19).includes('break')); assert.ok(!ids(d, 19, { cfg: { rested: addDays(start, 14) } }).includes('break'));
});
test('a big first week followed by a slow one is not called a stall', () => {
  const d = make(29, 0, i => ({ kg: i < 8 ? 80 - 1.8 * i / 7 : 78.2 - 0.1 * (i - 7) / 7 }));
  assert.ok(!ids(d.slice(0, 22), 21, { cfg: { startKg: 80, goalKg: 76 } }).includes('slow'));
  assert.ok(ids(make(35, 0.02), 34).includes('slow')); assert.ok(!ids(make(35, 0.02), 34, { cfg: { rested: addDays(start, 21) } }).includes('slow'));
});
