// A selection is a per-seat lookup into the trusted current scene. It never
// carries an inventory record, hidden body state, remote point, or save DC.
'use strict';
const assert=require('node:assert/strict');
const {cold,hash}=require('./knowledge.cjs');
const {setup,p}=require('./travel.cjs');
const {library,pilot}=require('../spell-engine/pilot.cjs');
const {earned}=require('../dm-spell-earned.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {segment}=require('../../campaign/spell-replay.cjs');
const {handler}=require('../../campaign/spell-rulings/local.cjs');
const {receive}=require('../../campaign/spell-rulings/senses.cjs');
const counter=require('../../campaign/spell-levels/3/counterspell.cjs');
const {advance}=require('../../campaign/spell-support.cjs');
const cache=new Map();
const none=()=>assert.fail('unexpected die');
function grant(actor,id){
  const key=actor+'/'+id;
  if(!cache.has(key)){
    const {caster}=earned(actor,id);
    const m=library.lookup(id),type=id==='true-seeing'?'eye-ointment':id==='revivify'?'diamonds':'components';
    caster.components={freeHands:1,canSpeak:true,armorProficient:true,focusTypes:[],
      items:[{id:'material',type,quantity:1,owner:actor,copper:m.costCp??0}]};
    cache.set(key,caster);
  }
  return cold(cache.get(key));
}
function scene(s,k){
  return {id:'room',revision:s.revision,cells:s.places.room.cells,
    known:(actor,id)=>actor===k&&!s.units[id].hidden,knownPoint:actor=>actor===k,
    entities:Object.entries(s.units).filter(([,u])=>u.place==='room').map(([id,u])=>({id,position:u.position,
      kind:'creature',dead:!!u.dead,willing:u.willing,team:id==='watcher'?'enemy':'ally'})),
    ray:(_,to)=>({visible:true,clear:to.q!==s.blocked,cover:to.q===s.blocked?Infinity:0})};
}
function fixture(actor,id,rank,options={}){
  const {s:world,other}=setup(actor,id,rank);
  const {state}=pilot(actor);
  const s={...state,...world,effects:[],context:'room',turnNo:1,areas:{}};
  for(const u of Object.values(s.units)){
    Object.assign(u,{maxHp:15,conditions:[],conditionImmunities:[],languages:['common'],
      alignment:'neutral',saves:{wis:0},type:'humanoid'});
  }
  s.units.watcher.languages=['elvish'];
  s.casters[actor]=grant(actor,id);
  const q={schema:1,revision:s.revision,actor,id,mode:'slot',provider:'class',rank,
    targets:[other],trigger:null,decision:'choice'};
  const a={subject:other,touch:true};
  if(options.counter){
    s.counterOffers={[other]:[actor]};s.casters[other]=grant(other,counter.id);
  }
  const lookup=(st,k)=>({choice:{stamp:st.sceneStamp,revision:st.revision,place:'room',actor:k,reviewed:true,
    spell:id,rank,subjects:[...q.targets],...a}});
  const handlers=[options.build?options.build(lookup):handler(id,lookup),counter],engine=create(library,scene,handlers);
  const journal=()=>segment(library,scene,s,handlers,{execute(before,c,draw){
    if(c.kind==='respond')return engine.respond(before,c.command,draw);
    assert.equal(c.kind,'confirm');
    return engine.commit(before,c.choice,c.quote,c.replace,draw);
  }});
  return {s,other,q,a,handlers,engine,journal};
}
function pay(f,draw=none){
  const {s,q,a,engine,journal}=f;
  const raw=cold(s),quote=engine.quote(s,q);
  assert.deepEqual(s,raw);
  const stale=cold(s);stale.units[q.actor].position=p(2,0);
  assert.throws(()=>engine.commit(stale,q,quote,null,none));
  assert.throws(()=>engine.quote(s,{...q,decision:'other'}));
  a.reviewed=false;assert.throws(()=>engine.commit(s,q,quote,null,none));delete a.reviewed;
  const reader=journal(),command={kind:'confirm',choice:q,quote,replace:null};
  const rec=reader.append(reader.begin(),command,draw);
  const next=reader.restore(cold(rec));assert.deepEqual(next,rec.state);
  const pool='slot-'+q.rank;
  assert.equal(next.casters[q.actor].pools[pool].remaining,s.casters[q.actor].pools[pool].remaining-1);
  assert.equal(next.turn.actions,0);assert.deepEqual(s,raw);
  assert.throws(()=>reader.append(rec,command,none));return {next,reader,rec};
}
function proof(actor,kind){
  const f=fixture(actor,'tongues',3,{counter:true}),{s,other,q,engine,a}=f;
  const fact=n=>({audience:other,stamp:'room',revision:n.revision,permitted:true,words:'A chime.',
    kind:'spoken',language:'elvish',speaker:'watcher',audible:true,silence:false,medium:'speech'});
  const bad=cold(s);bad.blocked=1;assert.throws(()=>engine.quote(bad,q));
  assert.equal(receive(s,other,fact(s)),null);
  const {next,reader,rec}=pay(f);
  assert(next.interrupt);assert.deepEqual(next.effects,[]);
  const response=engine.offers(next).find(x=>x.kind===kind);
  assert(response);
  if(kind==='pass'){
    a.touch=false;assert.throws(()=>engine.respond(next,response,none));a.touch=true;
    a.proofNumber=2;assert.throws(()=>engine.respond(next,response,none));delete a.proofNumber;
  }
  const resumed=reader.append(cold(rec),{kind:'respond',command:response},none);
  const end=reader.restore(cold(resumed));assert.deepEqual(end,resumed.state);
  assert.equal(end.casters[actor].pools['slot-3'].remaining,s.casters[actor].pools['slot-3'].remaining-1);
  assert.equal(end.casters[other].pools['slot-3'].remaining,s.casters[other].pools['slot-3'].remaining-Number(kind==='counter'));
  assert.equal(receive(end,other,fact(end)),kind==='pass'?'A chime.':null);
  assert.equal(receive(end,actor,fact(end)),null);
  const expired=cold(end);advance(expired,3600);assert.equal(receive(expired,other,fact(expired)),null);
  return {actor,kind,understood:kind==='pass',digest:hash(resumed)};
}
if(require.main===module)console.log(JSON.stringify(['hero','ally'].flatMap(k=>['counter','pass'].map(t=>proof(k,t)))));
module.exports={fixture,pay,grant,scene,none};
