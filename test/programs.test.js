import test from 'node:test';
import assert from 'node:assert/strict';
import { PROGRAMS } from '../js/programs.js';
import { PROGRAM, LIBRARY } from '../js/program.js';
const names = new Set(LIBRARY.map(l => l.id ?? l.n ?? l.name)), sets = p => p.days.flatMap(d => d.ex).reduce((t, e) => t + e.sets, 0);

test('four plans: cut and gain, each 4 or 3 days a week', () => {
  assert.deepEqual(PROGRAMS.map(p => [p.id, p.phase, p.perWeek, p.days.length]), [['cut', 'cut', 4, 4], ['cut3', 'cut', 3, 3], ['gain', 'bulk', 4, 4], ['gain3', 'bulk', 3, 3]]);
  assert.deepEqual(PROGRAMS[0].days, PROGRAM);                                   // the one already being followed
});
test('every plan can be trained as written', () => {
  for (const p of PROGRAMS) {
    assert.deepEqual(p.byWeek.map(b => b.week), Array.from({ length: p.weeks }, (_, i) => i + 1), p.id);
    for (const b of p.byWeek) assert.ok(b.note && b.rir >= 0 && b.rir <= 3 && b.sets > 0 && b.sets <= 1, `${p.id} week ${b.week}`);
    for (const m of p.main) assert.ok(p.days.some(d => d.ex.some(e => e.id === m)), `${p.id} ${m}`);
    for (const d of p.days) {
      if (p.id !== 'cut') assert.ok(d.ex.length <= (p.perWeek === 3 ? 7 : 6), `${p.id} ${d.name}`);
      assert.equal(new Set(d.ex.map(e => e.id)).size, d.ex.length);
      for (const e of d.ex) { assert.ok(names.has(e.id), `${p.id} ${e.id}`); assert.ok(e.lo <= e.hi && e.sets >= 1 && e.sets <= 4 && e.rir >= 0 && e.rest >= 45, `${p.id} ${e.id}`); }
    }
  }
});
test('gaining asks for more work than cutting', () => {
  const [cut, cut3, gain, gain3] = PROGRAMS.map(sets); assert.ok(gain > cut && gain3 > cut3);
  const by = p => { const t = {}; for (const e of p.days.flatMap(d => d.ex)) { const l = LIBRARY.find(x => x.id === e.id); t[l.m] = (t[l.m] || 0) + e.sets; for (const m of l.m2 ?? []) t[m] = (t[m] || 0) + e.sets / 2; } return t; };
  for (const [a, b] of [[0, 2], [1, 3]]) for (const m of ['upper_chest', 'side_delts', 'lats', 'abs']) { const more = by(PROGRAMS[b])[m], less = by(PROGRAMS[a])[m]; assert.ok(a === 1 && ['lats', 'abs'].includes(m) ? more >= less : more > less, `${PROGRAMS[b].id} ${m}`); }   // full body keeps lats and abs as high on the cut as on the gain
});
