'use strict';
// 11 Orders, two seats, verified disposable advancement only. House awards
// and real saves never enter this test.
const assert=require('node:assert/strict');
const {Characters:C}=require('../campaign/game-runtime.cjs');
const {build}=require('../campaign/engine-batch/classGrowth.cjs');
const {fingerprint}=require('../campaign/rules-expansion/record.cjs');
const {levels}=require('../campaign/character-build/mystic/ua-class/index.cjs');
const table=require('../campaign/character-build/class-engine/mystic-levels.cjs').generate();
const include=r=>r.parent==='mystic'&&r.data.order!=='clairvoyant';
const {summary,rows}=build({include});
const ids=rows.map(r=>r.data.path.slice('mystic-'.length)).sort();
assert.equal(ids.length,11);
assert(!ids.includes('clairvoyant'));
assert.deepEqual(ids,Object.keys(table.levels[0].paths).sort());
assert.equal(summary.levels,110);
assert.equal(summary.bothSeats,11);
assert.equal(summary.clientGaps,0);
const histories={};
for(const r of rows){
  assert.equal(r.state,'ready',JSON.stringify(r.issues));
  for(const role of ['hero','ally']){
    const {levels:steps,client}=r.data.seats[role];
    assert.equal(client.levels.length,5);
    for(const [i,t] of client.levels.entries()){
      const tier=levels[i];
      assert.deepEqual([t.level,t.psi,t.limit,t.talents],[tier.level,tier.psi,tier.limit,tier.talents]);
      assert.equal(t.disciplines,client.levels[0].disciplines+tier.disciplines-1);
      assert.equal(t.proficiency,i===4?3:2);
      assert.equal(t.features.includes('strength-of-mind'),i>=3);
      assert.equal(t.hp,steps[i].hp);
    }
  }
  const end=r.data.seats.hero.client.levels.at(-1);
  histories[r.data.path]={roles:['hero','ally'],hp:end.hp,dc:end.dc,disciplines:end.disciplines,
    digest:fingerprint(r.data.seats)};
}
const K=C.house43.creator;
function draft(order,name){
  const d=K.defaults('mystic');
  d.picks['mystic-order']=[order];d.name=name;
  return K.adjust(d);
}
function step(a,input={}){
  const level=a.level+1;
  const v={level,picks:C.house43.level(a,level,input).picks};
  C.house43.checkAdvance(a,v);
  return v;
}
function grant(a,v=step(a)){
  return C.growth.apply(a,v,{level:a.level,queue:[{level:v.level,cause:'fixture',actor:a.id}]});
}
const E=require('../campaign/dm-house-events43.cjs'),R=require('../campaign/session-rest43.cjs');
const partyBuild=K.party(draft('avatar','Sage'),draft('immortal','Pip'));
const s=E.start({inventory:{entry:'fixture'}},{partyBuild,seed:5,play:'synthetic-mystic5'});
const rest=R.forTests(E,(state,kind)=>state.members.hero.place==='fixture');
function menu(r=rest){
  const out=[];
  r.options(s,(op,key)=>out.push({op,key}));
  return out;
}
function select(id,filter={}){
  const cmd=menu().find(c=>c.key.id===id&&Object.entries(filter).every(([k,x])=>c.key[k]===x));
  assert(cmd,id);
  rest.perform(s,cmd,[]);
  return cmd;
}
for(const role of ['hero','ally']){
  let a=grant(grant(s.sheets[role]));
  a.hitDice--;a.hp--;a.resources.psi-=3;
  const v=step(a,{'growth-asi-one':['con'],'growth-asi-two':['con']});
  assert.throws(()=>C.growth.apply(a,v,{level:3,queue:[{level:4,cause:'milestone'}]}));
  assert.throws(()=>C.growth.apply(a,v,{level:3,queue:[{level:4,cause:'fixture',actor:role==='hero'?'ally':'hero'}]}));
  assert.throws(()=>grant(a,{...v,picks:{...v.picks,'growth-asi-two':['invalid']}}));
  assert.throws(()=>C.shortRest(a,{strengthOfMind:'con'}));
  a=grant(a,v);
  assert.equal(a.scores.con,16);
  assert.equal(a.resources.psi,14);
  let draws=0;
  assert.throws(()=>C.shortRest(a,{dice:1,strengthOfMind:'int'},()=>++draws));
  assert.equal(draws,0);
  const after=C.shortRest(a,{strengthOfMind:'dex'});
  assert.equal(C.profile(after).dexSave,4);
  const last=step(after);
  assert.throws(()=>grant(after,{...last,picks:{...last.picks,'mystic-disciplines':[after.picks['mystic-disciplines'][0]]}}));
  const five=grant(after,last),p=C.profile(five);
  assert.equal(p.dexSave,5);
  assert.equal(p.saves.wis,p.mods.wis);
  assert.equal(five.hp,p.maxHp-1);
  assert.equal(five.resources.psi,24);
  assert.equal(five.hitDice,4);
  assert.deepEqual(C.profile(JSON.parse(JSON.stringify(five))),p);
  assert.throws(()=>C.growth.options(five,6));
  assert.throws(()=>C.profile({...five,strengthOfMind:{...five.strengthOfMind,completed:false}}));
  s.sheets[role]=five;
}
assert.deepEqual(menu(R.create(E)),[]);
select('begin',{kind:'short'});
select('finish');select('finish');
const first=select('strength-of-mind',{owner:'hero',save:'con'});
assert.throws(()=>rest.perform(s,first,[]));
select('strength-of-mind',{owner:'ally',save:'cha'});
assert(!s.restChoices);
assert.equal(C.profile(s.sheets.hero).conSave,6);
assert.equal(C.profile(s.sheets.ally).saves.cha,3);
assert.equal(s.sheets.hero.resources.psi,24);
select('begin',{kind:'long'});
select('strength-of-mind',{owner:'hero',save:'wis'});
select('strength-of-mind',{owner:'ally',save:'str'});
assert(!s.restChoices);
assert.equal(s.sheets.hero.resources.psi,27);
assert.equal(C.profile(s.sheets.hero).saves.wis,4);
assert.equal(C.profile(s.sheets.ally).strSave,2);
console.log(JSON.stringify({scope:'Synthetic advancement through 5, excluding Clairvoyant. No new campaign awards.',
  summary,histories,checks:['seat-bound award','invalid ASI','wounds and spent psi','duplicate discipline',
    'rest-only save replacement','level 6 refused','replay','short and long rest','House rest unavailable']},null,2));
