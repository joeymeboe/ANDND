// 4.2 burst-r7. Import the world owner's actual handlers, fixtures and ordered
// selections. Only the disposable wizard and effective defenses come from here.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fire=require('../spell-levels/3/fireball.cjs');
const chain=require('../spell-levels/6/chain-lightning.cjs');
const library=require('../spell-source-join.cjs');
const {derive}=require('../../campaign/spell-access.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {segment}=require('../../campaign/spell-replay.cjs');
const Timing=require('../../game/spell-timing.js');
const handlers=[fire.spell,chain.spell],actor='hero';
const cold=x=>JSON.parse(JSON.stringify(x));
function setup(fixture,rank){
  const {spell,field}=fixture,isFire=fixture===fire;
  const spells=['fireball','chain-lightning'];
  const hero=derive(library,{actor,cls:'wizard',level:13,mods:{int:4},learned:spells,prepared:spells});
  hero.components={canSpeak:true,armorProficient:true,freeHands:1,focusTypes:[],items:[
    {id:'batch',type:isFire?'guano-and-sulfur':'amber-wire-and-pins',quantity:1}]};
  const units={};
  for(const u of field().entities){
    units[u.id]={...structuredClone(u),maxHp:80,hp:80,temp:0};
    if(u.kind==='creature')units[u.id].saves={dex:2};
  }
  if(isFire){
    Object.assign(units.edge,{resist:['fire'],temp:3});
    Object.assign(units.bent,{vulnerable:['fire'],temp:2});
    units.unseen.saves.dex=1;
  }else{
    Object.assign(units.first,{resist:['lightning'],temp:3});
    units.book.autoFailSaves=['dex']; // Explicit host fixture fact, never inferred from kind.
    units.north.temp=2;
    Object.assign(units.south,{immune:['lightning'],saves:{dex:1}});
    units.last.saves.dex=1;
  }
  const s={revision:1,context:'field',clock:0,casters:{hero},units,effects:[],turn:Timing.start(actor)};
  const q={schema:1,actor,id:spell.id,rank,revision:s.revision,provider:'class',mode:'slot',trigger:null,
    ...(isFire?{targets:[],point:structuredClone(fire.at)}:{targets:chain.names.slice(0,rank-2)})};
  function scene(state){
    const frame=field({sealed:state.sealed===true});
    return {...frame,entities:frame.entities.map(e=>state.units[e.id])};
  }
  return {s,q,scene};
}
function refused(decide,s,q,quote,change,why){
  const [changed,choice,approval]=structuredClone([s,q,quote]);
  change(changed,choice,approval);
  const before=structuredClone(changed);
  let draws=0;
  assert.throws(()=>decide.commit(changed,choice,approval,null,()=>{draws++;return 1}),why);
  assert.equal(draws,0);
  assert.deepEqual(changed,before);
}
function cast(fixture,rank,damage,saves){
  const {s,q,scene}=setup(fixture,rank);
  const before=structuredClone(s),decide=create(library,scene,handlers);
  const quote=decide.quote(s,q);
  assert.deepEqual(quote,decide.quote(s,q));
  assert.deepEqual(s,before);
  const pool='slot-'+rank;
  assert.deepEqual([quote.pool,quote.kind,quote.seconds,quote.replace,quote.material],[pool,'action',0,null,null]);
  refused(decide,s,q,quote,(x,c,a)=>a.pool='slot-2',/confirmation changed/);
  refused(decide,s,q,quote,x=>x.casters.hero.components.items=[],/material/);
  refused(decide,s,q,quote,x=>x.casters.hero.pools[pool].remaining=0,/grant/);
  refused(decide,s,q,quote,(x,c)=>c.rank=8,/grant/);
  if(fixture===fire){
    refused(decide,s,q,quote,(x,c)=>c.targets=['unseen'],/Fireball geometry/);
    refused(decide,s,q,quote,x=>x.sealed=true,/confirmation changed/);
    refused(decide,s,q,quote,x=>x.units.book.carriedBy=actor,/confirmation changed/);
  }else{
    refused(decide,s,q,quote,(x,c)=>c.targets=['first','book','far'],/spell target/);
    refused(decide,s,q,quote,(x,c)=>c.targets=['first','first'],/spell target/);
    refused(decide,s,q,quote,x=>delete x.units.book.autoFailSaves,/spell save/);
    refused(decide,s,q,quote,(x,c)=>c.targets=['first'],/confirmation changed/);
  }
  const journal=segment(library,scene,s,handlers);
  const command={kind:'confirm',choice:q,quote,replace:null};
  const expected=[...damage.values.map(value=>({sides:damage.sides,value})),...saves.map(value=>({sides:20,value}))];
  let draws=0;
  const saved=journal.append(journal.begin(),command,(sides,i)=>{
    assert.equal(i,draws++);
    assert.equal(sides,expected[i].sides);
    return expected[i].value;
  });
  assert.equal(draws,expected.length);
  assert.deepEqual(saved.events,[{command,rolls:expected}]);
  const out=saved.state,paid=structuredClone(s.casters);
  paid.hero.pools[pool].remaining--;
  assert.deepEqual(out.casters,paid);
  assert.deepEqual(out.turn,{...s.turn,actions:0,otherCast:true});
  assert.equal(out.revision,2);
  assert.deepEqual(out.last.choice,q);
  assert.deepEqual(out.last.rolls,expected);
  assert.deepEqual(segment(library,scene,cold(s),handlers).restore(cold(saved)),out);
  assert.throws(()=>journal.append(saved,command,()=>assert.fail('extra draw')),/stale/);
  const corrupt=cold(saved);
  corrupt.events[0].rolls.pop();
  assert.throws(()=>journal.restore(corrupt),/spell segment/);
  assert.deepEqual(s,before);
  return {s,out};
}
function score(out,damage,expected){
  const {sum:raw,type,values}=damage;
  const events=out.last.events.filter(e=>!e.ignited);
  assert.deepEqual(events.map(e=>e.id),expected.map(row=>row[0]));
  for(const [i,[id,total,passes,afterSave,value,hp]] of expected.entries()){
    const e=events[i],unit=out.units[id];
    assert.deepEqual([e.save.dc,e.save.total,e.save.passes],[17,total,passes]);
    if(total===undefined)assert.deepEqual([e.save.automatic,e.save.die],[true,[]]);
    assert.deepEqual(e.part,{type,values,sum:raw});
    assert.deepEqual(e.delta.entries,[{type,raw,afterSave,value}]);
    assert.deepEqual([e.delta.damage,e.delta.afterHP,e.hp,unit.hp,unit.temp],[value,hp,hp,hp,0]);
  }
}
// Independent expectations for a successful save followed by resistance, a
// failed save followed by vulnerability, and a hidden creature that saves.
for(const [rank,sum,half,resisted,edge,bent,unseen] of [
  [3,27,13,6,77,28,67],[4,29,14,7,76,24,66],[5,31,15,7,76,20,65],
  [6,33,16,8,75,16,64],[7,35,17,8,75,12,63]
]){
  test('Fireball '+rank+' · shared pool, open corner, hidden target, ignition, refusal and replay',()=>{
    const damage={type:'fire',sides:6,values:[1,2,3,4,5,6,4,2,...Array(rank-3).fill(2)],sum};
    const {s,out}=cast(fire,rank,damage,[15,14,16]);
    score(out,damage,[['edge',17,true,half,resisted,edge],['bent',16,false,sum,2*sum,bent],
      ['unseen',17,true,half,half,unseen]]);
    assert.deepEqual(out.last.events.filter(e=>e.ignited),[{id:'book',ignited:true}]);
    assert.deepEqual(out.units.book,{...s.units.book,burning:true});
    for(const id of ['packed','hero','outside','long'])assert.deepEqual(out.units[id],s.units[id]);
  });
}
for(const rank of [6,7]){
  test('Chain Lightning '+rank+' · shared pool, explicit object failure, distinct spokes, refusal and replay',()=>{
    const damage={type:'lightning',sides:8,values:[1,2,3,4,5,6,7,8,4,5],sum:45};
    const {s,out}=cast(chain,rank,damage,rank===6?[15,14,16]:[15,14,16,1]);
    score(out,damage,[['first',17,true,22,11,72],['book',undefined,false,45,45,35],
      ['north',16,false,45,45,37],['south',17,true,22,0,80],['last',2,false,45,45,35]].slice(0,rank-2));
    assert.equal(out.last.events.length,rank-2);
    for(const id of ['hero','far',...(rank===6?['last']:[])])assert.deepEqual(out.units[id],s.units[id]);
  });
}
