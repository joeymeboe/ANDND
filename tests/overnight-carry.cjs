'use strict';
// Disposable reader 10, fixed public party, real inventory and preferences.
process.env.ANDND_MYSTIC10='1';
require('./overnight-carry-stage.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const weight=require('../game/carry-weight.js'),{Characters:C}=require('../campaign/game-runtime.cjs');
const K=C.house43.creator,house=require('../campaign/dm-house43.cjs'),journal=require('../campaign/session-journal40.cjs');
const x=require('../campaign/dm-house-sources43.cjs').sources();
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-carry-')),play='f'.repeat(32),width=320;
const crypto=require('node:crypto'),random=crypto.randomBytes;
crypto.randomBytes=n=>n===4?Buffer.from([0,0,0,43]):random(n);
const desktop=require('../campaign/session-desktop40.cjs');
crypto.randomBytes=random;
function draft(cls,str){
 const a=K.defaults(cls);
 a.origin='Elf';a.ability.method='manual';a.ability.base.str=str;
 return K.adjust(a);
}
const normal=draft('wizard',9),heavy=draft('fighter',8);
function boundaries(){
 for(const mode of ['standard','increased','unlimited']){
   const cap=mode==='standard'?15000:30000;
   for(const delta of [-1,0,1]){
     const row=weight.measure(cap+delta,15000,mode);
     assert.equal(row.over,delta>0&&mode!=='unlimited');
   }
 }
 assert.throws(()=>weight.measure(0,15000,'unknown'));
 assert(weight.permits(weight.measure(17000,15000),weight.measure(16000,15000)));
 assert(!weight.permits(weight.measure(17000,15000),weight.measure(17001,15000)));
 for(const pair of [[heavy,normal],[normal,heavy]]){
   assert.throws(()=>K.party(...pair));
   for(const carry of ['increased','unlimited']){
     const data=K.party(...pair,{carry});
     assert.equal(C.profile(K.members(data,{carry}).hero).loadHundredths,K.review(pair[0]).profile.loadHundredths);
     assert.throws(()=>K.members(data));
   }
 }
 assert(weight.creation(K.review(normal)).unknown);
 assert.equal(Object.values(x.rules.items).filter(i=>i.units===1&&K.itemWeight(i.label)!==null).length,9);
}
let dm,db,store,v,n=0,phase='boundary';
function open(){dm=house.open();db=desktop.openCampaigns(dir,dm,C.house43);store=journal.open(dir)}
function close(){store.close();db.close()}
const operation=()=>(++n).toString(16).padStart(32,'0');
const send=q=>db.handle({play,width,...q});
const resume=()=>v=send({op:'resume'});
function find(fn){
 const {state,head}=store.read(play).snapshot;
 return dm.scene(dm.restore(state,head)).actions.find(fn);
}
function request(a){
 assert(a,'missing offer');return {op:'choose',operation:operation(),stamp:v.stamp,choice:a.id};
}
function choose(a){
 const q=request(a);v=send(q);
 if(v.pending)return choose(v.actions.find(a=>a.verb==='confirm'));
 return q;
}
function rules(carry){
 const values={...v.rulePreferences.values,carry};
 const q={op:'rules',revision:v.rulePreferences.revision,stamp:v.stamp,operation:operation(),values};
 v=send(q);
 assert.deepEqual(send(q),v);
 assert(v.rulePreferences.values.quickRitual);
 assert.equal(v.sheet.carry.mode,carry);
}
function deny(q){
 const before=store.read(play);
 assert.throws(()=>send(q));
 assert.deepEqual(store.read(play),before);
}
function exercise(){
 boundaries();open();
 phase='start';
 const draft1=K.party(draft('rogue',5),draft('fighter',10));
 v=send({op:'new',draft:draft1,optionalRules:{v:1,values:{quickRitual:true}}});
 assert.equal(v.ruleEffects,1);
 const live=structuredClone(store.read(play).snapshot.state.play);
 const policy=require('../campaign/carry-weight10.cjs').bind(x);
 const cleanLoad=policy.inventory(live,'hero');
 live.members.hero.strain=1;
 const strained=policy.inventory(live,'hero');
 assert.equal(strained.base,cleanLoad.base-1500);assert(strained.over);
 live.members.hero.strain=0;
 const unmeasured=Object.values(x.rules.actions).find(a=>a.label==='Take wine glasses').grant;
 live.owners[unmeasured]='hero';live.counts[unmeasured]=x.rules.items[unmeasured].units;
 assert(policy.inventory(live,'hero').unknown);
 const clean=structuredClone(live);delete clean.owners[unmeasured];
 assert.deepEqual(policy.inventory(clean,'hero'),cleanLoad);
 assert.equal(policy.project(clean,[{op:'interact',id:'offer',key:Object.keys(x.rules.actions)
   .find(k=>x.rules.actions[k].grant===unmeasured&&x.rules.actions[k].op==='take')}]).choices.offer.weight,null);
 choose(find(a=>a.op==='group'));
 const actions=Object.entries(x.rules.actions);
 const [,target]=actions.find(([,a])=>a.op==='take'&&K.itemWeight(x.rules.items[a.grant].label)===1800);
 const [unlock,check]=actions.find(([,a])=>a.grant===target.needs);
 phase='approach';
 for(let i=0;i<4;i++)choose(find(a=>a.op==='go'&&(i<3?a.label.startsWith('Go'):a.destination===target.at)));
 phase='inspect';choose(find(a=>a.target===check.needs));
 phase='skill';choose(find(a=>a.target===unlock));
 phase='take';
 const pickup=()=>v.actions.find(a=>a.carry?.weight===1800&&a.verb==='take');
 assert(pickup()?.carry.blocked);
 const stale=request(pickup());
 deny(stale);rules('increased');deny(stale);
 const initial=v.sheet.carry.load;
 assert.equal(db.dmSnapshot(play).scope.stamp,v.stamp);
 const q=choose(pickup());
 assert.equal(v.sheet.carry.load,initial+1800);deny(q);
 phase='transfer';
 const give=()=>v.actions.find(a=>a.carry?.recipient&&a.carry.weight===1800);
 rules('standard');
 assert(v.sheet.carry.over&&give().carry.blocked);
 deny(request(give()));
 rules('unlimited');
 const other=give().carry.recipient.load;
 assert.equal(give().carry.recipient.limit,null);
 const given=choose(give());
 assert.equal(v.sheet.carry.load,initial);deny(given);
 const switcher=()=>find(a=>a.op==='switch');
 choose(switcher());
 assert.equal(v.sheet.carry.load,other+1800);
 phase='reload';rules('standard');
 const before=store.read(play),stamp=v.stamp;
 close();open();resume();
 assert.equal(v.stamp,stamp);assert(v.sheet.carry.over);
 assert.deepEqual(store.read(play),before);
 rules('increased');choose(give());assert.equal(v.sheet.carry.load,other);
 phase='creation';
 const id='a'.repeat(32),pair=K.party(normal,heavy,{carry:'increased'});
 assert.throws(()=>send({op:'new',draft:pair,play:id}));
 let w=send({op:'new',draft:pair,play:id,optionalRules:{v:1,values:{carry:'increased'}}});
 w=send({op:'choose',play:id,choice:w.actions.find(a=>a.verb==='switch').id,stamp:w.stamp,operation:operation()});
 assert.equal(w.sheet.carry.limit,24000);
 close();open();assert.deepEqual(send({op:'resume',play:id}).sheet.carry,w.sheet.carry);
 console.log('PASS 3 modes, both slots, measured pickup, transfer, stale and duplicate refusal, downgrade and cold restart.');
}
try{exercise()}catch(e){console.error('HOLD',phase,e.name,e.stack.match(/overnight-carry\.cjs:\d+/g));process.exitCode=1}
finally{if(store)close();fs.rmSync(dir,{recursive:true,force:true})}
