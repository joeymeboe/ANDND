'use strict';
const assert=require('node:assert/strict');
const P=require('../../campaign/spell-build/integration/pools.cjs');
const {bind}=require('../../campaign/spell-build/bind.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {segment}=require('../../campaign/spell-replay.cjs');
const C=require('../../campaign/spell-engine/conditions.cjs');
const Attacks=require('../../campaign/spell-engine/attacks.cjs');
const Focus=require('../../campaign/spell-focus.cjs');
const Links=require('../../campaign/spell-engine/links.cjs');
const Falls=require('../../campaign/spell-world/falling.cjs');
const Timing=require('../../game/spell-timing.js');
const {grant,scene:base,none}=require('../spell-world/authority.cjs');
const {setup,p}=require('../spell-world/travel.cjs');
const library=require('../spell-source-join.cjs');
const cold=x=>JSON.parse(JSON.stringify(x));
const ids=P.definitions.map(d=>d.id);
const lookup=(s,actor)=>({pick:{...s.offer,actor,revision:s.revision}});
const handlers=bind(library,ids,new Map(ids.map(id=>[id,{lookup}])));
function scene(s,actor){
  const f=base(s,actor);
  for(const t of f.entities)t.kind=s.units[t.id].kind??'creature';
  return f;
}
const engine=create(library,scene,handlers);
function room(id,rank,subjects,terms){
  const {s}=setup('hero',id,rank);
  Object.assign(s,{effects:[],turnNo:1,turn:Timing.start('hero'),casters:{hero:grant('hero',id)},
    offer:{stamp:'room',place:'room',spell:id,rank,subjects,complete:true,reviewed:true,...terms}});
  for(const u of Object.values(s.units))Object.assign(u,{maxHp:15,conditions:[],conditionImmunities:[],
    type:'humanoid',saves:{dex:0},held:[],grounded:true,magicSleepImmune:false});
  return s;
}
function choice(s){
  const {spell:id,rank,subjects:targets}=s.offer;
  return {schema:1,revision:s.revision,id,actor:'hero',provider:'class',mode:rank?'slot':'cantrip',
    rank,targets,decision:'pick',trigger:s.turn.prompt?.event??null};
}
function cast(s,values=[],sides=20){
  const q=choice(s),{rank}=q;
  const original=cold(s),quote=engine.quote(s,q);
  const stale=cold(s);stale.offer.reviewed=false;
  assert.throws(()=>engine.commit(stale,q,quote,quote.replace,none));
  const reader=segment(library,scene,s,handlers);
  const record=reader.append(reader.begin(),{kind:'confirm',choice:q,quote,replace:quote.replace},
    (d,i)=>{assert.equal(d,sides);return values[i]});
  const n=reader.restore(cold(record));
  assert.deepEqual(n,record.state);
  assert.equal(n.last.rolls.length,values.length);
  assert.equal(n.turn.actions,Number(!!q.trigger));
  if(rank)assert.equal(n.casters.hero.pools[quote.pool].remaining,s.casters.hero.pools[quote.pool].remaining-1);
  else assert.deepEqual(n.casters,s.casters);
  assert.deepEqual(s,original);
  for(const r of n.effects)if(ids.includes(r.spell))assert(P.audit(r));
  return n;
}
{
  const s=room('color-spray',2,[],{direction:{q:1,r:0},includeOrigin:false,nextCasterTurn:3,
    canSee:{ally:true,watcher:false}});
  Object.assign(s.units.ally,{hp:8,temp:20});
  Object.assign(s.units.watcher,{hp:2,position:p(2,0)});
  const n=cast(s,Array(8).fill(1),10);
  assert.deepEqual(n.last.local.pool,{sum:8,remaining:0});
  assert(C.traits(n,'ally').blinded&&!C.traits(n,'watcher').blinded);
  assert(C.traits({...n,turnNo:3},'ally').blinded);
  assert(!Links.reconcile(n,{...n,revision:3,turnNo:4}).effects.length);
}
{
  const s=room('sleep',2,[],{point:p(2,0),order:['watcher','ally']});
  s.units.ally.hp=7;
  Object.assign(s.units.watcher,{hp:7,hidden:true,held:['pack']});
  s.units.undead={...cold(s.units.ally),hp:1,type:'undead',position:p(3,0)};
  s.units.hero.conditionImmunities=['charmed'];s.units.hero.hp=1;
  const ambiguous=cold(s);delete ambiguous.offer.order;
  assert.throws(()=>engine.quote(ambiguous,choice(ambiguous)));
  const n=cast(s,Array(7).fill(1),8);
  assert.deepEqual(n.last.events.map(e=>e.id),['watcher']);
  assert(!C.traits(n,'watcher').canAct&&n.droppedItems[0].owner==='watcher');
  const next=cold(n);
  const damage=sum=>Attacks.damage(next,{id:'watcher'},{type:'cold',sum},{},none);
  damage(0);assert(!C.traits(next,'watcher').canAct);
  damage(1);assert(C.traits(next,'watcher').canAct);
  const e={kind:'shake',stamp:'room',revision:n.revision,actor:'ally',caster:'hero',
    reviewed:true,instance:n.revision,target:'watcher',clear:true};
  n.turn=Timing.next(n.turn,'ally');
  assert.throws(()=>P.wake(n,e));
  n.units.ally.position=p(4,0);
  const awake=P.wake(n,e);
  assert(C.traits(awake,'watcher').canAct&&awake.turn.actions===0);
  assert(C.list(awake,'watcher').some(c=>c.kind==='prone'));
}
{
  const s=room('faerie-fire',1,[],{point:p(2,0),color:'violet',objectsReviewed:true,lightReviewed:true});
  s.units.ally.ac=13;
  s.units.ally.conditions.push({id:'hidden',kind:'invisible'});
  s.units.watcher.position=p(4,0);
  s.units.urn={kind:'object',position:p(3,0),place:'room',instance:'urn-one',destroyed:false};
  const n=cast(s,[1,20]);
  assert(P.outlined(n,'ally')&&!P.outlined(n,'watcher')&&P.outlined(n,'urn'));
  assert(!C.list(n,'ally').some(r=>r.kind==='invisible'));
  function roll(visible){
    const sample=cold(n);sample.attackModifiers={hero:{ally:{visible}}};
    return Attacks.attackOnly(sample,{actor:'hero'},{attack:1},{ids:['ally'],cover:[0]},()=>3).attack.die.length;
  }
  assert.equal(roll(true),2);assert.equal(roll(false),1);
  assert.equal(P.light(n,'urn').dim,10);
  assert(!P.outlined(Links.advance(n,60),'ally'));
  Focus.release(n,'hero');assert(!P.outlined(n,'urn')&&C.list(n,'ally').some(r=>r.kind==='invisible'));
}
{
  const s=room('spare-the-dying',0,['ally'],{touch:true});
  Object.assign(s.units.ally,{hp:0,deathSaves:{success:1,failure:2}});
  const undead=cold(s);undead.units.ally.type='undead';
  assert.throws(()=>engine.quote(undead,choice(undead)));
  const n=cast(s);
  assert(n.units.ally.stable&&n.units.ally.hp===0);
  assert.deepEqual(n.units.ally.deathSaves,{success:0,failure:0});
  Attacks.damage(n,{id:'ally'},{type:'cold',sum:1},{},none);
  assert(!n.units.ally.stable&&n.units.ally.deathSaves.failure===1);
}
{
  const s=room('feather-fall',1,['hero','ally'],{event:1,simultaneous:true,clearance:true});
  for(const id of s.offer.subjects){
    const u=s.units[id];
    u.grounded=false;u.position.z=3;
    s.places.room.cells.push({...u.position});
  }
  const floor=(id,from)=>({...from,z:0});
  const prev={...s,revision:0,effects:s.offer.subjects.map(target=>({spell:'fly',target,until:200}))};
  const staged=Falls.stage(prev,s,floor),occurrence=staged.pendingFall[0].id;
  staged.offer.occurrence=occurrence;
  const e={...staged.offer,actor:'hero',witnessed:true,turn:1,revision:1};
  const prompt=P.trigger(staged,e);
  const invalid=cold(prompt);invalid.offer.simultaneous=false;
  assert.throws(()=>engine.quote(invalid,choice(invalid)));
  const declined=P.decline(prompt,{...e,revision:2});
  assert(declined.turn.reactions.hero&&!declined.turn.prompt);
  assert.throws(()=>P.trigger(declined,{...e,event:2,revision:3}));
  let n=cast(prompt);
  assert(!n.turn.reactions.hero&&!n.turn.prompt);
  for(const id of s.offer.subjects){
    assert(C.active(n,id,'feather-fall'));
    n=Falls.settle(n,n.revision,floor,()=>true,none);
    assert(n.units[id].grounded&&n.units[id].hp===15&&!C.active(n,id,'feather-fall'));
  }
  assert(!n.pendingFall);
}
console.log('PASS five private spell decisions, earned costs, replay, wake, expiry and two protected landings.');
