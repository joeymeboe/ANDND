'use strict';
const assert = require('node:assert/strict');
const {Area, AreaPlay: Play, AreaStore: Store, Square} = require('../campaign/game-runtime.cjs');
const {bind, synthetic, floodgate, session, engage, journey, memory} = require('../campaign/autoplay-linked.cjs');

function syntheticQuest() {
  const area = synthetic();
  const {digest, encounter, ...story} = area;
  assert.throws(() => bind(story, encounter.map, 'missing', 'Visit'), /exclusive encounter fact/);
  const play = cold => {
    const r = session(area, 3, {cold});
    assert(!Play.options(area, r.slot.play).some(o => o.verb === 'finish'));
    r.begin();
    assert.equal(engage(r), 'victory');
    r.leave();
    r.story('finish', 'home');
    r.story('confirm');
    assert.equal(r.slot.play.ending, 'home');
    assert.deepEqual(r.slot.play.history.filter(h => h.action.verb === 'victory').map(h => h.audience),
      [['hero', 'ally']]);
    assert.equal(r.slot.play.history.filter(h => h.action.verb === 'confirm').length, 1);
    Store.inspect(Area.copy(r.slot), true);
    return r;
  };
  const warm = play(false), cold = play(true);
  assert.deepEqual(cold.slot, warm.slot);
  assert.deepEqual(cold.actions, warm.actions);
  assert.equal(cold.restarts.length, cold.actions.length);
  for (const stage of ['shield', 'aim', 'story-choice']) assert(cold.restarts.includes(stage));
  for (const who of ['hero', 'ally']) {
    assert(cold.actions.some(x => x.actorId === who && x.intent?.kind === 'confirm'));
  }
  return {seed: 3, decisions: cold.actions.length, restarts: cold.restarts.length,
    confirmedEnding: true, bothTravelers: true, missingFactRejected: true};
}

function linked(area, options, seed = 7) {
  const warm = journey(seed, {area, ...options});
  const cold = journey(seed, {area, ...options, cold: true});
  assert.deepEqual(cold.actions, warm.actions);
  assert.deepEqual(cold.slot, warm.slot);
  assert.equal(cold.restarts.length, warm.actions.length);
  const {board, play} = cold.slot;
  if (options.wait) {
    assert.equal(board.outcome, 'defeat');
    assert.equal(play.ending, null);
    assert.equal(play.cleared, false);
    assert(cold.restarts.includes('shield'));
    assert.throws(() => cold.send({kind: 'engage'}), /ended/);
  } else {
    const end = options.ending || 'market';
    const line = area.people.find(p => p.id === 'ivo').reactions.find(x => x.ending === end).line;
    assert.equal(play.ending, end);
    assert(play.history.at(-1).line.includes(line), 'The NPC did not acknowledge the selected ending');
    assert.equal(board.floor, 'quay');
    assert.equal(board.arrivals, options.detour || options.lateItem || options.parkCarrier ? 6 : 4);
    assert.deepEqual(board.effects.map(e => e.id), options.retreat ?
      ['quay-retreat', 'quay-clear', 'loft-clear'] : ['quay-clear', 'loft-clear']);
    assert.equal(board.itemOwner, options.companion || options.parkCarrier ? 'ally' : 'hero');
    assert.deepEqual(board.members, options.fallenCarrier ? ['hero'] : ['hero', 'ally']);
    assert.equal(play.known.ally.includes('power-restored'), !options.solo && !options.fallenCarrier);
    if (options.fallenCarrier) {
      assert(board.actors.ally.dead);
      assert.equal(board.selected, 'hero');
      assert.equal(board.itemOwner, 'hero');
      assert.equal(play.lostAlly, true);
      assert.equal(play.history.filter(h => h.action.verb === 'loss').length, 1);
      assert.throws(() => Play.step(area, play, Play.request(area, play, {verb: 'switch'})));
      assert.deepEqual(play.history.find(h => h.action.verb === 'victory').audience, ['hero']);
    }
    if (options.detour) {
      assert(cold.actions.some(x => x.kind === 'stop'));
      assert(cold.actions.some(x => x.verb === 'cancel'));
    }
    for (const phase of ['aim', 'approach', 'story-choice']) assert(cold.restarts.includes(phase));
  }
  const phases = {};
  for (const kind of cold.restarts) phases[kind] = (phases[kind] || 0) + 1;
  return {seed, ending: play.ending || board.outcome, arrivals: board.arrivals, encounters: board.encounters,
    restarts: cold.restarts.length, phases};
}

function sweep(area) {
  const stats = {firstSeed: 0, lastSeed: 15, finished: 0, defeated: 0, decisions: 0};
  for (let seed = stats.firstSeed; seed <= stats.lastSeed; seed++) {
    const run = journey(seed, {area});
    stats.decisions += run.actions.length;
    if (run.board.outcome === 'defeat') {
      assert.equal(run.slot.play.ending, null);
      stats.defeated++;
    } else {
      assert.equal(run.slot.play.ending, 'market');
      assert.equal(run.board.arrivals, 4);
      stats.finished++;
    }
    run.reload();
  }
  assert(stats.finished > 0);
  assert.equal(stats.finished + stats.defeated, stats.lastSeed - stats.firstSeed + 1);
  return stats;
}

