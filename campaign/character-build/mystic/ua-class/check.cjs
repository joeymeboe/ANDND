'use strict';
// Independent UA pages 2–8 examples. No saves, generated rolls or live games.
const assert=require('node:assert/strict');
const {plain}=require('../../validate.cjs');
const U=require('./index.cjs');
const build=(order,level=1,actor='hero')=>({actor,order,level,picks:U.defaults(order,level)});
const sheet=(order,level=1,delta={})=>{
  const b=build(order,level);
  return U.profile({...b,picks:{...b.picks,...delta}});
};
const event=(order,level,id,data)=>U.previewFeature(build(order,level),{actor:'hero',id,...data});
const deny=fn=>assert.throws(fn);
const families=['avatar','awakened','immortal','nomad','soul-knife','wu-jen'];
const third=['avatar-of-battle','psionic-investigation','psionic-resilience',
  'memory-of-one-thousand-steps','hone-the-blade','elemental-attunement'];
assert.deepEqual(U.levels.map(r=>[r.level,r.proficiency,r.talents,r.disciplines,r.psi,r.limit]),[
  [1,2,1,1,4,2],[2,2,1,1,6,2],[3,2,2,2,14,3],[4,2,2,2,17,3],[5,3,2,3,27,5]
]);
assert.deepEqual(U.orders.map(o=>o.id),families);
plain({orders:U.orders,common:U.common,levels:U.levels,source:U.source});
let profiles=0;
for(const [i,order] of families.entries()){
  assert.equal(U.orders[i].bonus,i===4?0:2);
  assert.equal(U.orders[i].family,i===4?null:order);
  for(const actor of ['hero','ally'])for(let level=1;level<=5;level++){
    const input=build(order,level,actor),initial=structuredClone(input),p=U.profile(input);
    plain(p);
    assert.deepEqual(input,initial);
    assert.deepEqual(p,U.profile(JSON.parse(JSON.stringify(input))));
    assert.equal(p.hp,[10,17,24,31,38][level-1]+(order==='immortal'?level:0));
    assert.equal(p.attack,[5,5,5,6,7][level-1]);
    assert.equal(p.dc,p.attack+8);
    assert.equal(p.ac,14);
    assert.equal(p.proficiency,level===5?3:2);
    assert.equal(p.training.armor.includes('medium'),i===0||i===4);
    assert.equal(p.training.armor.includes('shields'),i===0);
    assert.equal(p.training.weapons.includes('martial'),i===4);
    assert.equal(p.skills.length,i===1||i===5?6:4);
    assert.deepEqual(p.training.saves,['int','wis']);
    assert(!Object.hasOwn(p,'casting')&&!Object.hasOwn(p,'slots'));
    assert.equal(p.features.includes('telepathy'),level>=2);
    assert.equal(p.features.includes('mystical-recovery'),level>=2);
    assert.equal(p.features.includes('strength-of-mind'),level>=4);
    assert.deepEqual(p.features.filter(f=>third.includes(f)),level>=3?[third[i]]:[]);
    assert(p.equipment.inventory.every(it=>it.owner===actor&&it.id.startsWith(actor+'-')));
    assert.deepEqual(p.equipment.ammoMax,{bolts:20});
    profiles++;
  }
}
for(const order of ['ascetic','blade','unbound','exorcist','faceless','clairvoyant']){
  const p=sheet(order,5);
  assert.deepEqual(p.features,U.common.map(f=>f.id));
  assert.deepEqual(p.training.armor,['light']);
  assert.deepEqual(p.training.weapons,['simple']);
}
for(const level of [0,1.5,6,20,21])deny(()=>sheet('avatar',level));
deny(()=>sheet('unreviewed'));
deny(()=>U.profile({...build('avatar'),actor:'foe'}));
deny(()=>sheet('avatar',1,{skills:['History','History']}));
deny(()=>sheet('avatar',1,{skills:['History','Medicine']}));
deny(()=>sheet('awakened',1,{orderSkills:['Animal Handling','History']}));
deny(()=>sheet('wu-jen',1,{orderSkills:['History','Insight']}));
deny(()=>sheet('immortal',1,{orderSkills:['Insight']}));
deny(()=>sheet('avatar',1,{originPicks:{}}));
deny(()=>sheet('avatar',1,{hp:100}));
deny(()=>sheet('avatar',3,{asi:['int','int']}));
deny(()=>sheet('avatar',4,{asi:['int']}));
const {ability,gear}=U.defaults('avatar');
const manual={...ability,method:'manual',base:{...ability.base,int:18}};
deny(()=>sheet('avatar',5,{ability:manual}));
deny(()=>sheet('avatar',4,{ability:{...ability,base:{...ability.base,con:17}}}));
const split=sheet('avatar',4,{ability:manual,asi:['int','con']});
assert.deepEqual([split.scores.int,split.scores.con,split.attack],[20,15,7]);
assert.equal(sheet('avatar',4,{asi:['con','con']}).hp,35);
const alternate={mode:'kit',armor:'leather',wear:true,pack:'explorer',primary:'mace',simple:'mace'};
const alt=sheet('avatar',1,{gear:alternate});
assert.equal(alt.ac,13);
assert.equal(alt.equipment.inventory[0].quantity,2);
assert.deepEqual(alt.equipment.ammoMax,{});
assert.equal(alt.equipment.copper,500);
assert.equal(sheet('avatar',1,{gear:{...gear,wear:false}}).ac,12);
assert.equal(sheet('immortal',1,{gear:{...gear,wear:false}}).ac,14);
deny(()=>sheet('avatar',1,{gear:{...gear,armor:'mail'}}));
deny(()=>sheet('soul-knife',1,{gear:{...gear,simple:'rapier'}}));
const funds={mode:'funds',dice:[1,1,1,1,1],purchases:[{type:'hide',quantity:1},{type:'shield',quantity:1}],
  wear:'hide',guard:'shield'};
