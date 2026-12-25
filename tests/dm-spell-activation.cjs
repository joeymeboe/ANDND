'use strict';
const {assert,site,cold,awaken,summons,sha,die}=require('./dm-spell-ceremony.cjs');
const {record,wizard,host}=require('./dm-spell-access.cjs');
const {library:lib}=require('./spell-engine/pilot.cjs');
const X=require('../campaign/dm-spell-access.cjs'),L=require('../campaign/dm-spell-lists.cjs');
const A=require('../campaign/dm-spell-awards.cjs'),P=require('../campaign/spell-preparation.cjs');
const awakened=require('../campaign/spell-levels/5/awaken.cjs');
const elemental=require('../campaign/spell-levels/5/conjure-elemental.cjs');
// Chat 4 owns the actual level-two movement. This probe only distinguishes
// the price and action of the boon from that of the class spell.
const probe={id:'misty-step',level:2,kind:'local-effect',
  spec:()=>({local:true,component:{verbal:true},target:{kind:'self',range:0},focus:false,seconds:0}),
  bind:()=>({result:{ids:[]}}),finish:(_,after)=>after};
function druid(actor){
  const r=record(actor,'druid',1);
  r.book=P.create(L.view(lib,r.policy),{actor,cls:'druid',level:1,mods:r.mods,cantrips:['guidance','druidcraft']},
    {prepared:['entangle','healing-word','goodberry','cure-wounds']});
  return r;
}
const results=[];let refusals=0;
const refuse=f=>{assert.throws(f);refusals++};
for(const actor of ['hero','ally'])for(const [effect,group,cost,make] of [
  [awakened,'dmg-item-241',5,awaken],[elemental,'dmg-item-239',7,summons],
  [probe,'dmg-reward-468',1,x=>x]]){
  const {id}=effect;
  const {q,s,engine,other}=make(site(effect,actor,effect.level,'board'));
  const authority=host({[actor]:effect===awakened?druid(actor):wizard(actor),[other]:wizard(other)});
  if(effect===probe){
    const proof={group,actor,revision:L.digest,verified:true,instance:'boon'};
    authority.spellAwards=[{proof,state:A.issued(proof)}];
  }else authority.spellItems=[{group,holder:actor,held:true,instance:'branch',attunementVerified:true,
    attunedTo:actor,propertiesActive:true,remaining:9}];
  assert(!X.query(lib,authority,actor,id).routes.length);
  authority.specialActivations=true;
  const {routes}=X.query(lib,authority,actor,id);
  assert.equal(routes.length,1);
  const [route]=routes;
  assert.equal(route.cost,cost);assert.equal(route.activation,'action');assert.equal(route.rank,effect.level);
  refuse(()=>X.project(lib,{...authority,specialActivations:false},route));
  refuse(()=>X.project(lib,authority,{...route,actor:other}));
  refuse(()=>X.project(lib,authority,{...route,activation:'bonus'}));
  const p=X.project(lib,authority,route);
  Object.assign(s,{spellItems:cold(authority.spellItems),spellAwards:cold(authority.spellAwards),awardsActive:true});
  s.casters[actor]={...p,components:{items:[],canSpeak:false,freeHands:0,focusTypes:[],armorProficient:true}};
  Object.assign(q,{provider:route.provider,mode:route.mode});
  const quote=engine.quote(s,q);
  assert.equal(quote.kind,'action');assert.equal(quote.seconds,0);assert.equal(quote.material,null);
  for(const key of ['activation','provider']){
    const bad=cold(s);
    delete bad.casters[actor].grants.find(g=>g.id===id&&g.provider===route.provider)[key];
    refuse(()=>engine.commit(bad,q,quote,null,die));
  }
  const stale=cold(s);
  if(effect===probe)stale.awardsActive=false;else stale.spellItems[0].held=false;
  refuse(()=>engine.commit(stale,q,quote,null,die));
  const commit=()=>engine.commit(cold(s),cold(q),cold(quote),null,die);
  const out=commit();
  assert.equal(out.clock,0);assert(!out.pending);assert.equal(out.turn.actions,0);
  if(effect===awakened)assert.equal(out.units.guardian.scores.int,10);
  if(effect===elemental)assert.equal(out.conjurations[0].initiative,13);
  const next=X.settle(lib,authority,route,s,out,die);
  assert.deepEqual(next,X.settle(lib,cold(authority),cold(route),cold(s),commit(),die));
  const item=effect===probe?next.host.spellAwards[0].state:next.host.spellItems[0];
  assert.equal(item.remaining,(effect===probe?1:9)-cost);
  assert(!X.query(lib,next.host,actor,id).routes.length);
  assert.deepEqual(next.host.balances[other],authority.balances[other]);
  assert(next.state.casters[actor].grants.every(t=>!t.staffInstance&&!t.award));
  refuse(()=>X.settle(lib,next.host,route,s,out,die));
  results.push({actor,id,group,cost,remaining:item.remaining,effect:effect!==probe,digest:sha(next)});
}
console.log(JSON.stringify({refusals,results}));
