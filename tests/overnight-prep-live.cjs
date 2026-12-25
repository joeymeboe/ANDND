// Public sheets only. The pure growth reducer checks the earned-level
// choices. No grant, live play, rest, campaign award or host save is made.
'use strict';
const assert=require('node:assert/strict');
const {Characters:C,Area:A}=require('../campaign/game-runtime.cjs');
const E=require('../campaign/dm-house-events43.cjs');
const powers=require('../campaign/session-powers43.cjs').create(E);
const {restAllowed}=require('../campaign/dm-house-lifecycle43.cjs');
const H=C.house43,K=H.creator,ids=['aid','prayer-of-healing'];
const domains=Object.keys(K.options(K.defaults('cleric')).fields.find(f=>f.id==='class-subclass').options);
const crossed=fields=>fields.flatMap(f=>ids.filter(id=>Object.hasOwn(f.options??{},id)));
const cold=o=>A.parse(A.canonical(o));
function inspect(cls,actor,domain){
 const d=K.defaults(cls),other=actor==='hero'?'ally':'hero';
 if(domain)d.picks['class-subclass']=[domain];
 const member=K.adjust(d),f=K.defaults('fighter');
 assert.deepEqual(crossed(K.options(member).fields),[]);
 const partyBuild=K.party(actor==='hero'?member:f,{...(actor==='ally'?member:f),name:'Pip'});
 H.checkParty(partyBuild);
 const s=E.start({inventory:{entry:'public'}},{partyBuild,play:'4'.repeat(32),seed:43});
 s.actor=actor;
 const saved=structuredClone(s.sheets[other]);
 for(const id of ids)assert(!s.sheets[actor].prepared.includes(id));
 if(domain){
   assert.equal(s.sheets[actor].subclass,domain);
   s.sheets[actor].slots[0]--;
   s.sheets[actor].hp--;
 }
 for(const level of [2,3]){
   const a=s.sheets[actor];
   let plan=H.level(a,level);
   const targeted=domain&&level===3;
   assert.deepEqual(crossed(plan.fields),targeted?ids:[]);
   if(targeted){
     const key='growth-spell-prepared',field=plan.fields.find(f=>f.id===key);
     assert(ids.every(id=>Object.hasOwn(field.options,id)&&!field.disabled?.[id]));
     const choices=[...ids,...plan.picks[key].filter(id=>!ids.includes(id))].slice(0,field.count);
     plan=H.level(a,level,{...plan.picks,[key]:choices});
     for(const id of ids)assert(plan.picks[key].includes(id));
   }
   const claim={level,picks:plan.picks};
   H.checkAdvance(a,claim);
   const b=C.growth.apply(a,claim);
   s.sheets[actor]=b;
   assert.deepEqual(C.validate(cold(b)),b);
   for(const id of ids){
     assert(!b.prepared.includes(id)&&!C.profile(b).prepared.includes(id)&&!b.alwaysPrepared.includes(id));
     assert.equal(b.nextPrepared.includes(id),!!targeted);
   }
   if(domain){
     const p=C.profile(b);
     assert.equal(b.hp,p.maxHp-1);
     assert.deepEqual(b.slots,[p.maxSlots[0]-1,...p.maxSlots.slice(1)]);
   }
 }
 assert.deepEqual(saved,s.sheets[other]);
 if(!domain)return;
 const a=s.sheets[actor];
 assert.equal(a.preparedAt,1);assert.equal(a.slots[1],2);
 assert(!restAllowed(s,'long')&&!restAllowed(s,'short'));
 s.members.hero.position=[1,0,0];s.members.ally.position=[1,0,1];
 s.members[actor].light={kind:'torch',until:3600};
 const before=structuredClone(s),offered=[];
 powers.options(s,(_,key)=>offered.push(key.id));
 for(const id of ids){
   assert(!offered.includes(id));
   assert.throws(()=>powers.perform(s,{op:'ability',key:{id,target:actor,amount:2}},[]));
 }
 assert.deepEqual(s,before);
 if(domain==='life')assert(a.prepared.includes('lesser-restoration'));
}
const classes=Object.keys(K.classes),roles=['hero','ally'];
let cases=0;
for(const actor of roles)for(const cls of classes)
 for(const domain of cls==='cleric'?domains:[null]){inspect(cls,actor,domain);cases++}
console.log(JSON.stringify({classes:classes.length,domains,roles,cases,creation:0,level2:0,
 level3Pending:domains.length*roles.length*ids.length,level3Castable:0}));
