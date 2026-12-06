import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAllowed, checkFeasible, draw, isValidAssignment, makeDrawId, ID_ALPHABET, DrawError, secureRandomInt,
} from '../js/draw.js';

const names = (n) => Array.from({ length: n }, (_, i) => `P${i}`);
const permOf = (nms, pairs) => pairs.map((p) => nms.indexOf(p.kap));

// T-01 (F-11, F-15, F-18)
test('T-01: 10 people, 3 couples, 1000 draws obey every rule', () => {
  const nms = names(10);
  const couples = [[nms[0], nms[1]], [nms[2], nms[3]], [nms[4], nms[5]]];
  const allowed = buildAllowed(nms, { couples });
  for (let i = 0; i < 1000; i++) {
    const { pairs } = draw(nms, allowed);
    assert.equal(pairs.length, 10);
    assert.equal(new Set(pairs.map((p) => p.ad)).size, 10);
    assert.equal(new Set(pairs.map((p) => p.kap)).size, 10);
    for (const p of pairs) assert.notEqual(p.ad, p.kap);
    for (const [a, b] of couples) {
      const x = pairs.find((p) => p.ad === a);
      const y = pairs.find((p) => p.ad === b);
      assert.notEqual(x.kap, b);
      assert.notEqual(y.kap, a);
    }
  }
});

// T-02
test('T-02: 30 people, 10 couples, 20 exclusions in under 200 ms', () => {
  const nms = names(30);
  const couples = Array.from({ length: 10 }, (_, i) => [nms[2 * i], nms[2 * i + 1]]);
  const exclusions = [];
  for (let i = 0; i < 20; i++) exclusions.push([nms[(i * 7) % 30], nms[(i * 11 + 3) % 30]]);
  const allowed = buildAllowed(nms, { couples, exclusions });
  const t0 = performance.now();
  const { pairs } = draw(nms, allowed);
  assert.ok(performance.now() - t0 < 200);
  assert.ok(isValidAssignment(allowed, permOf(nms, pairs)));
});

// T-03
test('T-03: 3 people where two are a couple is impossible', () => {
  const nms = ['A', 'B', 'C'];
  const allowed = buildAllowed(nms, { couples: [['A', 'B']] });
  const r = checkFeasible(nms, allowed);
  assert.equal(r.ok, false);
  assert.equal(r.code, 'no-matching');
  assert.throws(() => draw(nms, allowed), DrawError);
});

// T-04
test('T-04: someone with everybody else excluded is named', () => {
  const nms = ['Kata', 'Dani', 'Bogi'];
  const allowed = buildAllowed(nms, { exclusions: [['Kata', 'Dani'], ['Kata', 'Bogi']] });
  const r = checkFeasible(nms, allowed);
  assert.deepEqual([r.ok, r.code, r.names], [false, 'no-target', ['Kata']]);
});

test('nobody can draw Kata is reported', () => {
  const nms = ['Kata', 'Dani', 'Bogi'];
  const allowed = buildAllowed(nms, { exclusions: [['Dani', 'Kata'], ['Bogi', 'Kata']] });
  const r = checkFeasible(nms, allowed);
  assert.deepEqual([r.ok, r.code, r.names], [false, 'no-source', ['Kata']]);
});

// T-05 uniformity
test('T-05: 4 people, 2 couples, 100000 draws are uniform over the 4 results', () => {
  const nms = ['A', 'B', 'C', 'D'];
  const allowed = buildAllowed(nms, { couples: [['A', 'B'], ['C', 'D']] });
  const counts = new Map();
  const N = 100000;
  for (let i = 0; i < N; i++) {
    const { pairs } = draw(nms, allowed);
    const key = pairs.map((p) => p.kap).join('');
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  assert.equal(counts.size, 4);
  for (const c of counts.values()) assert.ok(Math.abs(c / N - 0.25) < 0.01, `share ${c / N}`);
});

test('tight constraints still produce a valid draw (fallbacks)', () => {
  // A single valid cycle shape: everyone may only draw the next person.
  const nms = names(12);
  const exclusions = [];
  for (let a = 0; a < 12; a++) for (let b = 0; b < 12; b++) if (a !== b && b !== (a + 1) % 12) exclusions.push([nms[a], nms[b]]);
  const allowed = buildAllowed(nms, { exclusions });
  const r = draw(nms, allowed, { maxTries: 50 });
  assert.notEqual(r.method, 'rejection');
  assert.ok(isValidAssignment(allowed, permOf(nms, r.pairs)));
  for (let a = 0; a < 12; a++) assert.equal(r.pairs[a].kap, nms[(a + 1) % 12]);
});

test('matching fallback alone gives a valid result', () => {
  const nms = names(8);
  const allowed = buildAllowed(nms, {});
  const r = draw(nms, allowed, { maxTries: 0 });
  assert.ok(isValidAssignment(allowed, permOf(nms, r.pairs)));
});

test('isValidAssignment rejects broken results', () => {
  const allowed = buildAllowed(['A', 'B', 'C'], {});
  assert.equal(isValidAssignment(allowed, [1, 2, 0]), true);
  assert.equal(isValidAssignment(allowed, [0, 1, 2]), false);
  assert.equal(isValidAssignment(allowed, [1, 1, 0]), false);
  assert.equal(isValidAssignment(allowed, [1, 2]), false);
});

test('draw ids use the unambiguous alphabet', () => {
  assert.equal(/[01OIL]/.test(ID_ALPHABET), false);
  for (let i = 0; i < 500; i++) assert.match(makeDrawId(), /^[A-HJKMNP-Z2-9]{4}$/);
});

test('secureRandomInt stays in range and is roughly uniform', () => {
  const c = [0, 0, 0];
  for (let i = 0; i < 30000; i++) c[secureRandomInt(3)]++;
  for (const x of c) assert.ok(Math.abs(x / 30000 - 1 / 3) < 0.02);
  assert.throws(() => secureRandomInt(0));
});
