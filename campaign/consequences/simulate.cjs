'use strict';
const assert = require('node:assert/strict');

// Uses the same model for ordered breadth-first search and seeded walks.
// Keep traces private when the supplied model contains unpublished choices.
function simulate(model, {depth = 6, budget = 256, seed = 63, walks = 12, steps = 12} = {}) {
  for (const n of [depth, budget, seed, walks, steps]) assert(Number.isSafeInteger(n) && n >= 0);
  assert(budget > 0);
  let rng = seed >>> 0;
  const choose = n => ((rng = (Math.imul(1664525, rng) + 1013904223) >>> 0) / 2**32 * n) | 0;
  const queue = [[]], coverage = new Map(), failures = new Map();
  let count = 0, replayed = 0, sampled = 0, full = false;
  function fail(path, error, phase) {
    const reason = error.message || String(error);
    const old = failures.get(reason);
    if (!old || path.length < old.path.length) failures.set(reason, {reason, path, phase});
  }
  function inspect(path, phase) {
    try {
      const replay = () => path.reduce((s, id) => model.advance(s, id), model.initial());
      const s = replay();
      const before = structuredClone(s);
      const legal = model.actions(s);
      assert.deepEqual(s, before, 'Enumeration changed state');
      assert.equal(new Set(legal).size, legal.length, 'Duplicate option');
      if (!legal.length && !model.terminal?.(s)) throw Error('No legal exit');
      model.verify(s, path);
      const restored = model.restore ? model.restore(s, path) : replay();
      assert.deepEqual(restored, before, 'Replay changed state');
      assert.deepEqual(model.actions(restored), legal, 'Replay changed options');
      replayed++;
      if (path.length) {
        const id = path.at(-1);
        coverage.set(id, (coverage.get(id) || 0) + 1);
      }
      return legal;
    } catch (e) {
      fail(path, e, phase);
      return [];
    }
  }
  while (count < queue.length) {
    const path = queue[count++];
    const options = inspect(path, 'breadth');
    if (path.length < depth) for (const id of options) {
      if (queue.length >= budget) { full = true; break; }
      queue.push([...path, id]);
    }
  }
  for (let run = 0; run < walks; run++) {
    let path = [];
    for (let i = 0; i <= steps; i++) {
      const legal = inspect(path, 'seeded');
      sampled++;
      if (!legal.length || i === steps) break;
      path = [...path, legal[choose(legal.length)]];
    }
  }
  return {seed, depth, count, truncated:full, sampled, replayed,
    coverage:Object.fromEntries(coverage), failures:[...failures.values()]};
}
module.exports = {simulate};
