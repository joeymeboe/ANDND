'use strict';
// Single disposable reader, one earned choice per mechanic. No catalog sweep.
const {assert,setup,cold,point}=require('../dm-spell-instant.cjs');
const {scene}=require('../spell-world/authority.cjs');
const library=require('../spell-source-join.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {bind}=require('../../campaign/spell-build/bind.cjs');
const {definitions,build}=require('../../campaign/spell-build/pilot/attacks.cjs');
const R=require('../../campaign/spell-build/pilot/attacks-riders.cjs');
const C=require('../../campaign/spell-engine/conditions.cjs');
const {segment}=require('../../campaign/spell-replay.cjs');
const lookup=(s,k)=>s.offers[k];
const ids=definitions.map(d=>d.id);
const handlers=bind(library,ids,new Map(ids.map(id=>[id,{lookup}])));
const engine=create(library,scene,handlers);
assert.equal(handlers.length,9);
assert.throws(()=>build({...definitions[0],sides:20},lookup));
function cast(id,rank,rolls,prepare=()=>{},recover=false){
  const {s,q,actor,other}=setup(handlers.find(h=>h.id===id),'hero',rank,'room');
  if(!rank)q.mode='cantrip';
  q.decision='offer';s.turnNo=1;
  for(const u of Object.values(s.units))Object.assign(u,{ac:14,saves:{dex:0,con:0}});
  const a={actor,spell:id,rank,reviewed:true,stamp:s.sceneStamp,place:'room',revision:s.revision,
    nextCasterTurn:4,subjects:q.targets};
  s.offers={[actor]:{offer:a}};
  prepare(s,q,a,other);
  const quote=engine.quote(s,q);
  assert(!/watcher|guardian|preference|royalty|damageType/.test(JSON.stringify(quote).replace(JSON.stringify(q.targets),'[]')));
  let i=0;
  const draw=()=>rolls[i++];
  let out;
  if(recover){
    const changed=cold(s);changed.offers.hero.offer.damageType='fire';
    assert.throws(()=>engine.commit(changed,q,quote,null,draw));assert.equal(i,0);
    const reader=segment(library,scene,s,handlers);
    const log=reader.append(reader.begin(),{kind:'confirm',choice:q,quote,replace:null},draw);
    out=reader.restore(cold(log));
  }else out=engine.commit(s,q,quote,null,draw);
  assert.equal(i,rolls.length);assert.equal(out.turn.actions,0);
  const paid=cold(s.casters);
  if(rank)paid.hero.pools[quote.pool].remaining--;
  assert.deepEqual(out.casters,paid);
  return out;
}
const tests={
  chill(){
    const s=cast('chill-touch',0,[14,3,4,5],s=>{s.units.ally.type='undead'});
    assert.equal(s.units.ally.hp,108);assert(R.healingBlocked(s,'ally'));
    s.turnNo=4;assert(!R.healingBlocked(s,'ally'));
    assert.equal(R.modifiers(s,'ally','hero').disadvantage,1);
    assert.equal(R.modifiers(s,'ally','guardian').disadvantage,0);
    s.turnNo++;assert.equal(R.clean(s).effects.length,0);
  },
  beams(){
    const s=cast('eldritch-blast',0,[12,7,1,20,4,6],(s,q)=>q.targets.push('guardian','ally'));
    assert.deepEqual(s.last.events.map(e=>e.delta?.damage??0),[7,0,10]);
  },
  frost(){
    const s=cast('ray-of-frost',0,[20,2,2,2,2,2,2]);
    assert.equal(s.units.ally.hp,108);assert.equal(R.speed(s,'ally',30),20);
    s.turnNo=4;assert.equal(R.speed(s,'ally',30),30);
  },
  chaos(){
    const s=cast('chaos-bolt',2,[14,3,3,2,1,12,8,2,4,4],(s,q,a)=>{
      Object.assign(a,{critical:'original-pair',routeReviewed:true,hops:['guardian'],
        preference:['cold','fire','acid','lightning','force','poison','psychic','thunder']});
      a.hops.push('ally');assert.throws(()=>engine.quote(s,q));a.hops.pop();
    });
    assert.deepEqual(s.last.events.map(e=>[e.id,e.part.type,e.delta.damage]),
      [['ally','fire',9],['guardian','cold',18]]);
  },
  orb(){
    const s=cast('chromatic-orb',3,[14,2,2,2,2,2],(s,q,a)=>{
      a.damageType='acid';assert.throws(()=>engine.quote(s,q));
      s.casters.hero.components.items.push({id:'gem',owner:'hero',type:'diamond',copper:5000,quantity:1});
    },true);
    assert.equal(s.last.events[0].part.type,'acid');assert.equal(s.units.ally.hp,110);
  },
  guide(){
    const s=cast('guiding-bolt',1,[14,2,2,2,2]);
    assert.equal(R.modifiers(s,'guardian','ally').advantage,1);
    R.spend(s,'ally');assert.equal(R.modifiers(s,'hero','ally').advantage,0);
  },
  ice(){
    const s=cast('ice-knife',2,[1,3,3,3,20,1],(s,q,a)=>{
      s.casters.hero.components.canSpeak=false;
      Object.assign(s.units.guardian,{hidden:true,position:point(6)});a.complete=true;
    });
    assert.equal(s.units.guardian.hp,111);assert.equal(s.units.ally.hp,120);
    assert(s.last.events[1].negated);
  },
  missiles(){
    const choose=(s,q,a)=>{
      q.targets.push('guardian','ally');
      assert.throws(()=>engine.quote(s,q));
      a.royalty={settled:true,reviewed:true,actor:q.actor,spell:q.id,rank:q.rank,receipt:'sample',copper:100};
    };
    const s=cast('jims-magic-missile',1,[20,14,1],choose);
    assert.deepEqual(['hero','ally','guardian'].map(k=>s.units[k].hp),[117,120,120]);
    const hit=cast('jims-magic-missile',1,[20,12,2,4,4,4,4,4,2,2],choose);
    assert.deepEqual(hit.last.events.map(e=>e.part?.sum??0),[20,4,0]);
  },
  sickness(){
    const s=cast('ray-of-sickness',1,[14,3,4,1]);
    assert(C.traits(s,'ally').poisoned);s.turnNo=5;
    assert(!C.traits(R.clean(s),'ally').poisoned);
  }
};
for(const k of process.argv.length>2?process.argv.slice(2):Object.keys(tests)){
  tests[k]();console.log('PASS',k);
}
