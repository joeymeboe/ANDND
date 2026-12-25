// Offline, disposable story + tactics player. This module never opens app storage.
'use strict';
const assert = require('node:assert/strict');
const {Area, AreaStore: Store, AreaPlay: Play, Square, createTactics} = require('./game-runtime.cjs');
const {start} = require('./autoplay.cjs');

function bind(story, map, victoryFact, label) {
  const encounter = {at: story.entry, label, map, victoryFact};
  return Area.read(Area.pack({...story, encounter}));
}

function synthetic() {
  return bind({
    format: 1, campaign: 'crossroads', area: 'ford', revision: 1, rules: '5e-2014',
    title: 'The crossing', entry: 'camp', clock: null, people: [], routes: [], items: [],
    places: [{id: 'camp', name: 'Camp', text: 'A distant howl interrupts dinner.'}],
    facts: [{id: 'safe', knows: [], text: 'The camp is safe.'}],
    events: [{id: 'home', on: 'finish', at: 'camp', label: 'Return', text: 'Home.', needs: ['safe']}]
  }, require('./square.json'), 'safe', 'Visit the crossing');
}

function floodgate() {
  return bind(require('./lockhouse-story.json'), require('./lockhouse-map.json'),
    'power-restored', 'Enter the lockhouse');
}

function memory() {
  const rows = ['', ''];
  return {
    read: i => rows[i],
    write(i, before, text) {
      if (rows.some((value, n) => value !== before[n])) return false;
      rows[i] = text;
      return true;
    }
  };
}

// Issue actual requests to the same vault used by the reader. Cold mode
// discards the vault and validates the reconstructed history after each save.
function session(area, seed, {cold = false, partyBuild, observe = () => {}} = {}) {
  const disk = memory(), map = area.encounter.map;
  let vault = Store.open(disk);
  const actions = [], restarts = [];
  vault.commit(Store.add(vault.data, {area, draft: '', board: null, play: partyBuild ? Play.create(area,{play:"d".repeat(24),seed,rng:2,partyBuild}) : start(area, seed)}));

  function reload() {
    const state = vault.data;
    const revision = vault.revision;
    vault = Store.open(disk);
    assert.equal(vault.recovered, false);
    assert.equal(vault.revision, revision);
    assert.deepEqual(vault.data, state);
    Store.inspect(vault.current, true);
    const {play, board} = vault.current;
    restarts.push(play.pending ? 'story-choice' : board?.walk ? 'approach' :
      board?.battle?.pending?.kind || (board?.battle?.aim ? 'aim' : vault.data.mode));
  }
  function record(action) {
    actions.push(action);
    assert(actions.length <= 350, 'Journey exceeded its decision budget');
    if (cold) reload();
    observe(vault.current, action);
  }
  function begin() {
    const {play} = vault.current, view = Play.view(area, play);
    assert(view.encounter && view.together && !play.pending);
    assert.equal(play.actor, 'hero');
    const board = vault.current.board || Square.create(map, play.seed, partyBuild?.cls || 'wizard',partyBuild);
    vault.commit(Store.update(vault.data, {...vault.current, board}, 'board'));
    record({kind: 'open'});
  }
  function leave() {
    const {board} = vault.current;
    assert(!board.walk && !board.battle && !board.waiting && board.floor === map.entry);
    vault.commit({...vault.data, mode: 'read'});
    record({kind: 'return'});
  }
  function story(verb, id) {
    assert.equal(vault.data.mode, 'read');
    const {play} = vault.current;
    const index = Play.options(area, play).findIndex(x => x.verb === verb && x.id === id);
    assert(Play.view(area, play).actions.some(x => x.n === index && x.verb === verb),
      'Missing story option ' + verb + ' ' + (id || ''));
    const action = id ? {verb, id} : {verb};
    const request = Play.request(area, play, action);
    vault.send(request);
    record(action);
    const generation = vault.revision;
    vault.send(request);
    assert.equal(vault.revision, generation, 'Story retry committed twice');
  }
  function send(command) {
    assert.equal(vault.data.mode, 'board');
    const current = vault.current;
    const next = Square.step(map, current.board, {...command, revision: current.board.revision});
    const slot = Store.advanceBoard(current, next);
    vault.commit(Store.update(vault.data, slot, 'board'));
    record(command);
  }
  return {
    begin, leave, story, send, reload, actions, restarts,
    get slot() {return vault.current},
    get board() {return vault.current.board}
  };
}

