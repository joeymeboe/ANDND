'use strict';
const h=require('../../../campaign/spell-levels/4/control-water.cjs');
const {site,prepare,invalid,commit,scene,low,high,no,event,turn,assert,point,cold,Focus}=require('../../dm-spell-nature.cjs');
const {sha}=require('../../dm-spell-ceremony.cjs');
const outputs=[];
function setup(actor,rank,context,kind,selection){
  const f=prepare(site(h,actor,rank,context),h);
  f.a.selection=selection;
  f.s.areas={};f.s.roundNo=2;
  f.water=f.site.water={kind,free:true,cells:Array.from({length:10},(_,i)=>point(2+i))};
  return f;
}
function cast(f,draw=no){
  const s=commit(f,draw),k='slot-'+f.q.rank;
  assert.equal(s.casters[f.actor].pools[k].remaining,f.s.casters[f.actor].pools[k].remaining-1);
  assert.deepEqual(s.casters[f.other],f.s.casters[f.other]);
  outputs.push({actor:f.actor,rank:f.q.rank,context:f.s.context,mode:f.a.selection.mode,digest:sha(s)});
  return s;
}
const view=s=>h.project(s,scene(s),2);
const change=(s,selection)=>h.change(s,event(s,'change',{selection,transitionReviewed:true}),scene(s),no);
{
  const f=setup('hero',4,'board','standing',{mode:'flood',rise:20});
  Object.assign(f.water,{flood:{rise:20,reviewed:true,spill:[point(12)]},trenchReviewed:true,toBottom:true,across:true,
    trench:[5,6,7].map(point),banks:[4,8].map(point)});
  invalid(f,(s,a)=>a.selection.rise=21,(s,a,q,z)=>z.water.free=false);
  const s=cast(f);assert.equal(view(s).wet.length,11);
  assert.throws(()=>change(s,{mode:'part'}));
  const part=change(turn(s),{mode:'part'});
  assert.equal(view(part).wet.length,7);
  assert.deepEqual(part.casters,s.casters);assert.equal(part.turn.actions,0);
  const again=change(turn(part),f.a.selection);
  assert.equal(again.waterRefills[0].until,6);
  const done=cold(part);Focus.release(done,f.actor);done.revision++;
  assert.equal(h.reconcile(part,done).waterRefills[0].until,6);
  assert.equal(view(done),null);
}
{
  const f=setup('hero',5,'room','flowing',{mode:'redirect',direction:{q:0,r:0,z:1}});
  f.water.currentReviewed=true;
  invalid(f,(s,a)=>a.selection.direction.q=1);
  const s=cast(f);assert.deepEqual(view(s).direction,f.a.selection.direction);
  s.clock=600;assert.equal(view(s),null);
}
{
  const f=setup('ally',6,'field','open',{mode:'wave'});
  f.s.units.boat={vehicle:true,kind:'object',authorized:true,unoccupied:true,size:'medium',
    place:'room',position:point(3)};
  f.water.lanes=[f.water.cells];f.water.travelReviewed=true;
  invalid(f,s=>s.units.boat.unoccupied=false,s=>s.units.guardian.position=point(11));
  const s=cast(f,high);
  assert.deepEqual(s.units.boat.position,point(11));assert(!s.units.boat.capsized);
  const next=turn(s),e=event(next,'wave',{travelReviewed:true});
  const result=h.change(next,e,scene(next),low);
  assert(result.units.boat.capsized);
  assert.deepEqual(result,h.change(cold(next),e,scene(next),low));
  assert.throws(()=>h.change(result,event(result,'wave',{travelReviewed:true}),scene(result),no));
}
{
  const f=setup('ally',7,'board','standing',{mode:'whirlpool'});
  Object.assign(f.water,{width:50,length:50,depth:25,vortexReviewed:true,vortex:[4,5,6,7,8].map(point)});
  f.s.units.debris={kind:'object',simpleDamage:true,place:'room',hp:20,maxHp:20,position:point(4),occupies:false};
  invalid(f,(s,a,q,z)=>z.water.depth=24);
  const s=cast(f),victim=turn(s,'guardian');
  const e=event(victim,'pull',{cadenceApproved:true,submerged:true,path:[point(9),point(8)]});
  const pulled=h.pull(victim,e,scene(victim),low);
  assert(pulled.effects[0].caught.guardian);assert.equal(pulled.units.guardian.hp,118);
  assert.deepEqual(pulled.units.guardian.position,point(8));
  assert.throws(()=>h.vortex(pulled,event(pulled,'enter',{from:point(9),submerged:true,entryReviewed:true}),scene(pulled),no));
  const escaped=h.swim(pulled,event(pulled,'swim',{submerged:true,plainChecks:true}),scene(pulled),high);
  assert.equal(escaped.turn.actions,0);assert.equal(escaped.lastNature.events[0].roll.die.length,2);
  assert(!escaped.effects[0].caught.guardian);
  const start=turn(escaped);
  const saved=h.vortex(start,event(start,'start',{submerged:true}),scene(start),high);
  assert.equal(saved.units.guardian.hp,110);
  const object=x=>event(x,'round',{actor:'debris',remained:true,submerged:true,round:x.roundNo});
  const hit=h.vortex(s,object(s),scene(s),low);
  assert.equal(hit.units.debris.hp,18);
  assert.throws(()=>h.vortex(hit,object(hit),scene(hit),no));
}
console.log(JSON.stringify({id:h.id,outputs}));
