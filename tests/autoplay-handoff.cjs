// One local vault and two simulated writers. No host, transport or live play.
'use strict';
const assert = require('node:assert/strict');
const {Area, AreaStore: Store, AreaPlay: Play, Square} = require('../campaign/game-runtime.cjs');
const {offer, acknowledge, transfer} = require('../campaign/dm-host.cjs');
const {load, save} = require('../campaign/dm-scene.cjs');
const bridge = require('../campaign/dm-bridge.cjs');
const {journey, memory} = require('../campaign/autoplay-linked.cjs');

const phases = {};
const reference = journey(7, {observe(slot) {
  const {play, board} = slot;
  if (!board) phases.before = slot;
  else if (board.battle?.aim?.targets) phases.aim ||= slot;
  else if (board.walk) phases.approach ||= slot;
  else if (board.floor === 'works') phases.away ||= slot;
  else if (board.outcome === 'victory' && !play.cleared) phases.firstVictory ||= slot;
  if (play.cleared && play.pending) phases.conclusion ||= slot;
}});
const {area} = reference.slot, map = area.encounter.map;
const rows = d => [d.read(0), d.read(1)];
const command = (v, action, id) => Play.request(area, v.current.play, action, id);
function diskFrom(slot, mode) {
  const disk = memory(), v = Store.open(disk);
  v.commit(Store.add(v.data, slot, mode));
  return disk;
}
function advance(v, decision) {
  const before = v.current;
  const next = Square.step(map, before.board, {...decision, revision: before.board.revision});
  v.commit(Store.update(v.data, Store.advanceBoard(before, next), 'board'));
}
function verified(v) {
  const snapshot = load(save('area', v.current));
  assert.deepEqual(snapshot.state, v.current);
  return snapshot.state;
}
function changeOwner(v, to) {
  const q = offer(v, to);
  assert.throws(() => acknowledge(q, 'wrong area'));
  const ack = acknowledge(q, area.digest);
  assert.throws(() => transfer(v, q, 'wrong acknowledgment'), /conflict/);
  return transfer(v, q, ack);
}

// Apply all the original board decisions after writer changes. The controller
// must release the same held target, costs and effects after taking back over.
function transferJourney() {
  const disk = diskFrom(phases.before, 'read');
  let v = Store.open(disk);
  const visited = [];
  function roundTrip(phase) {
    const prior = verified(v), epoch = prior.play.epoch;
    const old = command(v, {verb: 'talk', id: 'ivo'}, 'stale-' + epoch);
    const oldReader = Store.open(disk);
    const otherOffer = offer(oldReader, 'chat');
    const otherAck = acknowledge(otherOffer, area.digest);
    assert.equal(changeOwner(v, 'chat'), epoch + 1);
    const transferred = rows(disk);
    assert.throws(() => transfer(oldReader, otherOffer, otherAck), /commit|Reopen/);
    assert.throws(() => transfer(v, otherOffer, otherAck), /conflict/);
    const chat = Store.open(disk);
    assert.equal(chat.current.play.writer, 'chat');
    assert.deepEqual(verified(chat).board, prior.board);
    assert.deepEqual(chat.current.play.pending, prior.play.pending);
    assert.throws(() => chat.send(old));
    if (phase === 'aim') {
      const decision = reference.board.history[prior.board.revision];
      assert.equal(decision.intent.kind, 'confirm');
      assert.throws(() => advance(chat, decision));
      assert.deepEqual(chat.current.board.battle.aim, prior.board.battle.aim);
    }
    assert.deepEqual(rows(disk), transferred);
    assert.equal(changeOwner(chat, 'app'), epoch + 2);
    v = Store.open(disk);
    assert.equal(v.current.play.writer, 'app');
    assert.throws(() => v.send(old));
    const restored = verified(v);
    assert.deepEqual(restored.board, prior.board);
    assert.deepEqual(restored.play.pending, prior.play.pending);
    assert.deepEqual(restored.play.known, prior.play.known);
    visited.push(phase);
  }
  roundTrip('before');
  const board = Square.create(map, v.current.play.seed, 'wizard');
  v.commit(Store.update(v.data, {...v.current, board}, 'board'));
  for (const action of reference.board.history) {
    advance(v, action);
    for (const name of ['aim', 'firstVictory', 'approach', 'away']) {
      if (v.current.board.revision === phases[name].board.revision) roundTrip(name);
    }
  }
  assert.deepEqual(v.current.board, reference.board);
  v.commit({...v.data, mode: 'read'});
  v.send(command(v, {verb: 'talk', id: 'ivo'}));
  v.send(command(v, {verb: 'finish', id: 'market'}));
  roundTrip('conclusion');
  const confirm = command(v, {verb: 'confirm'});
  const receipt = v.send(confirm);
  const written = rows(disk);
  assert.deepEqual(Store.open(disk).send(confirm), receipt);
  assert.deepEqual(rows(disk), written);
  const final = verified(Store.open(disk)).play;
  assert.equal(visited.length, 6);
  assert.equal(final.epoch, visited.length * 2);
  assert.equal(final.ending, reference.slot.play.ending);
  assert.equal(final.history.filter(h => h.action.verb === 'victory').length, 1);
  console.log('PASS 12 verified writer transfers · ' + visited.join(', ') + ' · one final award and ending');
}

