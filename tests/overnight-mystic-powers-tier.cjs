'use strict';
// Run the same power handlers on an independently entitled level-five
// character. The House never receives the fixture builder or its claims.
const assert=require('node:assert/strict');
const {stage}=require('../campaign/mystic/builder-stage.cjs');
const rules=require('../campaign/mystic/powers-rules.cjs');
const room=require('../campaign/mystic/powers-room.cjs');
const host=stage({fixtures:true}),{C}=host;
const awards=require('../campaign/dm-house-awards43.cjs').initial();
const E=require('../campaign/dm-house-events43.cjs');
let a=C.house43.creator.actor(rules.starter(C,'June',{discipline:'psychic-assault'}));
for(let level=2;level<=5;level++){
  const input=level===3?{'mystic-disciplines':['mastery-of-ice']}:{};
  const picks=C.house43.level(a,level,input).picks;
  const auth=level<=3?awards:{kind:'fixture',actor:a.id,level,id:'fixture-'+level};
  if(level<=3)awards.members.hero.queue.push({level,cause:'test-'+level});
  const claimed=host.claim(a,{level,picks},auth);
  a=claimed.actor;
  if(level<=3)Object.assign(awards,claimed.awards);
}
assert.equal(a.level,5);
const api={C,E:{...E,canSee:()=>true},feet:()=>5,foeName:()=>'Test opponent',
  ward:()=>false,endSanctuary:()=>{},fallenFoe:()=>{}};
const s={play:'b'.repeat(32),actor:'hero',clock:0,seed:3,dice:0,sheets:{hero:a},
  members:{hero:{status:'alive',place:'lab'},ally:{status:'absent'}},
  fight:{order:['hero'],index:0,effects:{hero:{}},hp:[100],party:['hero'],place:'lab'}};
const foe={hp:100,dex:-10,resist:[],immune:[]};
const offers=[];
room.options(api,s,foe,(action,key,label,params)=>offers.push({action,key,...params}));
const psi=a.resources.psi;
const offer=mode=>offers.find(c=>c.mode===mode&&c.cost===5);
for(const [mode,hp] of [['exp-exaltation',30],['soothing-presence',15]]){
  const copy=structuredClone(s);
  room.advance(api,copy,copy.fight,foe,offer(mode),[]);
  assert.equal(copy.buffs[0].hp,hp);assert.equal(copy.sheets.hero.resources.psi,psi-5);
}
const beam=structuredClone(s);
room.advance(api,beam,beam.fight,foe,offers.find(c=>c.element==='cold'),[]);
assert.equal(beam.dice,3);assert.equal(beam.sheets.hero.resources.psi,psi);
room.advance(api,s,s.fight,foe,offer('psionic-blast'),[]);
assert.equal(a.resources.psi,psi-5);assert.equal(s.dice,5);assert(s.fight.hp[0]<=95);
console.log('N17D · disposable level 5 only, five-point wards and attack, two-die talent passed');
