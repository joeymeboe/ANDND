// Disposable, public measured boards and synthetic immersed columns only.
'use strict';
const assert=require('node:assert/strict');
const {cold,confirm,noRoll,start,advance,host,scene:field}=require('./protection-from-energy.cjs');
const {load}=require('../../spell-world/pilot.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {earned}=require('../../dm-spell-earned.cjs');
const {one}=require('../../dm-spell-current.cjs');
const {create}=host('spell-decision');
const {segment}=host('spell-replay');
const counter=host('spell-levels/3/counterspell');
const eq=assert.deepStrictEqual;
const id='water-walk',seats=['hero','ally'];
const cache=new Map();
function scene(s){
  Object.assign(s,{places:{waterfront:{authorized:true}},sceneStamp:'trial.1',areas:{},turnNo:1});
  for(const u of Object.values(s.units))Object.assign(u,{place:'waterfront',remaining:30});
}
function fixture(rule,actor='hero',rank=3,context='field',extra={}){
  const {state,choice,other,scene:view,geometry}=load(actor,context,false);
  scene(state);
  const key=actor+'/'+rule.id;
  if(!cache.has(key))cache.set(key,earned(actor,rule.id).caster);
  const caster=state.casters[actor]=cold(cache.get(key));
  caster.components={canSpeak:true,armorProficient:true,freeHands:1,focusTypes:[],
    items:[{id:'dust',owner:actor,type:'diamond-dust',quantity:2,copper:2500}]};
  const q={...choice,id:rule.id,rank,targets:[other],decision:'ward'};
  const proof={actor,stamp:state.sceneStamp,place:'waterfront',reviewed:true,spell:rule.id,rank,
    subjects:q.targets.slice(),kind:'creature',...extra};
  const lookup=s=>({ward:{...cold(proof),revision:s.revision}});
  const handler=rule.handler(lookup),engine=create(library,view,[handler]);
  return {q,other,engine,state,proof,view,geometry,handler};
}
function batch(rule,prepare,verify){
  const records=[];
  for(const actor of seats)for(const rank of one(rule.id).castRanks)for(const context of ['field','board','room']){
    const f=fixture(rule,actor,rank,context);
    prepare(f);
    if(rank===3&&context==='field')response(f);
    const result=confirm(f,noRoll);
    eq(result.turn.actions,0);eq(result.last.local.id,rule.id);
    verify(f,result);records.push([actor,rank,context,result.last.rolls.length]);
  }
  return records;
}
// A confirmed interruption is already paid. Replay the approved cast up
// to this window and check both endings with fresh readers and stale input.
function response({state,handler,rule,q,other,view=field}){
  const {actor}=q,s=cold(state),handlers=[handler??rule,counter];
  s.casters[other]=cold(earned(other,'counterspell').caster);
  s.casters[other].components={...s.casters[actor].components,items:[]};
  s.counterOffers={[other]:[actor]};
  const engine=create(library,view,handlers);
  const log=segment(library,view,s,handlers),quote=engine.quote(s,q);
  const record=log.append(log.begin(),{kind:'confirm',choice:q,quote,replace:null},noRoll);
  const held=log.restore(cold(record));eq(held,record.state);
  assert(held.interrupt);eq(held.effects,s.effects);
  const options=engine.offers(held),veto=options.find(c=>c.approval?.rank===3),pass=options.at(-1);
  const blocked=engine.respond(cold(held),veto,noRoll);
  assert(blocked.last.countered);eq(blocked.effects,s.effects);eq(blocked.units,s.units);
  assert(!blocked.last.local);
  const completed=engine.respond(held,pass,noRoll);
  eq(create(library,view,handlers).respond(cold(held),cold(pass),noRoll),completed);
  eq(completed.last.local.id,q.id);
  assert.throws(()=>engine.respond(completed,pass,noRoll));
  for(const end of [completed,blocked]){
    const pre=k=>s.casters[k].pools['slot-3'].remaining;
    eq(end.casters[actor].pools['slot-3'].remaining,pre(actor)-1);
    eq(end.casters[other].pools['slot-3'].remaining,pre(other)-Number(end===blocked));
    if(q.id==='nondetection')eq(end.casters[actor].components.items[0].quantity,1);
  }
}
function denied(f,edits){
  const {state,engine,q}=f,quote=engine.quote(state,q);
  for(const change of edits){
    const stale=cold(state);change(stale);
    const before=cold(stale);
    assert.throws(()=>engine.commit(stale,q,quote,null,noRoll));eq(before,stale);
  }
}
function run(){
  const records=[];
  for(const actor of seats)for(const rank of one(id).castRanks)for(const context of ['field','board','room']){
    const f=start(id,actor,rank,context);scene(f.state);
    const s=confirm(f),u=s.units[f.other],e=s.effects[0];
    eq([e.spell,e.target,e.caster,e.rank,e.start,e.until,e.concentration],[id,f.other,actor,rank,0,3600,false]);
    const from=u.position,to={...from,r:from.r-1},geometry={cells:[from,to],links:[{from,to,feet:5,walk:true,spread:true}]};
    const step={reviewed:true,stamp:s.sceneStamp,revision:s.revision,place:u.place,subject:f.other,
      instance:e.instance,from,to,liquid:true,heat:true};
    const cross=(state,cmd=step)=>f.rule.cross(state,geometry,cmd);
    const moved=cross(cold(s));
    eq(moved,cross(s));eq(moved.world.units[f.other].position,to);eq(moved.heat,true);
    eq(moved.world.units[f.other].remaining,25);
    assert.throws(()=>cross(moved.world));
    assert.throws(()=>cross(s,{...step,liquid:false}));
    const off=cold(s);off.effects[0].suppressed=true;assert.throws(()=>cross(off));
    advance(s,3600);assert.throws(()=>cross(s));
    records.push([actor,rank,context]);
  }
  for(const actor of seats){
    const f=start(id,actor),{q,state,other,engine,rule}=f;scene(state);
    response(f);
    const u=state.units[other],origin=u.position;
    u.submerged={reviewed:true,place:u.place,liquid:true,surfaceZ:13};
    const s=confirm(f);
    const cells=Array.from({length:14},(_,z)=>({...origin,z}));
    const links=cells.slice(1).map((to,i)=>({from:cells[i],to,feet:5,walk:true,spread:true}));
    const e={subject:other,reviewed:true,stamp:s.sceneStamp,revision:s.revision,place:u.place,instance:2};
    const rise=(a,g={cells,links})=>rule.rise(a,g,{...e,revision:a.revision});
    advance(s,5);assert.throws(()=>rise(s));advance(s,1);
    assert.throws(()=>rise(s,{cells,links:links.slice(1)}));
    const blocked=cold(s);blocked.units.guardian.position=cells[4];
    eq(rise(blocked).world.units[other].position.z,3);
    const interrupted=cold(s),path=host('spell-world/path');
    const {area}=host('spell-world/movement');
    interrupted.areas.fog=area([cells[2]],{onEntry:true});
    const paused=rise(interrupted).world;
    eq(paused.units[other].position.z,2);
    assert.throws(()=>rule.resume(paused,paused.revision,{cells,links}));
    const settled=path.commitContact(cold(paused),paused.revision,()=>[],noRoll).world;
    const resume=x=>rule.resume(x,x.revision,{cells,links}).world;
    eq(resume(settled).units[other].position.z,12);
    const ended=cold(settled);ended.effects=[];
    const stopped=resume(ended);eq(stopped.units[other].position.z,2);assert(!stopped.spellPath);
    const m=rise(cold(s)).world;eq(m, rise(s).world);
    eq([m.units[other].position.z,m.units[other].remaining],[12,30]);assert.throws(()=>rise(m));
    advance(m,6);const top=rise(m).world;
    eq(top.units[other].position.z,13);assert(!top.units[other].submerged);assert.throws(()=>rise(top));
    denied(f,[s=>s.units[other].willing=false,s=>s.units[other].unseen=true,
      s=>s.units[other].submerged.surfaceZ++,s=>s.units[other].position.q=7,
      s=>s.casters[actor].grants=[],s=>s.casters[actor].components.items=[]]);
    delete u.submerged;
    const targets=[actor,other,'guardian'];
    for(let i=0;i<8;i++){
      const k='diver-'+String(i);targets.push(k);
      state.units[k]={...u,position:{q:i%5,r:1+Math.floor(i/5),z:0}};
    }
    assert.throws(()=>engine.quote(state,{...q,targets}));
    state.casters[actor].components.items[1].type='cork';
    const ritual={...q,targets:targets.slice(0,10),mode:'ritual'};
    const quote=engine.quote(state,ritual);
    eq([quote.seconds,quote.pool],[606,null]);
    const held=engine.commit(state,ritual,quote,null,noRoll);
    const step=(s,n,interrupt=false)=>engine.progress(s,s.revision,n,interrupt,noRoll);
    const nearly=step(held,605);eq(nearly.effects,[]);eq(step(nearly,0,true).effects,[]);
    const done=step(cold(nearly),1);eq(done,step(nearly,1));assert.throws(()=>step(done,1));
    eq(done.casters,state.casters);eq(done.effects.length,10);
    assert(done.effects.every(e=>e.start===606&&e.until===4206));
  }
  return {id,records,rituals:2,recipients:10,ascentFeet:[60,5],collisionStopFeet:15};
}
module.exports={batch,fixture,denied,cold,confirm,noRoll,advance,run};
if(require.main===module)console.log(JSON.stringify(run()));
