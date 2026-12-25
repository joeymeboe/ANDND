'use strict';
// An original depot drill. Actions affect the drill only.
const {bind} = require('./bridge.cjs');
const assert = require('node:assert/strict');
const world = {
  pin:'depot.2', street:'gate',
  options(s) {
    return s.position === 'gate' ? [{id:'enter',label:'Enter depot'}] :
      [{id:'leave',label:'Return to the gate'}, {id:'read',label:'Read the posted route'},
        ...(s.encounter?.facts.theft ? [] : [{id:'take',label:'Steal the depot seal'}])];
  },
  apply(s, party, id) {
    if (id === 'read') s.log.push('The cart follows the canal.');
    else if (id === 'take') s.log.push('You take the seal.');
    else s.position = id === 'enter' ? 'depot' : 'gate';
    s.seconds += 6;
  }
};
const known = fact => [{fact, value:true}, {fact, witness:['player']}];
const has = fact => ({fact, eq:true});
function depot() {
  return bind(world, {
    facts:{posted:false, explained:false, ready:false, challenge:false, theft:false},
    actors:{watch:{place:'depot',status:'neutral'}},
    goals:{route:{routes:[{when:has('posted')},{when:has('explained')}], reward:known('ready')}},
    hooks:{read:known('posted'),take:known('theft')},
    incidents:{take:{npc:'watch',fact:'theft'}},
    profiles:{watch:{name:'Depot guard',goal:'defend',witnessFact:'challenge',
      attackable:true,offenses:['theft'],combat:{hp:6,ac:10,attack:2,die:4,bonus:0},
      dialogue:[
        {id:'route',label:'Ask for directions',text:'Follow the cart beside the canal.',effects:known('explained')},
        {id:'warn',label:'Challenge the guard',text:'The guard draws a club.',threat:true}
      ]}}
  });
}
function model(api = depot()) {
  const party = [{id:'hero',level:2,scores:{str:16,dex:14,con:14}}];
  return {
    initial:() => ({position:world.street,seconds:0,log:[],rolls:[]}),
    actions:s => api.adapter.options(s, party).map(a => a.id),
    advance(s, id) {
      const draft = structuredClone(s);
      api.adapter.apply(draft, party, id, (sides, why) => {
        const n = (draft.rolls.length * 7 + 13) % sides + 1;
        draft.rolls.push({n, sides, why});
        return n;
      });
      return draft;
    },
    verify(s) {
      const state = s.encounter || api.core.create();
      api.actors.validate(state);
      assert.equal(state.time, s.seconds);
      assert.equal(api.core.objectives(state).route, state.facts.ready ? 'completed' : 'open');
      assert.equal(state.facts.ready, state.facts.posted || state.facts.explained);
      if (api.actors.locked(state)) assert(this.actions(s).every(id => id.startsWith('npc:')));
    }
  };
}
module.exports = {depot, model};
