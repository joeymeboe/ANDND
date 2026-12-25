'use strict';
// Reader 11 only. Exercise exact House choices in a generated two-caster
// campaign. A plain powers instance without the capability represents legacy.
process.env.ANDND_MYSTIC10='1';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {Characters:C}=require('../campaign/game-runtime.cjs'),K=C.house43.creator;
const E=require('../campaign/dm-house-events43.cjs'),P=require('../campaign/session-powers43.cjs');
const flames=require('../campaign/personal-flames11.cjs'),house=require('../campaign/dm-house43.cjs');
const desktop=require('../campaign/session-desktop40.cjs'),journal=require('../campaign/session-journal40.cjs');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'flames-')),play='4'.repeat(32);
function actor(cls,id,kind){
 const a=K.defaults(cls);a.picks['class-cantrips'][0]=id;
 Object.assign(a.picks,{'gear-mode':['funds'],'gear-buy-1':[kind]});
 return K.adjust(a);
}
const draft=K.party(actor('wizard','prestidigitation','candle'),{...actor('druid','druidcraft','torch'),name:'Reed'});
let db,store,v,n=0,phase='start';
function open(){db=desktop.openCampaigns(root,house.open(),C.house43);store=journal.open(root)}
function close(){store?.close();db?.close()}
const read=()=>store.read(play).snapshot.state.play;
const send=q=>db.handle({play,width:320,...q});
const pick=re=>{
 const a=v.actions.find(a=>re.test(a.label));assert(a,'No choice '+re);
 const q={op:'choose',choice:a.id,stamp:v.stamp,operation:(++n).toString(16).padStart(32,'0')};
 v=send(q);return q;
};
function offers(s,api){
 const out=[];api.options(s,(op,key,label,verb)=>{if(key.flame)out.push({op,key,label,verb})});
 return out;
}
function journey(){
 open();v=send({op:'new',draft});
 for(const [k,other,kind] of [['hero','ally','candle'],['ally','hero','torch']]){
   phase=k;assert.equal(v.actor,k);
   const initial=read(),before=initial.clock;
   pick(new RegExp('Light 1 '+kind));pick(/^Confirm/);
   const lit=read(),remaining=lit.members[k].light.until-lit.clock;
   assert.equal(remaining,3594);
   assert.equal(lit.members[k].equipment[kind],0);
   assert.deepEqual(offers(lit,P.create(E)),[]);
   const api=P.create(E,null,flames),out=offers(lit,api).find(c=>c.key.flame==='out');
   assert(out);
   const invalid=structuredClone(out);invalid.key.target=other;
   assert.throws(()=>api.perform(structuredClone(lit),invalid,[]));
   pick(/Extinguish your/);pick(/^Cancel/);
   assert.deepEqual(read().members[k].light,lit.members[k].light);
   pick(/Extinguish your/);const spent=pick(/^Confirm/);
   const bank=read();
   assert.throws(()=>send(spent));assert.deepEqual(read(),bank);
   assert.equal(bank.members[k].snuffedFlame.remaining,remaining);
   assert(!bank.members[k].light);
   assert(P.describe(bank,k).some(t=>t.includes('Unlit '+kind)));
   assert(!P.describe(bank,other).some(t=>t.includes('Unlit '+kind)));
   pick(/Relight your/);close();open();v=send({op:'resume'});
   assert.match(v.actions.find(a=>a.verb==='confirm').label,/Relight/);
   pick(/^Confirm/);
   const after=read();
   assert.equal(after.clock-before,18);
   assert.equal(after.members[k].light.until-after.clock,remaining-6);
   assert(!after.members[k].snuffedFlame);
   assert.deepEqual(after.members[k].equipment,lit.members[k].equipment);
   assert.deepEqual(after.sheets[k].slots,initial.sheets[k].slots);
   assert.deepEqual(after.members[other].light,initial.members[other].light);
   assert.deepEqual(after.members[other].equipment,initial.members[other].equipment);
   const live=structuredClone(after);
   live.members[other].light=null;
   for(const who of [k,other])live.members[who].position=[1,0,0];
   assert(E.canSee(live,other));
   E.tick(live,remaining-6,[]);assert(!E.canSee(live,other));assert(!offers(live,api).length);
   for(const type of ['magic','oil','produce-flame']){
     const x=structuredClone(lit);x.members[k].light.kind=type;
     assert(!offers(x,api).length);
   }
   if(k==='hero')pick(/^Control /);
 }
 const final=read();close();open();v=send({op:'resume'});assert.deepEqual(read(),final);
}
function tint(){
 phase='tint';
 const s=E.start({inventory:{entry:'road'}},{play,seed:1,partyBuild:K.party(K.defaults('fighter'),
   {...actor('cleric','thaumaturgy','candle'),name:'Reed'})});
 s.actor='ally';
 const api=P.create(E,null,flames),m=s.members.ally;
 m.light={kind:'candle',until:15,tint:{color:'blue',until:10}};
 const options=offers(s,api);
 assert.deepEqual(options.map(c=>c.key.flame),['green','violet']);
 const cmd=options[0];
 for(const change of [{fight:{}},{pending:{}},{actor:'hero'}])assert(!offers({...s,...change},api).length);
 api.perform(s,cmd,[]);assert.equal(s.clock,6);
 assert.deepEqual(m.light.tint,{color:'green',until:15});
 assert.throws(()=>api.perform(s,cmd,[]));E.tick(s,9,[]);assert(!m.light);
}
try{journey();tint();console.log('PASS reader 11 two owners, three cantrips, cancel, duplicate, cold pending and final, fuel and expiry')}
catch(e){console.error(phase,e.message.slice(0,90),e.stack.match(/overnight-creator-flames.cjs:\d+/g));process.exitCode=1}
finally{close();fs.rmSync(root,{recursive:true,force:true})}
