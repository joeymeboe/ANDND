'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {Area, AreaPlay: Play, AreaStore: Store} = require('../campaign/game-runtime.cjs');
const {ferry, start, choices, explore, replay, report} = require('../campaign/autoplay.cjs');
const fixture = path.join(__dirname, '../game/ferry.json');
const source = fs.readFileSync(fixture);
const seed = 16;
const step = (area, state, action) => Play.step(area, state, Play.request(area, state, action));

function sample({back = 'Return', gate = false, ...edits} = {}) {
  return Area.read(Area.pack({
    format: 1, rules: '5e-2014', campaign: 'spring', area: 'hall', revision: 1,
    title: 'The Way Home', entry: 'front', clock: null, people: [], items: [],
    places: ['front', 'room'].map(id => ({id, name: id, text: 'A quiet room.'})),
    routes: [{id: 'door', from: 'front', to: 'room', label: 'Enter', back,
      ...(gate ? {needs: ['password']} : {})}],
    facts: [{id: 'password', knows: [], text: 'A word appears on the glass.'}],
    events: [
      {id: 'look', at: 'front', label: 'Look', on: 'inspect', fact: 'password'},
      {id: 'leave', at: 'front', label: 'Leave', on: 'finish', needs: [], text: 'Home.'}
    ],
    ...edits
  }));
}

function withView(change) {
  return {...Play, view(area, state) {
    const view = Play.view(area, state);
    change(view, state, area);
    return view;
  }};
}

function catches(result, kind, expected = {}) {
  assert.equal(result.status, 'fail');
  assert.equal(result.limit, null);
  const issue = result.issues.find(p => p.kind === kind);
  assert.ok(issue, 'Expected ' + kind);
  for (const [field, value] of Object.entries(expected)) assert.equal(issue[field], value);
  console.log('PASS ' + kind + ' · ' + result.issues.filter(p => p.kind === kind).length +
              ' finding(s) · first after ' + issue.path.length + ' commands');
  return issue;
}

const initial = start(ferry, seed);
const again = start(ferry, seed);
assert.deepEqual(initial, again);
assert.notEqual(initial.known, again.known);
assert.deepEqual(Area.read(source.toString()), ferry);
assert.equal(initial.rng, 2);
const opening = choices(ferry, initial);
assert.deepEqual(opening.map(x => x.verb), ['take', 'talk', 'go', 'advance', 'advance', 'switch']);
assert.deepEqual(opening.filter(x => x.verb === 'advance').map(x => x.amount), [1, 3]);
const loft = step(ferry, initial, opening.find(x => x.verb === 'go'));
const patterns = choices(ferry, loft).filter(x => x.verb === 'ring').map(x => x.pattern);
assert.equal(new Set(patterns).size, 126);
assert.ok(patterns.every(pattern => /^[sl]{1,6}$/.test(pattern)));
const holding = step(ferry, initial, opening[0]);
const give = choices(ferry, holding).find(x => x.verb === 'give');
const giving = step(ferry, holding, give);
assert.deepEqual(choices(ferry, giving), [{verb: 'confirm'}, {verb: 'cancel'}]);
console.log('PASS independent seeded plays · reader controls · 126 signals · pending choices');

for (const [budget, limit] of [[{maxStates: 1}, 'states'], [{maxSteps: 2}, 'steps']]) {
  const partial = explore(ferry, budget);
  assert.equal(partial.limit, limit);
  assert.equal(partial.status, 'incomplete');
  assert.equal(partial.stranded, null);
  assert.deepEqual(partial.issues, []);
}
assert.throws(() => explore(ferry, {maxStates: 0}), /budget/);
assert.equal(explore(sample({events: []})).status, 'incomplete');
const scan = explore(ferry);
assert.equal(scan.status, 'pass');
assert.deepEqual(scan.issues, []);
assert.equal(scan.stranded, 0);
assert.deepEqual([...scan.paths.keys()], ['event.divert', 'event.ring']);
assert.equal(scan.sharedPaths.size, 2);
assert.deepEqual(scan, explore(ferry));
console.log('PASS search limits and cycles · two deterministic runs · ' + scan.states +
            ' states · ' + scan.steps + ' commands · ' + scan.paths.size + ' endings');

