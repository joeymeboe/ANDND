// Offline story playtester. Only the public sample is loaded from disk.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {Area, AreaPlay: Play, AreaStore: Store} = require('./game-runtime.cjs');

const ferry = Area.read(fs.readFileSync(path.join(__dirname, '../game/ferry.json'), 'utf8'));
const start = (area, seed) => Play.create(area, {play: '0'.repeat(24), seed, rng: 2});
const other = actor => actor === 'hero' ? 'ally' : 'hero';
const signals = [];
for (let level = [''], size = 1; size <= 6; size++) {
  level = level.flatMap(prefix => [prefix + 's', prefix + 'l']);
  signals.push(...level);
}

// Mirror the reader, journal and time menus. Resolve the visible index just
// as area-ui does. Never read the authored answer when choosing a signal.
function choices(area, state, engine = Play, view = engine.view(area, state)) {
  if (state.ending) return [];
  const options = engine.options(area, state);
  const actions = [];
  for (const {verb, n} of view.actions) {
    const option = options[n];
    if (option?.verb !== verb) throw Error('Visible action does not match the menu');
    if (verb === 'ring') {
      const first = options.find(action => action.verb === 'ring');
      if (option === first) {
        for (const pattern of signals) actions.push({verb, id: first.id, pattern});
      }
    } else if (verb === 'advance') {
      actions.push({verb, amount: 1});
      const left = view.clock.limit - view.clock.tick;
      if (left > 1) actions.push({verb, amount: left});
    } else {
      actions.push(option.id ? {verb, id: option.id} : {verb});
    }
  }
  if (!state.pending) {
    actions.push({verb: 'switch'});
    if (view.together) {
      if (area.routes.length && area.digest !== ferry.digest) actions.push({verb: 'group'});
      for (const fact of state.known[state.actor]) {
        if (!state.known[other(state.actor)].includes(fact)) actions.push({verb: 'report', fact});
      }
    }
  }
  return actions;
}

// In the story controls above, journal prose, receipts and previous roll
// logs do not affect eligibility or future rolls. Keep the original history
// in each representative for step and replay, but merge equivalent loops.
function key(state) {
  const {history, revision, rolls, ...decisions} = state;
  return JSON.stringify(decisions);
}

function routeTargets(area, state) {
  const targets = new Map();
  if (state.pending) return targets;
  const at = state.at[state.actor];
  for (const route of area.routes) {
    if (!state.sharedRoutes.includes(route.id) &&
        route.needs?.some(f => !state.known[state.actor].includes(f))) continue;
    if (at === route.from) targets.set(route.id, route.to);
    if (at === route.to && route.back) targets.set(route.id, route.from);
  }
  return targets;
}

// Scan all rendered strings including journal entries on repeated states.
function checkView(area, state, view, issue) {
  const hidden = area.facts.filter(f => !state.known[state.actor].includes(f.id));
  function visit(value) {
    if (typeof value === 'string') {
      for (const fact of hidden) {
        if (value.includes(fact.text)) issue('clue-leak', state, fact.id);
      }
    } else if (value && typeof value === 'object') {
      for (const field of Object.values(value)) visit(field);
    }
  }
  if (hidden.length) visit(view);
}

const trace = state => state.history.map(h => h.action);

