// Desktop-only release check. All writes go to two in-memory strings.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {Area, AreaPlay: Play, AreaStore: Store, Square} = require('../campaign/game-runtime.cjs');
const {journey, memory, synthetic} = require('../campaign/autoplay-linked.cjs');
const {ferry} = require('../campaign/autoplay.cjs');
const {offer, acknowledge, transfer} = require('../campaign/dm-host.cjs');
const legacy = require('../evidence/campaign-loading/square-015-public.json');

const read = disk => [disk.read(0), disk.read(1)];
const bytes = text => Buffer.byteLength(text, 'utf8');
const id = slot => slot.play.play;
const remaining = (data, play) => data.slots.filter(slot => id(slot) !== play);

function diskFrom(rows) {
  const disk = memory();
  rows.forEach((row, i) => assert(disk.write(i, read(disk), row)));
  return disk;
}

// These are the caps enforced by source code on one serialized generation.
// The actual browser can impose an additional, environment-specific quota.
function cap(file, pattern) {
  const code = fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
  const value = code.match(pattern)?.[1];
  assert(value, 'Review the current byte cap in ' + file);
  return value.split('*').reduce((n, term) => n * Number(term), 1);
}
function measure(disk) {
  const js = cap('game/area-store.js', /\blimit\s*=\s*([\d *]+);/);
  const host = cap('android/src/io/joey/briarwick/AreaDisk.java', /\bLIMIT\s*=\s*([\d *]+);/);
  const limit = Math.min(js, host);
  const sizes = read(disk).map(bytes);
  const peak = Math.max(...sizes);
  assert(peak <= limit);
  for (const raw of read(disk)) assert.equal(JSON.parse(raw).payload.slots.length, 12);
  console.log('UTF-8 bytes per 12-play generation', ...sizes, 'combined', sizes[0] + sizes[1]);
  console.log('Source caps in bytes per generation · JS', js, '· Android host', host,
    '· lower', limit, '· remaining at peak', limit - peak);
  console.log('Actual browser origin quota and device storage were not measured.');
}

function populate() {
  const rows = legacy.rows.map(r => JSON.stringify(r)), disk = diskFrom(rows);
  const v = Store.open(disk);
  assert.deepEqual(read(disk), rows);
  assert.equal(v.data.slots.length, 4);
  const [shield, withdrawal, victory, pending] = v.data.slots;
  assert.equal(shield.board.battle.pending.kind, 'shield');
  assert.equal(withdrawal.board.outcome, 'withdrawal');
  assert.equal(victory.board.outcome, 'victory');
  assert.equal(pending.play.pending.action.verb, 'go');
  const snapshots = {};
  const finished = journey(7, {observe(slot) {
    const {play, board} = slot;
    if (!board) snapshots.briefing = slot;
    if (board?.battle?.aim?.targets) snapshots.aim ||= slot;
    if (board?.walk) snapshots.approach ||= slot;
    if (board?.floor === 'works' && board.itemOwner) snapshots.works ||= slot;
    if (play.pending) snapshots.conclusion = slot;
  }});
  // Fixed world seeds keep the serialized byte counts reproducible. Play
  // identities and backup encryption still use their normal random values.
  const fresh = area => ({area, board: null, draft: '',
    play: Play.create(area, {play: Store.code(), seed: 7, rng: 2})});
  const other = fresh(synthetic());
  v.commit(Store.add(v.data, other));
  v.commit(Store.add(v.data, fresh(ferry)));
  for (const key of ['briefing', 'approach', 'works', 'conclusion']) {
    v.commit(Store.add(v.data, Store.fork(snapshots[key])));
  }
  v.commit(Store.add(v.data, Store.fork(finished.slot)));
  v.commit(Store.add(v.data, Store.fork(snapshots.aim), 'board'));
  for (const to of ['chat', 'app']) {
    const q = offer(v, to);
    transfer(v, q, acknowledge(q, v.current.area.digest));
  }
  assert.equal(v.data.slots.length, 12);
  assert.equal(v.current.play.epoch, 2);
  for (const slot of v.data.slots) Store.inspect(slot, true);
  assert.deepEqual(Store.open(disk).data, v.data);
  console.log('PASS 12 isolated plays · 4 public 0.15 slots, 2 other stories, 6 Floodgate checkpoints');
  return {disk, other, pending, aimed: v.current, original: v.data.slots};
}

function interruptedSwitches(source, pending, aimed) {
  for (const failure of ['denied', 'torn', 'lost']) {
    const disk = diskFrom(read(source));
    const v = Store.open({...disk, write(i, expected, raw) {
      if (failure === 'denied') return false;
      assert(disk.write(i, expected, failure === 'torn' ? raw.slice(0, -1) : raw));
      throw Error('No acknowledgment');
    }});
    const old = v.data;
    assert.throws(() => v.commit({...old, mode: 'read', active: id(pending)}), /commit|acknowledgment/);
    const reopened = Store.open(disk);
    assert.equal(reopened.recovered, failure === 'torn');
    assert.deepEqual(reopened.data.slots, old.slots);
    assert.deepEqual(reopened.current, failure === 'lost' ? pending : aimed);
    if (failure === 'lost') {
      assert.equal(reopened.data.mode, 'read');
      const request = Play.request(pending.area, pending.play, {verb: 'confirm'});
      const receipt = reopened.send(request);
      assert.equal(reopened.current.play.pending, null);
      assert.equal(reopened.current.play.revision, pending.play.revision + 1);
      assert.deepEqual(Store.open(disk).send(request), receipt);
    } else {
      assert.equal(reopened.data.mode, 'board');
      confirmSpell(reopened);
    }
    const resumed = Store.open(disk);
    assert(!resumed.recovered);
    assert.deepEqual(resumed.data, reopened.data);
    assert.deepEqual(remaining(resumed.data, resumed.data.active), remaining(old, resumed.data.active));
  }
  console.log('PASS denied, torn and unacknowledged switches · recovered the right active play and resumed once');
}

