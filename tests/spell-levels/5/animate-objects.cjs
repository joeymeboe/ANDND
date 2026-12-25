'use strict';
const assert=require('node:assert/strict');
const H=require('../../../campaign/spell-levels/5/animate-objects.cjs');
const {cold,seats}=require('../../dm-spell-upper.cjs');
const {pilot}=require('../../spell-engine/pilot.cjs');
const sizes=['huge','medium','small','tiny','large'];
function scene(s){
  const entities=Object.entries(s.units).map(([id,u])=>({id,kind:u.kind??'creature',
    team:u.kind?'neutral':'ally',position:u.position}));
  return {entities,cells:entities.map(e=>e.position),known:()=>true,knownPoint:()=>true,
    ray:()=>({visible:true,clear:true,cover:0})};
}
let n=0;
for(const actor of seats)for(const rank of [5,6,7]){
  const {state:s}=pilot(actor);
  for(const [i,size]of sizes.entries())s.units[size]={kind:'object',size,magical:false,worn:false,carried:false,
    position:{q:i,r:1},legs:size==='medium',fixed:size==='huge',mark:'original'};
  const original=cold(s);
  const pack=rank===5?['huge','medium']:rank===6?['huge','medium','small','tiny']:['huge','medium','large'];
  const start=(s,targets)=>H.begin(s,{actor,rank,id:H.id,revision:1,targets},scene(s));
  assert.throws(()=>start(s,[...pack,rank===6?'large':'small']));
  assert.throws(()=>start(s,['tiny','tiny']));
  for(const k of ['magical','worn','carried']){
    const bad=cold(s);bad.units.tiny[k]=true;assert.throws(()=>start(bad,['tiny']));
  }
  const a=start(s,pack);assert.deepEqual(a,start(cold(s),pack));
  assert.equal(a.animations[actor].weight,[10,12,14][rank-5]);
  assert.equal(a.units.huge.speed,0);assert.equal(a.units.huge.hp,80);
  assert.equal(a.units.medium.mode,'walk');assert.equal(a.units.medium.attack.sides,6);
  const b=start(s,['tiny','small','medium','large']);
  assert.deepEqual(['tiny','small','medium','large'].map(k=>b.units[k].ac),[18,16,13,10]);
  assert(b.units.tiny.hover);
  const cmd={actor,revision:2,turn:0,instance:2,targets:pack,order:{kind:'guard',permitted:true}};
  const active=H.command(a,cmd);
  assert(!active.turn.bonus);assert.deepEqual(active.units.huge.order,active.units.medium.order);
  assert.throws(()=>H.command(active,{...cmd,revision:3}));
  assert.throws(()=>H.command(a,{...cmd,targets:['guardian']}));
  const distant=cold(a);distant.units.medium.position.q=101;
  assert.throws(()=>H.command(distant,cmd));
  const finish=(x,cause)=>H.end(x,{revision:x.revision,instance:2,actor,cause,target:'medium'});
  assert.throws(()=>finish(a,'expired'));
  assert.throws(()=>finish(a,'zero'));
  const gone=cold(active);gone.units.medium.hp=0;
  const partial=finish(gone,'zero');
  assert.deepEqual(partial.units.medium,s.units.medium);assert.equal(partial.units.huge.type,'construct');
  assert.deepEqual(finish(partial,'lost-focus').units,s.units);
  assert.deepEqual(finish({...active,clock:60},'expired').units,s.units);
  assert.deepEqual(s,original);
  n++;
}
console.log('Animate Objects',n,'weight, five sizes, shared order, range, turn cost, zero and expiry');