// Select attacks by legal preview. Never assign rolls, health, victory, or
// turn order. Use a spell selection, target selection and confirm separately.
function engage(run, options = {}) {
  const previous = run.board;
  run.send({kind: 'engage'});
  if (run.board.walk) run.send({kind: 'finish'});
  assert(run.board.battle, 'Approach did not start combat');
  if (previous.outcome === 'withdrawal') {
    assert.deepEqual(run.board.actors, previous.actors, 'Re-entry reset party resources');
    assert.equal(run.board.battle.units.guardian.hp, previous.foe.hp, 'Re-entry healed the enemy');
  }
  return resolveBattle(run, options);
}

// Some approaches enter initiative automatically. Continue that same
// encounter without issuing a second engage command or rolling again.
function resolveBattle(run, {retreat = false, wait = false, holdForCarrier = false, chooseAction} = {}) {
  assert(run.board.battle);
  const model = Square.map(run.slot.area.encounter.map);
  for (let n = 0; run.board.battle; n++) {
    assert(n < 140, 'Encounter did not resolve');
    const board = run.board, b = board.battle;
    const actorId = b.pending?.actorId ?? b.active;
    const send = intent => run.send({kind: 'tactic', actorId, intent});
    if (b.pending?.kind === 'tie') {send({kind: 'tie', target: 'hero'});continue}
    if (b.pending) {send({kind: 'react', accept: !wait});continue}
    const unit = b.units[actorId], foe = b.units.guardian;
    if (!unit.hp || actorId === 'guardian') {send({kind: 'auto'});continue}
    const end = () => send({kind: 'act', aim: {action: 'end'}});
    if (wait || !foe.hp || (holdForCarrier && !b.units.ally.dead)) {end();continue}
    const tactics = createTactics(model.adapter(board)), grid = model.get(board.floor);
    const legal = aim => !tactics.preview(b, aim).reason;
    const choose = aim => {
      if (aim.slot !== undefined) send({kind: 'aim', aim: {action: aim.action, slot: aim.slot}});
      send({kind: 'aim', aim});
      send({kind: 'confirm'});
    };
    const withdraw = {action: 'withdraw'};
    if (retreat && foe.hp < foe.maxHp && legal(withdraw)) {choose(withdraw);continue}
    if (unit.prone && legal({action: 'stand'})) {choose({action: 'stand'});continue}
    const selected = chooseAction?.(actorId, unit);
    if (selected) {assert(legal(selected));choose(selected);continue}
    const slot = unit.slots.findLastIndex(x => x > 0) + 1;
    const attack = unit.cls !== 'wizard' ? {action: 'strike', target: foe.id} :
      slot ? {action: 'magic-missile', slot, targets: [foe.id]} :
        {action: 'fire-bolt', slot: 0, target: foe.id};
    if (legal(attack)) {choose(attack);continue}
    if (unit.action && unit.move) {
      const distance = cell => grid.distance(cell, foe);
      const plans = [...grid.paths(b, actorId).values()].filter(p => p.cost > 0 &&
        p.cost <= unit.move && !grid.occupied(b, p.at) && distance(p.at) < distance(unit));
      plans.sort((x, y) => distance(x.at) - distance(y.at) || x.cost - y.cost);
      if (plans.length) {choose({action: 'move', cell: plans[0].at});continue}
    }
    end();
  }
  return run.board.outcome;
}

function cross(run, id, location, interrupt = false) {
  const before = run.board;
  const command = {kind: 'passage', id};
  run.send(command);
  if (interrupt) {
    assert(run.board.walk, 'No approach to interrupt');
    run.send({kind: 'stop'});
    assert.equal(run.board.arrivals, before.arrivals);
    assert.equal(run.board.floor, before.floor);
    assert.deepEqual(run.board.positions, before.positions);
    run.send(command);
  }
  if (run.board.walk) run.send({kind: 'finish'});
  assert.equal(run.board.arrivals, before.arrivals + 1);
  assert.equal(run.board.floor, location);
  assert.equal(run.board.selected, before.selected);
  assert.deepEqual(run.board.actors, before.actors);
  if (before.members.includes('ally')) {
    assert.notDeepEqual(run.board.positions.hero, run.board.positions.ally);
  }
}