function confirmSpell(v) {
  const {board, area} = v.current, aim = board.battle.aim;
  assert.equal(aim.action, 'magic-missile');
  const next = Square.step(area.encounter.map, board, {
    kind: 'tactic', actorId: 'hero', revision: board.revision, intent: {kind: 'confirm'}
  });
  v.commit(Store.update(v.data, Store.advanceBoard(v.current, next), 'board'));
  assert.equal(v.current.board.actors.hero.slots[aim.slot - 1], board.actors.hero.slots[aim.slot - 1] - 1);
  assert.equal(v.current.board.revision, board.revision + 1);
  Store.inspect(v.current, true);
}

function removeSelected(v) {
  // Same shelf transaction as area-ui's confirmed remove.
  v.commit({...v.data, active: null, mode: 'shelf', slots: remaining(v.data, v.data.active)});
}

(async () => {
  const {disk, other, pending, aimed, original} = populate();
  measure(disk);
  interruptedSwitches(disk, pending, aimed);
  const v = Store.open(disk), initial = read(disk);
  const pass = 'public shelf exercise';
  const archive = await Store.backup(aimed, pass);
  const restored = await Store.restore(archive, pass, original.map(slot => slot.area));
  assert.deepEqual(restored, aimed);
  assert.equal(v.data.slots.filter(s => id(s) === id(restored)).length, 1);
  assert.deepEqual(read(disk), initial);
  console.log('PASS encrypted backup at aim · identical restore leaves all 12 originals intact · bytes', bytes(archive));

  confirmSpell(v);
  const advanced = v.current, full = read(disk);
  assert.notDeepEqual(restored.board, advanced.board);
  const branch = Store.fork(restored);
  assert.notEqual(id(branch), id(advanced));
  assert.throws(() => Store.add(v.data, branch), /different play/);
  assert.deepEqual(read(disk), full);
  assert.deepEqual(remaining(v.data, id(advanced)), original.slice(0, -1));
  console.log('PASS older backup could not replace its advanced original or force a 13th slot');

  v.commit({...v.data, active: id(other), mode: 'read'});
  const beforeRemoval = read(disk);
  const interrupted = Store.open({...disk, write(i, old, body) {
    assert(disk.write(i, old, body.slice(0, -3)));
    return false;
  }});
  assert.throws(() => removeSelected(interrupted), /commit/);
  const retry = Store.open(disk);
  assert(retry.recovered);
  assert.deepEqual(retry.data, v.data);
  assert.equal(retry.current.play.play, id(other));
  assert(read(disk).some(raw => beforeRemoval.includes(raw)));
  removeSelected(retry);
  const freed = Store.open(disk);
  assert(!freed.recovered);
  assert.deepEqual(freed.data.slots, remaining(v.data, id(other)));
  assert.equal(freed.data.active, null);
  assert.equal(freed.data.mode, 'shelf');
  console.log('PASS interrupted removal retained all 12 · retry removed exactly one and returned to the shelf');

  // Branching rewrites the request hashes for a fresh identity. All actual
  // decisions, writer epochs, costs, and earlier slots must remain intact.
  assert.throws(() => Store.add(freed.data, restored), /different play/);
  const neighbors = freed.data.slots;
  freed.commit(Store.add(freed.data, branch, 'board'));
  const current = Store.open(disk);
  const beside = current.data.slots.find(b => id(b) === id(advanced));
  assert.deepEqual(beside, advanced);
  assert.deepEqual(current.current.board, aimed.board);
  assert.equal(current.current.play.writer, aimed.play.writer);
  assert.equal(current.current.play.epoch, aimed.play.epoch);
  const journal = slot => slot.play.history.map(({body, ...entry}) => entry);
  assert.deepEqual(journal(current.current), journal(aimed));
  assert.deepEqual(journal(current.current).filter(h => h.action.verb === 'handoff')
    .map(h => h.action.writer), ['chat', 'app']);
  assert.deepEqual(current.data.slots.slice(0, -1), neighbors);
  confirmSpell(current);
  const end = Store.open(disk);
  assert.deepEqual(end.current.board, advanced.board);
  assert.deepEqual(end.data.slots.slice(0, -1), neighbors);
  assert.equal(end.data.slots.length, 12);
  for (const slot of end.data.slots) Store.inspect(slot, true);
  console.log('PASS separate restored branch · epoch 2, both handoffs and all neighbors intact · identical next turn');
  measure(disk);
})().catch(error => {console.error(error); process.exitCode = 1});