// Cut the write at three distinct points. A durable write with missing
// acknowledgment must be observed, and an incomplete write must be retried.
function interrupt(name, cut) {
  const slot = phases[name];
  const disk = diskFrom(slot, name === 'aim' ? 'board' : 'read');
  const interrupted = Store.open({...disk, write(i, expected, raw) {
    if (cut !== 'before') assert(disk.write(i, expected, cut === 'torn' ? raw.slice(0, -1) : raw));
    throw Error('Lost acknowledgment');
  }});
  const q = offer(interrupted, 'chat'), ack = acknowledge(q, area.digest);
  assert.throws(() => transfer(interrupted, q, ack), /Lost acknowledgment/);
  const recovered = Store.open(disk);
  assert.equal(recovered.recovered, cut === 'torn');
  if (cut === 'after') {
    assert.equal(recovered.current.play.writer, 'chat');
    assert.throws(() => transfer(recovered, q, ack), /conflict/);
  } else {
    assert.deepEqual(recovered.current, slot);
    assert.equal(transfer(recovered, q, ack), 1);
  }
  const current = verified(Store.open(disk));
  assert.deepEqual(current.board, slot.board);
  assert.deepEqual(current.play.pending, slot.play.pending);
  assert.equal(current.play.epoch, 1);
  assert.equal(current.play.history.filter(h => h.action.verb === 'handoff').length, 1);
  assert.equal(changeOwner(Store.open(disk), 'app'), 2);
}

function conflictingCast() {
  const disk = diskFrom(phases.aim, 'board');
  const first = Store.open(disk), second = Store.open(disk);
  const action = reference.board.history[first.current.board.revision];
  const prior = first.current.board.actors.hero.slots[2];
  advance(first, action);
  const truth = rows(disk);
  assert.throws(() => advance(second, action), /commit|Reopen/);
  assert.deepEqual(rows(disk), truth);
  const cold = verified(Store.open(disk));
  assert.deepEqual(cold, first.current);
  assert.equal(cold.board.actors.hero.slots[2], prior - 1);
  console.log('PASS simultaneous confirmations · one generation and one slot spent');
}

