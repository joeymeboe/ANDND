'use strict';
// Exercise a real attack through the tactical decision, including its cost.
// No practice-only enemy, cooldowns or separate practice victory rules.
const assert=require('node:assert/strict'),B=require('./class-board54.cjs');
const {Characters:C,Square,createTactics}=require('../campaign/game-runtime.cjs'),K=C.creator2;
const map={...require('../campaign/square.json'),startLevel:1,start:{hero:[2,1],ally:[2,2]}};
const party=K.party(K.defaults('fighter'),K.defaults('wizard'));
const state=doc=>B.engage(doc,B.actors(doc,1356,'fighter',party));
const s=state(map),t=createTactics(Square.map(map).adapter(s));
const aim={action:'strike',target:'guardian'},hit={kind:'act',aim};
assert.equal(t.owner(s.battle),'hero');
assert.throws(()=>t.step(s.battle,'ally',hit));
const far={...map,start:{...map.start,hero:[1,1]}};
assert.throws(()=>B.confirm(far,state(far),aim));
const next=B.confirm(map,s,aim);
assert(!next.battle.units.hero.action);
assert.throws(()=>t.step(next.battle,'hero',hit));
assert(next.battle.rolls.length>s.battle.rolls.length);
const tape=next.battle.rolls.slice(s.battle.rolls.length);
assert.throws(()=>t.step(s.battle,'hero',hit,tape.slice(1)));
assert.throws(()=>t.step(s.battle,'hero',hit,tape.concat(tape[0])));
assert.deepEqual(B.verify(map,JSON.parse(JSON.stringify(next))),next);
console.log('Combat · range, ownership, confirmation, action budget, roll tape and restore passed');