const bought=sheet('avatar',1,{gear:funds});
assert.equal(bought.ac,16);
assert.equal(bought.equipment.copper,3000);
assert.equal(bought.equipment.spentCopper,2000);
assert.deepEqual(bought.equipment.inventory.map(i=>i.type),['hide','shield']);
const acolyte={...U.defaults('avatar'),background:'Acolyte',gear:funds};
acolyte.originPicks=U.originOptions(acolyte).picks;
assert(!Object.hasOwn(acolyte.originPicks,'bg-symbol'));
assert.deepEqual(sheet('avatar',1,acolyte).equipment,bought.equipment);
const hill={...U.defaults('immortal'),origin:'Dwarf'};
hill.originPicks=U.originOptions(hill).picks;
assert.equal(sheet('immortal',1,hill).hp,12);
deny(()=>sheet('soul-knife',1,{gear:funds}));
for(const invalid of [{...funds,pack:'scholar'},{...funds,dice:[1,2,3,4,5]},
  {...funds,purchases:[{type:'plate',quantity:1}]},{...gear,dice:[4,4,4,4,4]}])deny(()=>sheet('avatar',1,{gear:invalid}));

const target={visible:true,distanceFeet:120,understandsLanguage:false,telepathic:true};
assert.equal(event('avatar',2,'telepathy',target).direction,'outgoing');
for(const change of [{distanceFeet:121},{visible:false},{telepathic:false},{actor:'ally'}])
  deny(()=>event('avatar',2,'telepathy',{...target,...change}));