// The oracle below derives the objective from played effects and the current
// location. It is independent of Square.complete and the story receipt.
function verifyProgress(slot, witness) {
  const {board, play, area} = slot;
  if (!board) return;
  const map = area.encounter.map, fact = area.encounter.victoryFact;
  const wins = board.effects.filter(e => e.outcome === 'victory').map(e => e.floor);
  assert.equal(wins.length, new Set(wins).size, 'Repeated victory on one floor');
  if (!witness.revision && ['quay', 'loft'].every(id => wins.includes(id)) &&
      board.members.includes(board.itemOwner) && board.floor === 'quay' && !board.battle && !board.walk) {
    witness.revision = board.revision;
    witness.members = board.members.filter(id => board.actors[id].hp > 0);
  }
  const returned = !!witness.revision;
  assert.equal(Square.complete(map, board), returned, 'Map objective and route disagree');
  assert.equal(play.cleared, returned, 'Story and route disagree');
  const grants = play.history.filter(h => h.action.verb === 'victory');
  assert.equal(grants.length, Number(returned), 'Premature, duplicate or missing completion');
  if (returned) {
    assert.equal(board.completedAt, witness.revision);
    assert.deepEqual(grants[0].audience, witness.members);
    assert.equal(play.encounter.revision, board.completedAt);
    assert.equal(play.encounter.entry, board.encounters);
  }
  for (const id of ['hero', 'ally']) {
    assert.equal(play.known[id].includes(fact), returned && witness.members.includes(id));
  }
  const finish = Play.options(area, play).some(x => x.verb === 'finish');
  assert.equal(finish, returned && !play.pending && !play.ending);
}

function journey(seed, {
  area = floodgate(), partyBuild, cold = false, ending = 'market', detour = false, lateItem = false,
  retreat = false, companion = false, wait = false, solo = false, parkCarrier = false,
  fallenCarrier = false, observe = () => {}
} = {}) {
  const witness = {};
  const r = session(area, seed, {cold, partyBuild, observe(slot, action) {
    verifyProgress(slot, witness);
    observe(slot, action);
  }});
  r.story('talk', 'ivo');
  if (ending === 'spillway') {
    r.story('take', 'key');
    r.story('show', 'show-key');
  }
  r.begin();
  if (retreat) {
    assert.equal(engage(r, {retreat: true}), 'withdrawal');
    assert(r.board.foe.hp > 0 && r.board.foe.hp < Square.map(area.encounter.map).profile.maxHp);
    const left = r.board;
    r.leave();
    r.begin();
    assert.deepEqual(r.board, left, 'Withdrawal or reopening changed the board');
  }
  if (engage(r, {wait}) === 'defeat') return r;
  if (solo) r.send({kind: 'wait'});
  if (companion || parkCarrier || fallenCarrier) r.send({kind: 'select', actorId: 'ally'});
  const enter = () => cross(r, 'enter', 'works');
  const leave = () => cross(r, 'leave', 'quay');
  const take = () => {
    const leader = r.board.selected;
    r.send({kind: 'take'});
    if (r.board.walk) r.send({kind: 'finish'});
    assert.equal(r.board.itemOwner, leader);
  };
  cross(r, 'enter', 'works', detour);
  if (detour) {
    leave();
    r.leave();
    r.begin();
    enter();
  }
  if (!lateItem) take();
  cross(r, 'ascend', 'loft');
  if (fallenCarrier) assert.equal(r.board.itemOwner, 'ally');
  if (engage(r, {holdForCarrier: fallenCarrier}) === 'defeat') return r;
  if (fallenCarrier) {
    assert(r.board.actors.ally.dead);
    assert.equal(r.board.itemOwner, 'hero');
  }
  cross(r, 'descend', 'works');
  if (parkCarrier) {
    assert.equal(r.board.itemOwner, 'ally');
    r.send({kind: 'wait'});
    leave();
    assert.equal(r.slot.play.cleared, false, 'Absent traveler brought back the crank');
    enter();
    r.send({kind: 'join'});
  }
  leave();
  if (solo) {
    assert.equal(r.slot.play.cleared, true);
    r.send({kind: 'join'});
    assert(!r.slot.play.known.ally.includes('power-restored'));
  }
  if (lateItem) {
    assert.equal(r.slot.play.cleared, false);
    enter();
    take();
    leave();
  }
  r.leave();
  r.story('talk', 'ivo');
  r.story('finish', ending);
  if (detour) {
    r.story('cancel');
    assert.equal(r.slot.play.ending, null);
    r.story('finish', ending);
  }
  r.story('confirm');
  assert.equal(r.slot.play.ending, ending);
  r.story('talk', 'ivo');
  return r;
}

module.exports = {bind, synthetic, floodgate, session, engage, resolveBattle, journey, memory};