const clean = sample();
assert.equal(explore(clean).status, 'pass');
assert.equal(explore(sample({gate: true})).status, 'pass');
const missing = withView((view, state) => {
  if (state.at[state.actor] === 'room') view.actions = view.actions.filter(x => x.verb !== 'go');
});
const absent = explore(clean, {engine: missing});
catches(absent, 'route-missing', {at: 'room', id: 'door'});
const wrong = {...Play, step(area, state, command) {
  const next = Play.step(area, state, command);
  if (command.action.verb === 'go' && state.grouped) next.at.ally = state.at.ally;
  return next;
}};
catches(explore(clean, {engine: wrong}), 'route-arrival', {at: 'front', id: 'door'});
const leak = withView((view, state, area) => {
  if (state.actor === 'ally' && state.known.hero.length) view.journal.push({line: area.facts[0].text});
});
const exposure = explore(clean, {engine: leak});
catches(exposure, 'clue-leak', {actor: 'ally', id: 'password'});
assert.ok(!JSON.stringify(exposure.issues).includes(clean.facts[0].text));

// The authoring validator accepts this one-way move. It is only a dead end
// once BOTH travelers have entered. Merely counting menu options misses it.
const oneWay = sample({back: null});
const trap = explore(oneWay);
const stranded = catches(trap, 'softlock', {at: 'room'});
assert.ok(trap.stranded > 0 && trap.stranded < trap.states);
assert.equal(trap.issues.length, 1);
const stuck = replay(oneWay, seed, stranded.path);
assert.deepEqual(stuck.at, {hero: 'room', ally: 'room'});
assert.ok(choices(oneWay, stuck).some(x => x.verb === 'switch'));
const noFinish = withView(view => { view.actions = view.actions.filter(x => x.verb !== 'finish'); });
const lost = explore(clean, {engine: noFinish});
catches(lost, 'unreachable', {id: 'leave'});
assert.equal(lost.stranded, lost.states);
assert.equal(lost.paths.size, 0);

for (const [goal, actions] of scan.sharedPaths) {
  const play = replay(ferry, seed, actions);
  assert.equal(play.ending, goal);
  assert.ok(play.known.hero.length > 0);
  assert.deepEqual(play.known.hero, play.known.ally);
}
for (const answer of ['confirm', 'cancel']) {
  const play = replay(ferry, seed, [opening[0], give, {verb: answer}]);
  assert.equal(play.owners[give.id], answer === 'confirm' ? 'ally' : 'hero');
  assert.equal(play.pending, null);
}
const draw = sample({
  facts: ['red', 'blue'].map(id => ({id, knows: [], text: 'A ' + id + ' tile.'})),
  events: [{id: 'pick', on: 'draw', at: 'front', label: 'Pick', results: ['red', 'blue']}]
});
const rolled = replay(draw, seed, [{verb: 'draw', id: 'pick'}, {verb: 'confirm'}]);
assert.equal(rolled.rolls.length, 1);
assert.equal(rolled.known.hero.length, 1);
const faultyStore = {open(disk) {
  const vault = Store.open(disk);
  if (!vault.current) return vault;
  return {...vault, current: {...vault.current, play: {...vault.current.play, tick: 999}}};
}};
assert.throws(() => replay(ferry, seed, [opening[0]], faultyStore), /Restart divergence at command 1/);
console.log('PASS restarts · shared discoveries · confirm and cancel · seeded draw · injected divergence caught');

const summary = report(ferry);
assert.equal(summary.status, 'pass');
assert.equal(summary.states, scan.states);
assert.equal(summary.steps, scan.steps);
assert.equal(summary.goals, 2);
assert.deepEqual(summary.shortestLengths, [1, 2]);
assert.deepEqual(summary.sharedClueLengths, [4, 5]);
assert.equal(summary.restarts, 12);
assert.equal(summary.duplicateRetries, summary.restarts);
assert.deepEqual(summary.findings, []);
const aggregate = JSON.stringify(summary);
for (const value of [ferry.title, ferry.facts[0].text, ...scan.goals, 'private/', __dirname]) {
  assert.ok(!aggregate.includes(value));
}
assert.deepEqual(source, fs.readFileSync(fixture));
console.log('PASS aggregate evidence · 12 restarts and duplicate retries · public source unchanged');
