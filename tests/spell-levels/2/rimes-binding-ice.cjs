'use strict';
const assert=require('node:assert/strict');
const {setup}=require('../../spell-world/bursts-paid.cjs');
const {scene}=require('../../spell-world/authority.cjs');
const {hash,cold}=require('../../spell-world/knowledge.cjs');
const {turn}=require('../3/magic-circle.cjs');
const {traits}=require('../../../campaign/spell-engine/conditions.cjs');
const ice=require('../../../campaign/spell-levels/2/rimes-binding-ice.cjs');
const {s,q,other,engine,journal}=setup(ice,'hero',3);
s.units[other].reachFeet=5;
const reader=journal(),quote=engine.quote(s,q);
const saved=reader.append(reader.begin(),{kind:'confirm',choice:q,quote,replace:null},
  (n,i)=>n===8?3:i===4?18:4);
const out=reader.restore(cold(saved));
assert.deepEqual(out,saved.state);
assert.equal(out.casters.hero.pools['slot-3'].remaining,s.casters.hero.pools['slot-3'].remaining-1);
assert.deepEqual(out.last.rolls.map(x=>x.sides),[8,8,8,8,20,20]);
assert.equal(out.units[other].hp,94);
assert.equal(out.units.watcher.hp,88);
assert(!traits(out,'watcher').canMove&&traits(out,'watcher').canAct);
assert(!ice.hindered(out,other));
const fresh=turn(out,other);
fresh.units.watcher.hidden=false;
const released=ice.free(fresh,{actor:other,kind:'free',revision:fresh.revision,turn:fresh.turnNo,
  stamp:fresh.sceneStamp,reviewed:true,reachReviewed:true,target:'watcher',instance:out.last.local.instance,
  caster:q.actor},scene(fresh,other));
assert(traits(released,'watcher').canMove);
assert.equal(released.turn.actions,0);
assert.deepEqual(released.casters,out.casters);
console.log(JSON.stringify({id:q.id,actor:q.actor,rank:q.rank,journal:hash(saved),released:hash(released)}));
