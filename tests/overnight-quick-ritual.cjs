'use strict';
process.env.ANDND_MYSTIC10='1';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {Characters:C}=require('../campaign/game-runtime.cjs'),K=C.house43.creator;
const E=require('../campaign/dm-house-events43.cjs'),house=require('../campaign/dm-house43.cjs');
const desktop=require('../campaign/session-desktop40.cjs'),journal=require('../campaign/session-journal40.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-ritual-')),play='7'.repeat(32);
const wizard=K.defaults('wizard');
wizard.picks['class-prepared']=['mage-armor','identify','shield','detect-magic'];
wizard.picks['class-book']=[...wizard.picks['class-prepared'],'magic-missile','feather-fall'];
const party=()=>K.party(K.adjust(wizard),{...K.defaults('fighter'),name:'Tess'});
let db,store,v,n=0;
const open=()=>{db=desktop.openCampaigns(dir,house.open(),C.house43);store=journal.open(dir)};
const close=()=>{store?.close();db?.close()};
const send=q=>db.handle({play,width:320,...q}),read=()=>store.read(play).snapshot.state.play;
const operation=()=>(++n).toString(16).padStart(32,'0');
const request=a=>({op:'choose',stamp:v.stamp,operation:operation(),choice:a.id});
const pick=a=>v=send(request(a)),action=verb=>v.actions.find(a=>a.verb===verb);
const ritual=()=>v.actions.find(a=>a.label.startsWith('Detect Magic')&&a.label.includes('Ritual'));
const rules=on=>v=send({op:'rules',stamp:v.stamp,operation:operation(),revision:v.rulePreferences.revision,
 values:on?{quickRitual:true}:{}});
function journey(){
 open();v=send({op:'new',draft:party()});assert.equal(v.ruleEffects,1);
 for(let i=0;i<3&&!ritual();i++){
   pick(v.actions.find(a=>a.verb==='go'&&a.label.startsWith('Go')));pick(action('confirm'));
 }
 assert(ritual());assert.match(ritual().label,/10m 6s/);
 const old=request(ritual()),before=read();
 rules(true);assert.match(ritual().label,/1 action \(6s\)/);
 assert.throws(()=>send(old));assert.deepEqual(read(),before);
 pick(ritual());assert.match(action('confirm').label,/1 action \(6s\)/);
 assert.throws(()=>rules(false));pick(action('cancel'));
 assert.equal(read().clock,before.clock);
 pick(ritual());close();open();v=send({op:'resume'});
 assert.match(action('confirm').label,/1 action \(6s\)/);
 const commit=request(action('confirm'));v=send(commit);
 const after=read();
 assert.equal(after.clock,before.clock+6);assert.deepEqual(after.sheets.hero.slots,before.sheets.hero.slots);
 assert.equal(after.senses[0].until-after.clock,594);
 assert(!Object.hasOwn(after,'quickRitual'));
 assert.equal(after.history.at(-1).quickRitual,1);
 assert.throws(()=>send(commit));
 rules(false);close();open();v=send({op:'resume'});
 assert.deepEqual(read(),after);
}
function boundaries(){
 Object.assign(wizard.picks,{'gear-mode':['funds'],'gear-die-1':['4'],'gear-die-2':['4'],
   'gear-die-3':['4'],'gear-die-4':['4'],'gear-buy-1':['pearl-100'],'gear-buy-2':['wand'],'gear-buy-3':['book']});
 const s=E.start({inventory:{entry:'dock'}},{play,seed:42,partyBuild:party()});
 const P=require('../campaign/session-powers43.cjs').create(E,{targets:()=>[{key:'fixture',label:'Test'}],apply:()=>true});
 const find=(id,method='ritual')=>{
  let c;P.options(s,(op,key,label,verb)=>{if(key.id===id&&key.method===method)c={op,key,label,verb}});
  return c;
 };
 s.buffs=[{spell:'longstrider',caster:'hero',target:'hero',left:111}];
 assert.match(find('identify').label,/11 min/);const slot=find('identify','slot');
 s.quickRitual=1;assert.deepEqual(find('identify','slot'),slot);
 s.buffs[0].left=1;assert(!find('identify'));
 s.buffs[0].left=2;s.delays=[{at:5}];
 assert(!find('identify'));assert(!find('detect-magic'));
 s.delays[0].at=6;
 assert(!find('identify'));assert(!find('detect-magic'));
 s.delays[0].at=7;
 s.checkAids=[{id:'guidance',caster:'hero',target:'hero',until:900}];
 const senses=require('../campaign/session-senses43.cjs').create(E,{targets:()=>[{key:'a',label:'A'}]});
 const paid=[];
 senses.options(s,(op,key)=>paid.push(key),true,{holder:'hero',slot:1,spell:'detect-magic'});
 assert(paid.some(k=>k.id==='detect-magic'&&k.method==='card'));
 assert(!paid.some(k=>k.id==='detect-magic'&&k.method==='ritual'));
 assert.match(find('detect-magic').label,/Ends current concentration/);const c=find('identify');assert.match(c.label,/1 action/);
 const pearl=s.sheets.hero.inventory.find(i=>i.type==='pearl-100');
 s.members.hero.spentGrant=pearl.id;assert(!find('identify'));delete s.members.hero.spentGrant;
 s.fight={};assert(!find('identify'));s.fight=null;
 const slots=s.sheets.hero.slots.slice();P.perform(s,c,[]);
 assert.deepEqual(s.sheets.hero.slots,slots);assert.equal(s.clock,6);assert(!s.checkAids);
}
try{journey();boundaries();console.log('PASS reader 10 ritual offer, confirmation, cancel, 6s, replay, expiry, material and delay boundaries')}
finally{close();fs.rmSync(dir,{recursive:true,force:true})}
