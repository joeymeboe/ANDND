'use strict';
// An existing cast is offered to an eligible counter caster. Suppressing the
// control link makes the reaction available without spending it.
const assert=require('node:assert/strict');
const {pilot,scene,library}=require('./pilot.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {derive}=require('../../campaign/spell-access.cjs');
const counter=require('../../campaign/spell-levels/3/counterspell.cjs');
const {state:s}=pilot();
const engine=create(library,scene,[counter]);
s.casters.ally={...derive(library,{actor:'ally',cls:'wizard',level:5,mods:{int:3},
  learned:[counter.id],prepared:[counter.id]}),components:s.casters.ally.components};
s.counterOffers={ally:['hero']};
s.interrupt={frames:[{actor:'hero',rank:1}]};
const row={spell:'confusion',target:'ally',caster:'guardian',instance:1,rank:4,
  concentration:true,start:0,until:60};
s.effects.push(row);
assert.deepEqual(engine.offers(s),[]);
row.suppressed=true;
assert(engine.offers(s).some(o=>o.kind==='counter'));
assert(s.turn.reactions.ally);
console.log('Confusion · no offer while active, eligible again under suppression');