// Lose the latest persisted confirmation. Recover the preceding targeting
// decision and retry once. This disk contains only the public test play.
function interruptedCast(slot) {
  const disk = memory(), map = slot.area.encounter.map;
  let v = Store.open(disk);
  v.commit(Store.add(v.data, slot, 'board'));
  const cmd = {kind: 'tactic', actorId: 'hero', intent: {kind: 'confirm'}, revision: slot.board.revision};
  const apply = () => {
    const next = Square.step(map, v.current.board, cmd);
    v.commit(Store.update(v.data, Store.advanceBoard(v.current, next)));
  };
  apply();
  const good = v.current;
  assert.equal(good.board.actors.hero.slots[2], slot.board.actors.hero.slots[2] - 1);
  const rows = [disk.read(0), disk.read(1)];
  const latest = rows.findIndex(raw => JSON.parse(raw).generation === v.revision);
  assert(latest >= 0);
  assert(disk.write(latest, rows, rows[latest].slice(0, -1)));
  v = Store.open(disk);
  assert(v.recovered);
  assert.deepEqual(v.current, slot);
  apply();
  v = Store.open(disk);
  assert(!v.recovered);
  assert.deepEqual(v.current, good);
  assert.throws(apply, /expired/);
  assert.deepEqual(Store.open(disk).current, good);
}

function controls(area) {
  const map = area.encounter.map;
  const checked = [];
  let firstVictory, secondVictory, arrival, pending, combat, aimed;
  const run = journey(7, {area, observe(slot) {
    const b = slot.board;
    if (!b) return;
    if (b.battle) combat ||= slot;
    if (b.battle?.aim?.targets) aimed ||= slot;
    if (b.walk) pending ||= slot;
    if (b.outcome === 'victory' && b.floor === 'quay') firstVictory ||= slot;
    if (b.outcome === 'victory' && b.floor === 'loft') secondVictory ||= slot;
    if (b.completedAt) arrival ||= slot;
  }});
  const started = session(area, 7);
  started.begin();
  const original = Area.copy(started.slot);
  assert.throws(() => started.send({kind: 'passage', id: 'enter'}), /Clear the entrance/);
  assert.deepEqual(started.slot, original);
  started.reload();
  checked.push('premature exit');
  const command = {kind: 'tactic', actorId: 'guardian', intent: {kind: 'auto'}};
  assert.equal(combat.board.battle.active, 'ally');
  assert.throws(() => Square.step(map, combat.board, command), /turn/);
  checked.push('wrong turn');
  assert.throws(() => Square.step(map, pending.board, {kind: 'passage', id: 'enter'}), /Finish walking/);
  assert.throws(() => Square.step(map, pending.board, {kind: 'finish', revision: pending.board.revision - 1}), /expired/);
  checked.push('double crossing', 'stale finish');
  const grant = slot => Play.step(area, slot.play,
    Play.request(area, slot.play, {verb: 'victory', revision: slot.board.revision}), slot.board);
  for (const snapshot of [firstVictory, secondVictory]) {
    assert.throws(() => grant(snapshot), /No victory/);
    assert.throws(() => Play.step(area, snapshot.play,
      Play.request(area, snapshot.play, {verb: 'finish', id: 'market'})), /no longer available/);
  }
  checked.push('reward on first victory', 'reward before return', 'premature ending');
  assert.throws(() => grant(arrival), /No confirmed encounter result/);
  assert.throws(() => Play.step(area, arrival.play,
    Play.request(area, arrival.play, {verb: 'finish', id: 'spillway'})), /no longer available/);
  checked.push('repeated grant', 'unknown ending');
  const tampered = Area.copy(firstVictory);
  tampered.board.completedAt = tampered.board.revision;
  assert.throws(() => Store.inspect(tampered, true), /recorded choices/);
  const badSlot = Area.copy(run.slot);
  badSlot.play.ending = 'orchard';
  assert.throws(() => Store.inspect(badSlot, true), /match its history/);
  checked.push('forged objective', 'edited ending');
  interruptedCast(aimed);
  checked.push('torn confirmation', 'repeated cast');
  run.reload();
  assert.equal(run.slot.play.ending, 'market');
  return checked;
}

const area = floodgate();
const report = {
  synthetic: syntheticQuest(),
  floodgate: {
    areaDigest: area.digest,
    baseline: linked(area, {}),
    detour: linked(area, {companion: true, retreat: true, detour: true, ending: 'spillway'}),
    lateItem: linked(area, {lateItem: true, ending: 'orchard'}),
    solo: linked(area, {solo: true}),
    defeat: linked(area, {wait: true}),
    controls: controls(area),
    seeds: sweep(area),
    absentCarrier: linked(area, {parkCarrier: true}),
    fallenCarrier: linked(area, {fallenCarrier: true}, 13)
  }
};
console.log(JSON.stringify(report, null, 2));