deny(()=>event('avatar',1,'telepathy',target));
const rest={completed:true,rest:'short',save:'con'};
const changed=event('nomad',4,'strength-of-mind',rest);
assert.deepEqual(changed.proficiencies,['int','con']);
assert.equal(changed.saves.con,4);
assert.equal(changed.saves.wis,1);
assert.deepEqual(event('nomad',4,'strength-of-mind',{...rest,save:null}).saves,sheet('nomad',4).saves);
deny(()=>event('nomad',4,'strength-of-mind',{...rest,completed:false}));
deny(()=>event('nomad',3,'strength-of-mind',rest));
const aura={ally:true,target:'ally',seesActor:true,incapacitated:false,distanceFeet:30};
assert.equal(event('avatar',3,third[0],aura).initiativeBonus,2);
for(const change of [{distanceFeet:31},{seesActor:false},{incapacitated:true},{target:'hero'}])
  deny(()=>event('avatar',3,third[0],{...aura,...change}));
deny(()=>event('avatar',2,third[0],aura));
deny(()=>event('immortal',5,third[0],aura));
const observation={available:true,uninterrupted:true,minutes:10,held:true,sensor:true};
const inquiry=event('awakened',3,third[1],observation);
assert.deepEqual([inquiry.holderHours,inquiry.eventHours,inquiry.rangeFeet,inquiry.sensorHours],[24,1,20,24]);
for(const change of [{uninterrupted:false},{minutes:9},{held:false},{available:false}])
  deny(()=>event('awakened',3,third[1],{...observation,...change}));
const turn={turnStart:true,hp:5,temporaryHp:0};
assert.equal(event('immortal',3,third[2],turn).temporaryHp,3);
assert.equal(event('immortal',3,third[2],{...turn,temporaryHp:8}).temporaryHp,8);
deny(()=>event('immortal',3,third[2],{...turn,hp:0}));
const training={rest:'long',completed:true,languages:['Orc'],
  choices:[{kind:'languages',id:'Orc'},{kind:'tools',id:'smith'}]};
assert.deepEqual(event('nomad',1,'breadth-of-knowledge',training).temporary,{skills:[],tools:['smith'],languages:['Orc']});
deny(()=>event('nomad',1,'breadth-of-knowledge',{...training,rest:'short'}));
deny(()=>event('nomad',1,'breadth-of-knowledge',{...training,choices:[training.choices[0],training.choices[0]]}));
const back={pendingHit:true,reaction:true,available:true,vacant:true,previousTurnStart:6,now:10,
  map:'room',destination:'B',visits:[{actor:'hero',map:'room',cell:'B',tick:6}]};
assert.equal(event('nomad',3,third[3],back).hit,false);
for(const change of [{reaction:false},{available:false},{vacant:false},{previousTurnStart:7},{map:'field'},{visits:[]}])
  deny(()=>event('nomad',3,third[3],{...back,...change}));
const form={choice:'manifest',bonusAction:true,handsClear:true,incapacitated:false,manifested:false};
assert(event('soul-knife',1,'soul-knife',form).manifested);
deny(()=>event('soul-knife',1,'soul-knife',{...form,handsClear:false}));
assert.equal(event('soul-knife',1,'soul-knife',{...form,manifested:true,choice:'parry'}).acBonus,2);
for(const [cost,bonus] of [[2,1],[5,2],[7,4]]){
  const paid=event('soul-knife',3,third[4],{remaining:14,cost});
  assert.deepEqual([paid.attackBonus,paid.damageBonus,paid.minutes],[bonus,bonus,10]);
}
deny(()=>event('soul-knife',3,third[4],{remaining:14,cost:3}));
deny(()=>event('soul-knife',3,third[4],{remaining:6,cost:7}));
const resisted={owner:'hero',target:'test',source:'discipline',resisted:true,immune:false,cost:2,remaining:1};
assert.equal(event('wu-jen',3,third[5],resisted).total,3);
for(const change of [{owner:'ally'},{immune:true},{resisted:false},{cost:3},{remaining:0},{source:'talent'}])
  deny(()=>event('wu-jen',3,third[5],{...resisted,...change}));
console.log('PASS Mystic UA ·',profiles,'rebuilt profiles · six shared-only expansion cases · kit, funds, ASI, training and event previews');
