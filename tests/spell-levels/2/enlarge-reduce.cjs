'use strict';
const assert=require('node:assert/strict');
const {ready,cast,suppress,Links,cold,p}=require('./protection-from-poison.cjs');
const h=require('../../../campaign/spell-levels/2/enlarge-reduce.cjs');
const {abilityCheck}=require('../../../campaign/spell-support.cjs');
const {save}=require('../../../campaign/spell-engine/saves.cjs');
const f=ready(h,2,'powdered-iron'),{s,q,a,other,engine}=f;
Object.assign(s.units[other],{size:'medium',weightLb:160,willing:false,saves:{str:1,con:0}});
s.units.gear={kind:'object',instance:'item.1',position:p(1,0),place:'room',
  occupies:false,destroyed:false,heldBy:other,carriedBy:other};
Object.assign(a,{target:other,gearReviewed:true,spaceReviewed:true,mode:'enlarge',maxFactor:2});
engine.quote(s,q);
a.mode='reduce';delete a.maxFactor;
const absent=cold(s);delete absent.localChoice.spaceReviewed;
assert.throws(()=>engine.quote(absent,q));
const n=cast(f,d=>{assert.equal(d,20);return 1});
assert(!n.last.events[0].save.passes);
assert.deepEqual(h.projection(n,other),{size:'small',factor:0.5,weightFactor:0.125,weightLb:20});
assert.equal(h.equipment(n,other,'gear'),0.5);
const dice=[19,4,18,3];
assert.equal(abilityCheck(n,other,{ability:'str',dc:15,mod:1},()=>dice.shift()).kept,4);
assert.equal(save(n,other,'str',15,0,()=>dice.shift()).kept,3);
const e={actor:other,item:'gear',serial:'item.1',reviewed:true,revision:n.revision,
  stamp:n.sceneStamp,instance:n.revision};
assert.deepEqual(h.damage(n,{...e,hit:true,weaponAttack:true,critical:false,amount:2},()=>4),
  {amount:0,values:[4]});
assert(!h.projection(suppress(n),other));
const loose=cold(n);loose.units.gear.heldBy=null;loose.units.gear.carriedBy=null;
const dropped=h.dropped(loose,{...e,kind:'drop'});
dropped.units.gear.heldBy=other;
assert.equal(h.equipment(dropped,other,'gear'),1);
assert(!h.projection(Links.advance(dropped,60),other));
console.log('Enlarge/Reduce · paid replay, failed Con, 160 to 20 lb, Str checks and saves, damage floor, dropped gear and expiry');
