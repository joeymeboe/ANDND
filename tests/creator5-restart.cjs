// C.3 and C.root · synthetic parties only. No saved campaign, remote
// transport, serialized world state, unpublished labels or coordinates in output.
'use strict';
const assert=require('node:assert/strict'),{isDeepStrictEqual:eq}=require('node:util');
const {session,play}=require('./play-v2/session.cjs');
const runtime=require('../campaign/game-runtime.cjs'),C=runtime.Characters,K=C.house43.creator;
const cold=x=>JSON.parse(JSON.stringify(x));
const check=(yes,name)=>assert.ok(yes,name);
const role=['hero','ally'];
const mage=origin=>K.adjust({...K.defaults('wizard'),origin,picks:{
 'class-book':['mage-armor','magic-missile','shield','detect-magic','feather-fall','color-spray'],
 'class-prepared':['mage-armor','magic-missile','shield','detect-magic']}});
const guide=(cls,origin)=>K.adjust({...K.defaults(cls),origin,picks:{
 'class-cantrips':['guidance','resistance'],'class-prepared':['shield-of-faith','goodberry','cure-wounds']}});
const teams={
 recovery:K.party({...mage('Gnome'),name:'Briar'},{...mage('Elf'),name:'Elm'}),
 focus:K.party({...guide('druid','Dwarf'),name:'Rowan'},{...guide('cleric','Halfling'),name:'Ash'}),
 legacy:K.party(K.defaults('fighter'),{...K.defaults('wizard'),name:'Finn'})
};
const switcher=a=>a.op==='switch',confirm=a=>a.op==='confirm',cancel=a=>a.op==='cancel';
const spell=(id,k)=>a=>a.op==='ability'&&a.target.id===id&&a.target.target===k;
const recover=(id,owner)=>a=>a.op==='rest'&&a.target.id===id&&a.target.owner===owner;
function request(f,where){
 const act=f.offers().find(where);
 check(act,'missing authorized choice at '+f.state.revision);
 return {op:'choose',stamp:f.read().stamp,choice:act.id,routine:0};
}
async function journey(label,party,dm){
 let direct=session(3,null,party,dm),restored=session(3,null,cold(party),dm);
 const initial=K.members(party);
 let coldReads=0,refused=0;
 for(const k of role){
   const a=direct.state.sheets[k];
   check(a.id===k&&a.level===1&&a.cls===initial[k].cls&&eq(a.picks,initial[k].picks)&&
     eq(a.inventory,initial[k].inventory)&&eq(C.profile(a).maxSlots,a.slots),'authorized initial sheet '+k);
 }
 const match=()=>{
   const x=direct.read(),y=restored.read();
   check(eq(x.state.play,y.state.play)&&eq(x.stamp,y.stamp)&&eq(x.view,y.view)&&
     eq(direct.offers(),restored.offers()),'restart differs at '+direct.state.revision);
 };
 async function reopen(){
   const encoded=await restored.phone.encodeLocal(play,restored.raw);
   check(typeof encoded==='string','serialized checkpoint');
   restored=session(3,encoded,null,dm);coldReads++;
   match();
 }
 async function tap(where,drop=false){
   const d=request(direct,where),r=request(restored,where);
   check(eq(d,r),'mismatched choices');
   direct.commit(d);
   // Lose the returned view, keeping only the handset's stored bytes.
   restored.commit(r);
   if(drop){
     await reopen();
     const before=restored.raw;
     assert.throws(()=>restored.commit(r),/Offline record unavailable/);
     check(before===restored.raw,'stale retry changed storage');
     refused++;
   }
   match();
 }
 async function ability(id,k,drop=false){
   const before=direct.state;
   await tap(spell(id,k));
   check(direct.state.pending&&eq(direct.state.sheets,before.sheets)&&direct.state.clock===before.clock,'charged preview');
   await tap(confirm,drop);
 }
 await reopen();
 if(label==='legacy'){
   await tap(switcher,true);
   check(direct.state.actor==='ally','old class pair unavailable');
 }else if(label==='recovery'){
   for(const [i,k] of role.entries()){
     if(i)await tap(switcher);
     const other=direct.state.sheets[role[1-i]];
     await ability('mage-armor',k,true);
     check(eq(other,direct.state.sheets[role[1-i]])&&direct.state.sheets[k].slots[0]===1&&
       direct.state.buffs.some(v=>v.caster===k&&v.target===k&&v.spell==='mage-armor'),'mage armor owner');
   }
   await tap(a=>a.op==='rest'&&a.target.kind==='short');
   check(direct.state.clock===3612,'rest clock');
   for(const k of ['ally','hero']){
     const other=k==='ally'?'hero':'ally',peer=direct.state.sheets[other];
     check(!direct.offers().some(recover('arcane-recovery',other)),'wrong owner');
     await tap(recover('arcane-recovery',k),true);
     const a=direct.state.sheets[k];
     check(a.recovery===0&&a.slots[0]===2&&eq(peer,direct.state.sheets[other]),'independent short recovery');
     check(!direct.offers().some(recover('arcane-recovery',k)),'repeated recovery');
     await tap(recover('finish',k));
   }
   check(direct.state.buffs.length===2,'lost a long-lived buff');
   await tap(a=>a.op==='rest'&&a.target.kind==='long',true);
   check(direct.state.clock===32412&&!direct.state.buffs?.length&&role.every(k=>direct.state.sheets[k].recovery===1),
     'long rest expiration and recovery');
 }else{
   await ability('goodberry','hero',true);
   await ability('guidance','hero');
   await tap(switcher);
   await ability('guidance','ally',true);
   const focus=direct.state.checkAids.find(q=>q.caster==='hero');
   check(direct.state.checkAids.length===2&&focus.target==='hero','independent focus');
   await tap(spell('resistance','ally'));
   await reopen();await tap(cancel);
   check(eq(direct.state.checkAids,restored.state.checkAids)&&direct.state.checkAids.some(q=>q.id==='guidance'&&q.caster==='ally'),
     'cancelled replacement');
   await ability('resistance','ally',true);
   check(direct.state.checkAids.some(q=>eq(focus,q))&&direct.state.checkAids.some(q=>q.id==='resistance'&&q.caster==='ally'),
     'replacement disturbed partner');
   await tap(switcher);
   await ability('end-concentration','hero',true);
   const s=direct.state;
   check(s.checkAids.length===1&&s.checkAids[0].caster==='ally'&&s.checkAids[0].id==='resistance'&&
     s.clock===24&&s.berries[0].owner==='hero'&&s.berries[0].count===10&&
     s.sheets.hero.slots[0]===1&&s.sheets.ally.slots[0]===2,'owner-specific release');
 }
 await reopen();
 return {party:label,decisions:direct.state.revision,coldReads,staleRefused:refused,clock:direct.state.clock};
}
async function run(){
 const dm=require('../campaign/dm-house43.cjs').open(),results=[];
 for(const [label,party] of Object.entries(teams))results.push(await journey(label,party,dm));
 console.log('PASS',JSON.stringify({reader:dm.revision,results}));
}
if(require.main===module)run().catch(e=>{
 const line=e.stack.match(/creator5-restart.cjs:\d+/g);
 console.error('HOLD',line,e.code==='ERR_ASSERTION'?e.message.slice(0,115):e.name);process.exitCode=1;
});