function staleReaders() {
  const old = Play.request(area, phases.before.play, {verb: 'check', id: 'survey'}, 'before-board');
  const waiting = {...phases.firstVictory, board: Square.step(map, phases.firstVictory.board, {kind: 'wait'})};
  const defeated = journey(7, {wait: true}).slot;
  // The play revision can legitimately stay equal during many board turns.
  // A command may reach a freshly reopened vault after the board has changed.
  for (const slot of [phases.aim, phases.approach, phases.away, waiting, defeated]) {
    assert.equal(old.head, slot.play.revision);
    for (const mode of ['board', 'read']) {
      const disk = diskFrom(slot, mode);
      const before = rows(disk);
      assert.throws(() => Store.open(disk).send(old), /Resume the map/);
      assert.deepEqual(rows(disk), before);
      assert.deepEqual(verified(Store.open(disk)), slot);
    }
  }
  const home = diskFrom(phases.firstVictory, 'board');
  const v = Store.open(home);
  assert.throws(() => v.send(old));
  v.commit({...v.data, mode: 'read'});
  v.send(command(v, {verb: 'check', id: 'survey'}));
  assert.equal(v.current.play.pending.action.id, 'survey');
  console.log('PASS 11 blocked reader submissions · fresh survey allowed on the quay after closing the map');
}

function decisions() {
  let reaction;
  journey(3, {observe(slot) {
    if (slot.board?.battle?.pending?.kind === 'shield') reaction ||= slot;
  }});
  assert.equal(reaction.board.battle.active, 'guardian');
  const expected = [
    [phases.aim, phases.aim.board.battle.aim, 'hero'],
    [reaction, reaction.board.battle.pending, 'hero'],
    [phases.conclusion, phases.conclusion.play.pending, 'hero'],
    [phases.approach, phases.approach.board.walk, phases.approach.board.selected]
  ];
  for (const [slot, pending, actor] of expected) {
    const packed = save('area', slot), now = load(packed);
    assert.equal(now.scene.actor, actor);
    assert.deepEqual(now.scene.pending, pending);
    assert.equal(now.version, 2);
    // Reproduce the v1 writer's projection, including its omitted decision.
    const {hash, ...body} = JSON.parse(packed);
    const old = JSON.parse(body.scene), b = slot.board;
    old.actor = b.battle?.active || b.selected;
    old.pending = b.battle?.pending || b.walk || slot.tacticalDraft || null;
    const encode = version => {
      const content = {...body, version, scene: JSON.stringify(old)};
      return JSON.stringify({...content, hash: Area.hash(Area.canonical(content))});
    };
    const restored = load(encode(1));
    assert.deepEqual(restored.scene, now.scene);
    assert.deepEqual(restored.state, slot);
    old.actor = 'unknown';
    assert.throws(() => load(encode(1)));
    assert.throws(() => load(encode(2)));
  }
  console.log('PASS scene versions 1 and 2 · spell aim, reaction owner, pending ending and walk · altered summaries rejected');
}

function journalBridge() {
  const v = Store.open(diskFrom(phases.aim, 'board')), q = offer(v, 'chat');
  const {checkpoint, ack} = bridge.prepare(q, area.digest);
  const activate = command(v, {verb: 'handoff', writer: 'chat'}, 'ownership-' + q.prior);
  transfer(v, q, ack);
  const chat = bridge.record(checkpoint, activate, true);
  const locked = load(chat.checkpoint);
  assert.deepEqual(locked.state, v.current);
  assert.deepEqual(locked.scene.pending, phases.aim.board.battle.aim);
  const survey = command(v, {verb: 'consult', text: 'Study the old channel'});
  assert.throws(() => bridge.record(chat.checkpoint, survey), /map/);
  const handBack = command(v, {verb: 'handoff', writer: 'app'});
  const app = bridge.record(chat.checkpoint, handBack);
  v.send(handBack);
  assert.deepEqual(load(app.checkpoint).state, v.current);
  advance(v, reference.board.history[v.current.board.revision]);
  assert.equal(v.current.board.actors.hero.slots[2], phases.aim.board.actors.hero.slots[2] - 1);
  console.log('PASS local journal round trip · survey refused during targeted spell · single confirmation after return');
}

transferJourney();
for (const phase of ['before', 'aim', 'firstVictory', 'conclusion']) {
  for (const cut of ['before', 'torn', 'after']) interrupt(phase, cut);
}
console.log('PASS 12 interrupted transfers · no premature, lost or repeated ownership changes');
conflictingCast();
staleReaders();
decisions();
journalBridge();
