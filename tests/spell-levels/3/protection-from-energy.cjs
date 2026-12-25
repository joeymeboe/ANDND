'use strict';
// A1 synthetic host fixture. Test both seats and every legal slot with
// earned lists. Only the disposable host registers these level handlers.
const assert=require('node:assert/strict');
const {load}=require('../../spell-world/pilot.cjs');
const {library,pilot}=require('../../spell-engine/pilot.cjs');
const {cold,confirm,seats}=require('../../dm-spell-upper.cjs');
const {earned}=require('../../dm-spell-earned.cjs');
const {one}=require('../../dm-spell-current.cjs');
const host=name=>require('../../../campaign/'+name+'.cjs');
const {create}=host('spell-decision'),{damage}=host('spell-engine/attacks');
const {advance}=host('spell-support'),focus=host('spell-focus'),world=host('spell-world/targets');
const noRoll=()=>assert.fail('Unexpected draw.');
function scene(s,actor){
  const entities=Object.entries(s.units).map(([id,u])=>({id,position:u.position,
    kind:u.kind??'creature',team:id==='guardian'?'enemy':'ally'}));
  const cells=entities.map(e=>e.position);
  const ids=entities.filter(e=>!s.units[e.id].hidden).map(e=>e.id);
  const rays=entities.map(({id,position:to})=>{
    const u=s.units[id],clear=!u.blocked;
    return {from:s.units[actor].position,to,clear,visible:clear&&!u.unseen,cover:clear?0:null};
  });
  return world.field({id:s.context,revision:s.revision,feet:5,entities,cells,rays,observers:{[actor]:{ids,cells}}});
}
const cache=new Map();
function start(id,actor='hero',rank=3,context){
  const fixture=context?load(actor,context,false):pilot(actor);
  const {state,other,choice}=fixture,key=actor+'/'+id;
  if(!cache.has(key))cache.set(key,earned(actor,id).caster);
  const caster=state.casters[actor]=cold(cache.get(key));
  caster.components={canSpeak:true,armorProficient:true,freeHands:1,focusTypes:[],
    items:['book','components'].map(type=>({id:type,owner:actor,type,quantity:1}))};
  if(!context){state.context='field';state.units[other].position.q=1}
  for(const u of Object.values(state.units)){
    u.position.z=0;
    u.hp=u.maxHp=100;
    u.saves={int:0,wis:0,cha:0,con:0,death:0};
  }
  const rule=host('spell-levels/3/'+id);
  const q={...choice,id,rank,targets:[other]};
  if(id==='protection-from-energy')q.decision='fire';
  return {state,other,q,rule,engine:create(library,fixture.scene??scene,[rule])};
}
function each(id,seconds,run){
  let n=0;
  for(const actor of seats)for(const rank of one(id).castRanks)for(const context of ['board','room','field']){
    const f=start(id,actor,rank,context),{other}=f;
    const after=confirm(f,noRoll);
    assert.equal(after.turn.actions,0);
    assert.deepEqual(after.last.rolls,[]);
    assert.deepEqual(after.last.local,{id,instance:2});
    assert.equal(after.effects.length,1);
    const [link]=after.effects;
    assert.deepEqual([link.spell,link.target,link.caster,link.rank,link.instance,link.start,link.until],
      [id,other,actor,rank,2,0,seconds]);
    assert.equal(link.concentration,id!=='water-breathing');
    if(link.concentration){
      const released=focus.resolve(after,{actor,instance:2,revision:2,reason:'release'},noRoll);
      assert.deepEqual(released.effects,[]);
    }
    const expired=cold(after);
    advance(expired,seconds-1);assert.equal(expired.effects.length,1);
    advance(expired,1);assert.deepEqual(expired.effects,[]);
    run(f,after);
    if(rank===3&&context==='field'){
      const {q,state,engine}=start(id,actor);
      const approved=engine.quote(state,q);
      for(const change of [
        s=>s.units[other].hidden=true,s=>s.units[other].position.q=7,s=>s.units[other].blocked=true,
        s=>s.units[other].dead=true,s=>s.units[other].kind='object',
        s=>s.casters[actor].components.canSpeak=false,s=>s.casters[actor].grants=[],
        s=>s.casters[actor].pools['slot-3'].remaining=0]){
        const stale=cold(state);change(stale);const before=cold(stale);
        assert.throws(()=>engine.commit(stale,q,approved,null,noRoll));
        assert.deepEqual(stale,before);
      }
      for(const diff of [{targets:[other,other]},{condition:'poison'},{targets:[]},{point:{q:0,r:0}},
        {decision:'unknown'},{boost:'fire'},{rank:8}]){
        assert.throws(()=>engine.quote(state,{...q,...diff}));
      }
    }
    n++;
  }
  return n;
}
function hurt(s,id,type){
  const event={id};
  damage(s,event,{type,sum:11},{},noRoll);
  return event.delta.damage;
}
function run(){
  const id='protection-from-energy',types=['acid','cold','fire','lightning','thunder'];
  assert.deepEqual(one(id).decisions.facets,types.map(t=>[t,'choose']));
  const n=each(id,3600,({other},s)=>{
    assert.equal(hurt(s,other,'fire'),5);
    assert.equal(hurt(s,other,'cold'),11);
  });
  const f=start(id),{q,engine,state,other}=f;
  const approved=engine.quote(state,q);
  assert.throws(()=>engine.commit(state,{...q,decision:'cold'},approved,null,noRoll));
  const missing=cold(q);delete missing.decision;
  assert.throws(()=>engine.quote(state,missing));
  state.units[other].unseen=true;
  for(const decision of types){
    const s=confirm({...f,q:{...q,decision}});
    assert.equal(hurt(s,other,decision),5);
    s.units[other].resist=[decision];
    assert.equal(hurt(s,other,decision),5);
    s.units[other].resist=[];
    s.effects[0].suppressed=true;
    assert.equal(hurt(s,other,decision),11);
  }
  const s=confirm(f);
  s.effects.push({...s.effects[0],caster:other,decision:'cold',instance:3});
  assert.deepEqual(f.rule.resist(s,other),['cold']);
  s.effects[1].suppressed=true;
  assert.deepEqual(f.rule.resist(s,other),['fire']);
  for(const change of [s=>s.units[other].willing=false,s=>s.units[other].position.q=2,
    s=>s.casters[q.actor].components.freeHands=0]){
    const bad=cold(state);change(bad);assert.throws(()=>engine.quote(bad,q));
  }
  // Countering must not grant protection. Declining a witnessed reaction
  // resumes the paid cast exactly once, even across a cold restart.
  const before=start(id).state;
  before.casters.ally=earned('ally','counterspell').caster;
  before.casters.ally.components={...before.casters.hero.components,items:[]};
  before.counterOffers={ally:['hero']};
  const paired=create(library,scene,[f.rule,host('spell-levels/3/counterspell')]);
  const held=paired.commit(before,q,paired.quote(before,q),null,noRoll);
  assert.deepEqual(held.effects,[]);
  const [counter,...rest]=paired.offers(held);
  assert.equal(counter.kind,'counter');assert.equal(rest.at(-1).kind,'pass');
  const stopped=paired.respond(cold(held),counter,noRoll);
  assert(stopped.last.countered);assert.deepEqual(stopped.effects,[]);
  const pass=rest.at(-1),resumed=paired.respond(cold(held),pass,noRoll);
  assert.deepEqual(resumed,paired.respond(held,pass,noRoll));
  assert.deepEqual(resumed.effects.map(e=>e.decision),['fire']);
  assert.throws(()=>paired.respond(resumed,pass,noRoll));
  for(const out of [stopped,resumed])assert.equal(out.casters.hero.pools['slot-3'].remaining,
    before.casters.hero.pools['slot-3'].remaining-1);
  console.log('PASS',id,n,'slot cases, five energy choices, overlap, stale approvals and counter response.');
}
module.exports={host,each,start,hurt,cold,confirm,noRoll,focus,advance,scene};
if(require.main===module)run();
