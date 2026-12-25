'use strict';
// Eight earned synthetic casts through the shared registration boundary.
const assert=require('node:assert/strict');
const W=require('../../campaign/spell-build/pilot/world.cjs');
const {bind}=require('../../campaign/spell-build/bind.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {grant,scene:base}=require('../spell-world/authority.cjs');
const {setup,p}=require('../spell-world/travel.cjs');
const library=require('../spell-source-join.cjs');
const timing=require('../../game/spell-timing.js');
const fields=require('../../campaign/spell-engine/fields.cjs');
const focus=require('../../campaign/spell-focus.cjs');
const clone=x=>JSON.parse(JSON.stringify(x));
const cell=q=>p(q,0);
function scene(s,k){
  const sc=base(s,k);
  for(const e of sc.entities)e.kind=s.units[e.id].kind??'creature';
  return sc;
}
const piece=(q,props={})=>({kind:'object',place:'room',position:cell(q),occupies:false,
  heldBy:null,wornBy:null,carriedBy:null,secured:false,flammable:true,burning:false,...props});
const ids=W.definitions.map(d=>d.id);
assert.equal(ids.length,8);
assert.throws(()=>W.build({...W.definitions[0],sides:99},()=>({})));
const lookup=(s,actor)=>({pick:{...s.offer,revision:s.revision,actor}});
const handlers=bind(library,ids,new Map(ids.map(id=>[id,{lookup}])));
const engine=create(library,scene,handlers);
function room(id,rank,targets=[],props={}){
  const {s}=setup('hero',id,rank);
  for(const u of Object.values(s.units))Object.assign(u,{hp:50,maxHp:50,grounded:true,
    saves:{dex:0,con:0,str:0,wis:0},conditions:[],conditionImmunities:[],type:'humanoid'});
  s.casters={hero:grant('hero',id)};
  Object.assign(s,{context:'room',turnNo:1,areas:{},effects:[],turn:timing.start('hero',Object.keys(s.units))});
  s.offer={spell:id,place:'room',stamp:'room',rank,subjects:targets,complete:true,reviewed:true,...props};
  const q={schema:1,revision:1,actor:'hero',id,provider:'class',mode:rank?'slot':'cantrip',
    rank,decision:'pick',targets,trigger:null};
  function cast(dice,change){
    const before=clone(s),ticket=engine.quote(s,q);
    assert.deepEqual(before,s);
    if(change){
      const stale=clone(s);change(stale);
      let drew=false;
      assert.throws(()=>engine.commit(stale,q,ticket,null,()=>{drew=true;return 1}));
      assert(!drew);
    }
    const n=engine.commit(s,q,ticket,null,(d,i)=>dice[i]===0?d:dice[i]);
    assert.equal(n.last.rolls.length,dice.length);
    assert.equal(n.revision,2);assert.equal(n.turn.actions,0);
    if(rank)assert.equal(n.casters.hero.pools[ticket.pool].remaining,s.casters.hero.pools[ticket.pool].remaining-1);
    else assert.deepEqual(n.casters,s.casters);
    assert.deepEqual(s,before);
    return n;
  }
  return {s,q,cast};
}
const motion={contactFree:true,orderReviewed:true,pathsReviewed:true};
const forward={includeOrigin:false,direction:{q:1,r:0},objectsReviewed:true};
// Keep a narrow entry point for the later object and terrain review.
if(!process.argv.includes('--edges')){
{
  const {s,cast}=room('arms-of-hadar',2);
  Object.assign(s.units.watcher,{hidden:true,position:cell(2)});
  const n=cast([3,3,3,1,20],x=>x.units.watcher.position=cell(4));
  assert.deepEqual(Object.values(n.units).map(u=>u.hp),[50,41,46]);
  assert(!n.turn.reactions.ally&&n.turn.reactions.watcher);
  assert(timing.next(n.turn,'ally').reactions.ally);
}
{
  const {s,cast}=room('burning-hands',1,[],forward);
  s.units.wood=piece(2);s.units.pack=piece(1,{heldBy:'ally'});
  const n=cast([4,4,4,1],x=>x.units.wood.wornBy='hero');
  assert.equal(n.units.ally.hp,38);assert(n.units.wood.burning&&!n.units.pack.burning);
}
{
  const {s,cast}=room('catapult',2,['stone'],{...motion,objectsReviewed:true,groundReviewed:true,
    trajectoryReviewed:true,path:[2,3,4].map(cell)});
  s.units.stone=piece(1,{weightLb:9,hp:20,maxHp:20,simpleDamage:true});
  s.units.ally.position=cell(2);s.units.watcher.position=cell(3);
  const n=cast([20,1,4,4,4,4],x=>x.units.stone.weightLb=11);
  assert.deepEqual([n.units.ally.hp,n.units.watcher.hp,n.units.stone.hp,n.units.stone.position.q],[50,34,4,3]);
}
{
  const {s,cast}=room('dissonant-whispers',1,['ally'],{...motion,hearingReviewed:true,audible:true,
    speedReviewed:true,speed:10,hazardsReviewed:true,safe:true,maximum:true,noOpportunityAttacks:true,path:[2,3].map(cell)});
  const n=cast([1,4,4,4],x=>x.offer.safe=false);
  assert.deepEqual([n.units.ally.hp,n.units.ally.position.q,n.turn.reactions.ally,n.units.ally.remaining],[38,3,false,15]);
  s.units.ally.conditions.push({kind:'deafened',id:'quiet'});
  const quiet=cast([4,4,4]);
  assert.equal(quiet.units.ally.hp,44);assert(quiet.turn.reactions.ally);
}
{
  const {s,cast}=room('earth-tremor',2,[],{groundReviewed:true,ground:[0,1,2].map(q=>
    ({cell:cell(q),material:q===1?'stone':'other'}))});
  s.units.watcher.position=cell(2);
  const n=cast([4,4,1,20]);
  assert(n.units.ally.conditions.some(c=>c.kind==='prone')&&n.units.watcher.hp===50);
  const field=n.last.local.report.field;
  assert(n.areas[field].difficult&&n.areas[field].cells.length===1);
  const work={actor:'hero',revision:2,stamp:n.sceneStamp,field,point:cell(1),reviewed:true,
    uninterrupted:true,manual:true,started:n.clock,finished:n.clock+60};
  assert.throws(()=>W.clear(n,work));n.clock+=60;
  assert(!W.clear(n,work).areas[field]);
}
{
  const {s,cast}=room('thunderwave',1,[],{...forward,...motion,paths:{ally:[2,3].map(cell),box:[3,4].map(cell)}});
  s.units.box=piece(2);
  const n=cast([5,5,1]);
  assert.deepEqual([n.units.ally.hp,n.units.ally.position.q,n.units.box.position.q,
    n.last.local.report.sound.feet],[40,3,4,300]);
}
{
  const {cast}=room('infestation',0,['ally'],{...motion,neighborsReviewed:true,speedReviewed:true,speed:30});
  const n=cast([1,4,4,4,3]);
  assert.deepEqual([n.units.ally.hp,n.units.ally.position.q],[38,2]);
  assert.equal(cast([1,4,4,4,1]).units.ally.position.q,1);
}
{
  const {s,cast}=room('create-bonfire',0,[],{center:cell(1),objectsReviewed:true,ground:true});
  s.units.wood=piece(1);
  let n=clone(cast([3,3,3,20]));
  assert(n.units.wood.burning&&n.units.ally.hp===50&&focus.current(n,'hero'));
  n.turn=timing.next(n.turn,'ally');n.turnNo++;
  const edge=()=>({kind:'walk',turn:n.turnNo,actor:'ally',revision:n.revision,reviewed:true,stamp:n.sceneStamp});
  function walk(q,damage){
    n=fields.step(n,{...edge(),to:cell(q)},(d,i)=>i?damage:1,scene).world;
  }
  n.units.ally.remaining=25;
  walk(2);walk(1,3);walk(2);walk(1);
  assert.equal(n.units.ally.hp,41);
  const event={...edge(),instance:2,kind:'end'};
  n=W.end(n,event,(d,i)=>i?2:1,scene).world;
  assert.equal(n.units.ally.hp,35);
  assert.throws(()=>W.end(n,{...event,revision:n.revision},()=>1,scene));
  focus.release(n,'hero');assert(!n.effects.length);
}
console.log('PASS world pilot, eight registered spells, private choices and measured continuations.');
}
{
  const {s,cast}=room('earth-tremor',1,[],{groundReviewed:true,
    ground:[0,1,2].map(q=>({cell:cell(q),material:q===1?'loose-earth':'other'}))});
  delete s.units.hero.saves.dex;
  const n=cast([5,20],x=>x.offer.ground.pop());
  const {step}=require('../../campaign/spell-world/movement.cjs');
  n.units.ally.position=cell(3);
  const result=step(n,n.places.room,{kind:'walk',subject:'hero',path:[cell(1)],revision:n.revision});
  assert.equal(result.world.units.hero.remaining,5);
}
{
  const {s,cast}=room('catapult',1,['vial'],{...motion,objectsReviewed:true,
    groundReviewed:true,trajectoryReviewed:true,path:[2,3].map(cell)});
  s.units.vial=piece(1,{weightLb:4,hp:7,maxHp:7,simpleDamage:true});
  s.units.crate=piece(3,{solid:true,simpleDamage:true,hp:20,maxHp:20});
  const n=cast([4,4,4],x=>x.effects.push({spell:'enlarge-reduce',target:'vial',start:100,until:125,
    weightLb:4,scale:{weightFactor:8}}));
  assert(n.units.vial.destroyed&&n.units.crate.hp===8);
}
{
  const {s,cast}=room('thunderwave',1,[],{...forward,...motion,paths:{ally:[2,3].map(cell),box:[3,4].map(cell)}});
  s.units.box=piece(2);
  const n=cast([3,3,20],x=>x.effects.push({spell:'immovable-object',target:'box',start:100,until:120}));
  assert.equal(n.units.ally.position.q,1);assert.equal(n.units.box.position.q,4);
}
{
  const {cast}=room('create-bonfire',0,[],{center:cell(2),ground:true,objectsReviewed:true});
  const n=cast([]),link=n.effects[0];
  n.units.book=piece(2,{carriedBy:'ally'});
  assert(!W.onObject(n,link,'book'));
  n.units.book.carriedBy=null;
  assert(W.onObject(n,link,'book')&&!W.onObject(n,link,'book'));
  n.clock=link.until;
  assert.throws(()=>W.onObject(n,link,'book'));
}
console.log('PASS world object transitions, collision, projected weight, locked item and terrain cost.');
