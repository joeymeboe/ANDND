'use strict';
// Run via local-spell-defenses.py. Only the fixture host supplies the
// suppression zone and clock. Neither is a player command.
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {setup, point, view, cold} = require('./dm-spell-instant.cjs');
const {fixture, scene, none} = require('./spell-world/authority.cjs');
const {library} = require('./spell-engine/pilot.cjs');
const {segment} = require('../campaign/spell-replay.cjs');
const Links = require('../campaign/spell-engine/links.cjs');
const Focus = require('../campaign/spell-focus.cjs');

function prepare(h) {
  if (h.id === 'barkskin') {
    const f = setup(h, 'ally', 2);
    delete f.s.localChoice;
    f.s.units[f.other].position = point(1);
    return {...f, sceneFor: view, handlers: [h]};
  }
  const f = fixture('hero', h.id, 2, {build: () => h});
  delete f.q.decision;
  if (h.id !== 'darkvision') f.q.targets = [];
  return {...f, sceneFor: scene};
}

function run(id, rows, times, variants) {
  const h = require('../campaign/spell-levels/2/' + id + '.cjs');
  const {s, q, other, engine, handlers, sceneFor} = prepare(h);
  const {actor} = q, before = cold(s);
  const source = state => state.effects.find(e => e.spell === id);
  const journal = segment(library, sceneFor, s, handlers, {
    execute(state, cmd, draw) {
      if (cmd.kind === 'confirm') return engine.commit(state, cmd.choice, cmd.quote, null, draw);
      if (cmd.kind === 'mask') return Links.event(state, {
        kind: 'suppress', reviewed: true, revision: state.revision,
        source: source(state), by: 'zone', until: state.clock + 6
      }, draw);
      assert.equal(cmd.kind, 'advance');
      return Links.advance(state, cmd.seconds);
    }
  });
  const quote = engine.quote(s, q);
  const slots = state => state.casters[actor].pools[quote.pool].remaining;
  let record = journal.begin();
  function step(cmd) {
    record = journal.append(record, cmd, none);
    const restored = journal.restore(cold(record));
    assert.deepEqual(restored, record.state);
    assert.equal(slots(restored), slots(before) - 1);
    assert.equal(restored.turn.actions, 0);
    return restored;
  }
  const cast = step({kind: 'confirm', choice: q, quote});
  assert.equal(source(cast).until, s.clock + times.at(-1));
  let state = step({kind: 'mask'});
  const snapshots = new Map();
  for (const t of times) {
    const seconds = s.clock + t - state.clock;
    if (seconds) state = step({kind: 'advance', seconds});
    assert.equal(state.clock, s.clock + t);
    if (t === times.at(-1)) assert.equal(source(state), undefined);
    else assert.equal(Boolean(source(state).suppressed), t < 6);
    if (source(cast).concentration) {
      assert.equal(Focus.current(state, actor)?.spell, t < times.at(-1) ? id : undefined);
    }
    snapshots.set(t, state);
  }
  assert.deepEqual(s, before);
  // Bind observations to copies so innate traits and private sight facts
  // cannot affect the next case or contaminate the journal.
  const twoInputs = id === 'blur' || id === 'see-invisibility';
  const n = twoInputs ? 2 : 1;
  const seen = new Set();
  assert.equal(rows.length, variants * times.length);
  for (const row of rows) {
    assert.equal(row.length, n + (id === 'darkvision' ? 3 : 2));
    const key = JSON.stringify(row.slice(0, n + 1));
    assert(!seen.has(key), key);
    seen.add(key);
    const t = row[n], expected = row[n + 1];
    assert(snapshots.has(t), key);
    const copy = cold(snapshots.get(t));
    const subject = id === 'darkvision' ? other : actor;
    const fact = {audience: subject, stamp: copy.sceneStamp, revision: copy.revision,
      clear: true, seeable: true, permitted: true};
    if (id === 'barkskin') {
      assert.equal(h.armor(copy, other, row[0]), expected, key);
    } else if (id === 'blur') {
      const illusion = {sees: true, reliesOnSight: row[0], seesThrough: row[1]};
      copy.attackModifiers = {[other]: {[actor]: {illusion}}};
      assert.equal(h.disadvantage(copy, other, actor), expected, key);
    } else if (id === 'darkvision') {
      copy.units[other].senses = {darkvision: row[0]};
      assert.equal(h.range(copy, other), expected, key);
      const sight = feet => h.sight(copy, other, {...fact, feet, light: 'dark', magicalDarkness: false});
      assert.deepEqual(sight(expected), expected ? {light: 'dim', monochrome: true} : null, key);
      assert.equal(row[3], expected + 1);
      assert.equal(sight(row[3]), null, key);
    } else {
      const words = 'A pale figure stands beyond the door.';
      const glimpse = {...fact, feet: 60, kind: row[0], permitted: row[1], words};
      assert.deepEqual(h.sight(copy, actor, glimpse),
        expected === null ? null : {words, translucent: expected === 'translucent'}, key);
      assert.equal(h.sight(copy, actor, {...glimpse, audience: other}), null);
      assert.equal(h.sight(copy, actor, {...glimpse, revision: copy.revision - 1}), null);
    }
  }
  console.log(id, rows.length, 'cases passed');
}

const cases = JSON.parse(readFileSync(0, 'utf8'));
run('barkskin', cases.barkskin, [0, 5, 6, 3599, 3600], 5);
run('blur', cases.blur, [0, 5, 6, 59, 60], 4);
run('darkvision', cases.darkvision, [5, 6, 28799, 28800], 4);
run('see-invisibility', cases['see-invisibility'], [5, 6, 3599, 3600], 5);
