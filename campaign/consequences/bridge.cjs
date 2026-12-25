'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const journal = require('../continuity63.cjs');

function bind(world, source) {
  const {profiles, speakers = {}, incidents = {}, hooks = {}, ...rules} = structuredClone(source);
  const core = require('./core.cjs').compile(rules);
  const actors = require('./actors.cjs').compile(core, profiles);
  for (const [id, effects] of Object.entries(hooks)) {
    assert(!id.startsWith('npc:'));
    core.checkEffects(effects);
  }
  for (const npc of Object.values(speakers)) assert(Object.hasOwn(profiles, npc));
  for (const {npc, fact} of Object.values(incidents)) {
    assert(profiles[npc]?.combat && profiles[npc].offenses?.includes(fact));
    core.checkEffects([{fact,value:true}]);
  }
  // continuity63 owns 'inside' unconditionally on the street. Keep
  // interruptions on other cells, away from that reserved transition.
  for (const npc of Object.values(rules.actors)) assert.notEqual(npc.place, world.street);
  const code = [__filename, require.resolve('./actors.cjs'), require.resolve('./core.cjs'), require.resolve('../spell-engine/rolls.cjs')]
    .map(file => journal.digest(fs.readFileSync(file, 'utf8')));
  const pin = journal.digest([world.pin, source, code]);

  function read(s) {
    const state = s.encounter ?? core.create(s.seconds);
    assert.equal(state.time, s.seconds);
    actors.validate(state);
    return state;
  }
  
  
  throw Error('Campaign replay unavailable.');
}
module.exports = {bind};
