// Public measured grids, generated class grants and a disposable journal.
'use strict';
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const {create}=require('../../../campaign/spell-decision.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {load}=require('../../spell-world/pilot.cjs');
const {earned}=require('../../dm-spell-earned.cjs');
const {one}=require('../../dm-spell-current.cjs');
const {confirm,cold}=require('../../dm-spell-upper.cjs');
const {distance,key}=require('../../../campaign/spell-world/geometry.cjs');
const {advance}=require('../../../campaign/spell-support.cjs');
const counter=require('../../../campaign/spell-levels/3/counterspell.cjs');
const rule=require('../../../campaign/spell-levels/3/plant-growth.cjs');
const p=(q,r,z=0)=>({q,r,z}),seats=['hero','ally'];
const cache=new Map(),noRoll=()=>assert.fail('Unexpected die.');
function grant(k,id){
  const key=k+'/'+id;
  if(!cache.has(key))cache.set(key,earned(k,id).caster);
  return cold(cache.get(key));
}
function fixture(rule,actor='hero',rank=rule.level,context='field'){
  const {state,scene,geometry,choice,other}=load(actor,context,false);
  const profile=state.casters[actor]=grant(actor,rule.id);
  const item=(type,copper=0)=>({id:type,type,copper,quantity:1,owner:actor});
  profile.components={canSpeak:true,armorProficient:true,freeHands:1,focusTypes:[],
    items:[item('components'),item('divinatory-tools',10000),item('route-object')]};
  state.sceneStamp='garden.1';state.turnNo=1;state.areas={};
  for(const u of Object.values(state.units))Object.assign(u,{place:'garden',remaining:30,hp:65,maxHp:65});
  const cells=cold(scene(state,actor).cells);
  const links=cells.flatMap(from=>cells.filter(to=>distance(from,to)===5)
    .map(to=>({from,to,walk:true,spread:true,feet:5})));
  const site={authorized:true,cells,links,vegetationComplete:true,vegetation:{
    thorn:{at:p(2,4),normal:true},reeds:{at:p(3,2),normal:true},sprout:{at:p(3,1),normal:false}}};
  state.places={garden:site};
  const q={...choice,id:rule.id,rank,targets:[],decision:'pick'};
  const proof={place:'garden',stamp:state.sceneStamp,actor,spell:rule.id,rank,subjects:q.targets,reviewed:true};
  const lookup=s=>({pick:{...cold(proof),revision:s.revision}});
  const local=rule.handler(lookup);
  return {state,site,proof,q,local,scene,other,geometry,engine:create(library,scene,[local])};
}
function event(s,actor,extra={}){
  const link=s.effects.find(e=>e.target===actor);
  return {actor,reviewed:true,revision:s.revision,place:s.units[actor].place,stamp:s.sceneStamp,
    caster:link?.caster,instance:link?.instance,...extra};
}
function countered({state,q,other,scene,local}){
  const before=cold(state);
  before.casters[other]=grant(other,'counterspell');
  before.casters[other].components={...before.casters[q.actor].components,items:[]};
  before.counterOffers={[other]:[q.actor]};
  const e=create(library,scene,[local,counter]);
  const held=e.commit(before,q,e.quote(before,q),null,noRoll);
  const offers=e.offers(held),veto=offers.find(cmd=>cmd.approval?.rank===3);
  const stopped=e.respond(cold(held),veto,noRoll);
  assert(stopped.last.countered);eq(stopped.effects,before.effects);
  eq(stopped.units,before.units);eq(stopped.places,before.places);
  const passed=e.respond(cold(held),offers.at(-1),noRoll);
  eq(passed.last.local.id,q.id);
}
function immediate(rule,prepare,verify){
  const records=[];
  for(const actor of seats)for(const rank of one(rule.id).castRanks)for(const context of ['board','room','field']){
    const f=fixture(rule,actor,rank,context);
    prepare(f);
    const out=confirm(f);eq(out.turn.actions,0);eq(out.last.local.id,rule.id);
    verify(f,out);
    if(rank===3&&context==='field')countered(f);
    records.push([actor,rank,context,'action']);
  }
  return records;
}
function interval(f,seconds,stale){
  const {state:s,q,engine:e,scene,local}=f,actor=q.actor,slot='slot-'+q.rank;
  const original=cold(s),quote=e.quote(s,q);
  eq(quote.seconds,seconds);eq(e.quote(cold(s),q),quote);eq(s,original);
  const log=segment(library,scene,s,[local]);
  const cast=log.append(log.begin(),{kind:'confirm',choice:q,quote,replace:quote.replace},noRoll);
  const cmd=(r,t,interrupt=false)=>({kind:'elapsed',revision:r.state.revision,seconds:t,interrupt});
  const mid=log.append(cold(cast),cmd(cast,seconds-1),noRoll);
  eq(mid.state.casters,s.casters);assert(!mid.state.last?.local);
  const interrupted=log.append(mid,cmd(mid,0,true),noRoll);
  eq(interrupted.state.casters,s.casters);eq(interrupted.state.pending,null);
  const tampered=cold(mid.state);stale(tampered);
  assert.throws(()=>e.progress(tampered,tampered.revision,1,false,noRoll));
  const result=log.append(cold(mid),cmd(mid,1),noRoll),out=log.restore(cold(result));
  eq(result.state,out);eq(out.pending,null);eq(out.clock,s.clock+seconds);eq(out.last.local.id,q.id);
  eq(out.casters[actor].pools[slot].remaining,s.casters[actor].pools[slot].remaining-Number(q.mode!=='ritual'));
  eq(out.casters[actor].components,s.casters[actor].components);eq(s,original);
  assert.throws(()=>log.append(result,cmd(result,1),noRoll));
  return out;
}
function run(){
  const records=immediate(rule,f=>Object.assign(f.proof,{use:'overgrowth',center:p(2,4),exclude:[p(3,2)]}),
    ({q},out)=>{
      const v=out.places.garden.vegetation;
      assert(v.thorn.overgrown&&!v.reeds.overgrown&&!v.sprout.overgrown);
      const walk=event(out,q.actor,{plant:'thorn',to:p(2,4)});
      const moved=rule.through(cold(out),walk).world;
      eq(moved.units[q.actor].remaining,10);
      assert.throws(()=>rule.through(moved,walk));
      out.units[q.actor].remaining=19;assert.throws(()=>rule.through(out,walk));
    });
  for(const actor of seats)for(const rank of one(rule.id).castRanks){
    const f=fixture(rule,actor,rank),ends=28800+365*86400;
    Object.assign(f.proof,{use:'enrichment',center:p(2,4),calendarReviewed:true,yearEnds:ends});
    const out=interval(f,28800,s=>s.places.garden.authorized=false);
    const cut=event(out,actor,{plant:'sprout'});
    eq(rule.harvest(out,cut,7),14);advance(out,ends-out.clock-1);
    eq(rule.harvest(out,cut,7),14);advance(out,1);eq(rule.harvest(out,cut,7),7);
    assert(!out.places.garden.vegetation.thorn.overgrown);
    records.push([actor,rank,'field','enrichment']);
  }
  const g=fixture(rule),{engine,state,proof,q}=g;
  Object.assign(proof,{use:'enrichment',center:p(2,4),calendarReviewed:true,yearEnds:31564800});
  const held=engine.commit(state,q,engine.quote(state,q),null,noRoll);
  proof.center=p(3,2);assert.throws(()=>engine.progress(held,held.revision,28800,false,noRoll));
  proof.center=p(2,4);proof.use='overgrowth';
  assert.throws(()=>engine.progress(held,held.revision,28800,false,noRoll));
  const quote=engine.quote(state,q);proof.exclude=[p(3,2)];
  assert.throws(()=>engine.commit(state,q,quote,null,noRoll));
  state.casters.hero.grants=[];assert.throws(()=>engine.quote(state,q));
  return {id:rule.id,records,moveCostFeet:20,harvest:[14,7]};
}
module.exports={fixture,run,event,immediate,interval,advance,seats,noRoll,p,cold,confirm,one};
if(require.main===module)console.log(JSON.stringify(run()));
