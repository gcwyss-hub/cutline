import test from 'node:test';
import assert from 'node:assert/strict';
import { checkBackup } from '../js/store.js';
const ok = { app: 'cutline', version: 1, data: { days: [{ day: '2026-12-29' }], kv: [] } };
test('a good backup passes', () => assert.equal(checkBackup(ok), ok));
test('foreign, newer and damaged files are refused before anything is touched', () => {
  assert.throws(() => checkBackup({}), /not a Cutline backup/);
  assert.throws(() => checkBackup(null), /not a Cutline backup/);
  assert.throws(() => checkBackup({ ...ok, version: 2 }), /newer version/);
  assert.throws(() => checkBackup({ ...ok, data: { days: [{}] } }), /damaged/);
  assert.throws(() => checkBackup({ ...ok, data: { nope: [] } }), /damaged/);
});
test('rows the screens could not draw are refused', () => {
  const day = '2026-12-29', w = { id: 'a', day, start: 1, ex: [{ id: 'x', sets: [] }] }, no = data => assert.throws(() => checkBackup({ ...ok, data }), /damaged/), yes = data => assert.ok(checkBackup({ ...ok, data }));
  yes({ days: [{ day, food: [{ id: 'f' }], kg: 75.2, steps: null }], workouts: [w], kv: [{ k: 'cfg', v: { kcal: 2200, habits: ['Creatine'], hide: {} } }, { k: 'active', v: w }], foods: [{ id: 'm', kind: 'meal', items: [] }], photos: [{ id: 'p', day, data: 'AAAA' }] });
  no({ days: [{ day: '' }] }); no({ days: [{ day: 'today' }] }); no({ days: [{ day, food: 'dal' }] }); no({ days: [{ day, kg: '75' }] });
  no({ workouts: [{ id: 'a', day, start: 1 }] }); no({ workouts: [{ ...w, ex: [{ id: 'x' }] }] }); no({ workouts: [{ ...w, id: 7 }] });
  no({ kv: [{ k: 'cfg', v: null }] }); no({ kv: [{ k: 'cfg', v: { kcal: 'lots' } }] }); no({ kv: [{ k: 'cfg', v: { program: [] } }] }); no({ kv: [{ k: 'active', v: {} }] });
  no({ foods: [{ id: 'm', kind: 'meal' }] }); no({ photos: [{ id: 'p', day }] });
});