function explore(area, {seed = 16, maxStates = 10000, maxSteps = 100000, engine = Play} = {}) {
  if (![maxStates, maxSteps].every(n => Number.isSafeInteger(n) && n > 0)) throw Error('Invalid search budget');
  const goals = area.events.filter(e => ['finish', 'ring', 'deadline'].includes(e.on)).map(e => e.id);
  const problems = new Map(), paths = new Map(), sharedPaths = new Map();
  const initial = start(area, seed);
  const nodes = [{state: initial, parents: new Set()}];
  const ids = new Map([[key(initial), 0]]);
  const finishers = new Set();
  let steps = 0, limit = area.encounter ? 'encounter' : null;
  function issue(kind, state, id = null) {
    const actor = state.actor, at = state.at[actor];
    const tag = JSON.stringify([kind, id, actor, at]);
    if (!problems.has(tag)) problems.set(tag, {kind, id, actor, at, path: trace(state)});
  }
  // Stop at the first budget boundary. Never infer unreachable goals or
  // softlocks from the unexplored part of a campaign.
  search: for (let index = 0; index < nodes.length && !limit; index++) {
    const {state} = nodes[index];
    if (state.ending) continue;
    const view = engine.view(area, state);
    if (index === 0) checkView(area, state, view, issue);
    const actions = choices(area, state, engine, view);
    const targets = routeTargets(area, state);
    for (const id of targets.keys()) {
      if (!actions.some(x => x.verb === 'go' && x.id === id)) issue('route-missing', state, id);
    }
    for (const action of actions) {
      if (steps >= maxSteps || state.revision >= 3000) {
        limit = steps >= maxSteps ? 'steps' : 'history';
        break search;
      }
      steps++;
      let next;
      try {
        next = engine.step(area, state, Play.request(area, state, action));
      } catch {
        issue('rejected-' + action.verb, state, action.id);
        continue;
      }
      if (action.verb === 'go') {
        const target = targets.get(action.id), ally = other(state.actor);
        if (!target || next.at[state.actor] !== target ||
            next.at[ally] !== (state.grouped ? target : state.at[ally])) {
          issue('route-arrival', state, action.id);
        }
      }
      checkView(area, next, engine.view(area, next), issue);
      const signature = key(next);
      if (!ids.has(signature)) {
        if (nodes.length >= maxStates) {
          limit = 'states';
          break search;
        }
        ids.set(signature, nodes.length);
        if (next.ending) {
          finishers.add(nodes.length);
          if (!paths.has(next.ending)) paths.set(next.ending, trace(next));
          if (!sharedPaths.has(next.ending) && next.history.some(h => h.action.verb === 'report')) {
            sharedPaths.set(next.ending, trace(next));
          }
        }
        nodes.push({state: next, parents: new Set()});
      }
      nodes[ids.get(signature)].parents.add(index);
    }
  }
  let stranded = null;
  if (!limit && goals.length) {
    // Set iteration also visits newly added parents. Cycles with no way to
    // finish are caught even when every node still offers actions.
    for (const i of finishers) for (const from of nodes[i].parents) finishers.add(from);
    stranded = nodes.length - finishers.size;
    if (stranded) issue('softlock', nodes.find((_, i) => !finishers.has(i)).state);
    for (const id of goals) if (!paths.has(id)) issue('unreachable', initial, id);
  }
  const issues = [...problems.values()];
  const status = issues.length ? 'fail' : limit || !goals.length ? 'incomplete' : 'pass';
  return {status, limit, seed, states: nodes.length, steps, goals, paths, sharedPaths, stranded, issues};
}

// A separate two-generation disk per path. No default storage or persistable
// play identity is ever requested from the app.
function memoryDisk() {
  const slots = ['', ''];
  return {
    read: index => slots[index],
    write(index, expected, body) {
      if (slots.some((slot, i) => slot !== expected[i])) return false;
      slots[index] = body;
      return true;
    }
  };
}

function replay(area, seed, actions, store = Store) {
  const disk = memoryDisk();
  let vault = store.open(disk);
  let expected = start(area, seed);
  vault.commit(Store.add(Store.empty(), {area, play: expected, board: null, draft: ''}));
  for (const action of actions) {
    const command = Play.request(area, expected, action);
    expected = Play.step(area, expected, command);
    vault.send(command);
    const generation = vault.revision;
    vault = store.open(disk);
    const slot = vault.current;
    if (vault.recovered || !slot || slot.reserved || generation !== vault.revision ||
        Area.canonical(expected) !== Area.canonical(slot.play) ||
        Area.canonical(Play.view(area, expected)) !== Area.canonical(Play.view(slot.area, slot.play))) {
      throw Error('Restart divergence at command ' + expected.revision);
    }
    // Verify history and compare-and-swap receipts independently of the generation.
    Store.inspect(slot, true);
    vault.send(command);
    if (generation !== vault.revision || vault.current.play !== slot.play) {
      throw Error('Duplicate command changed the save at command ' + expected.revision);
    }
  }
  return expected;
}

function report(area, options) {
  const result = explore(area, options);
  const {seed, states, steps, status, limit, goals, paths, sharedPaths, stranded, issues} = result;
  let restarts = 0;
  for (const [ending, actions] of [...paths, ...sharedPaths]) {
    const actual = replay(area, seed, actions);
    if (actual.ending !== ending) throw Error('Ending changed after restart');
    restarts += actions.length;
  }
  // Only aggregates are suitable for the saved evidence. The API keeps
  // reproductions in memory for debugging on the same public fixture.
  return {
    status, limit, seed, states, steps, stranded,
    goals: goals.length,
    shortestLengths: [...paths.values()].map(p => p.length),
    sharedClueLengths: [...sharedPaths.values()].map(p => p.length),
    restarts, duplicateRetries: restarts,
    findings: issues.map(p => p.kind)
  };
}

module.exports = {ferry, start, choices, explore, replay, report};
if (require.main === module) {
  const result = report(ferry);
  console.log(JSON.stringify(result, null, 2));
  if (result.status !== 'pass') process.exitCode = 1;
}
