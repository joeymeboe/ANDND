'use strict';
// Public, deterministic state captured at the real decision owner. Never infer
// an execution or positive grant from labels, unresolved defaults or costs.
const A=require('node:assert/strict'),fs=require('node:fs'),{hash}=require('./policy.cjs');
const {fixture}=require('../code/journey54.cjs');
const C=require('../../../campaign/game-runtime.cjs').Characters,K=C.house43.creator;
const all=Object.keys(K.classes),dm=require('../../../campaign/dm-house43.cjs').open();
const gate=require('./gate.cjs'),c=gate.contracts(),ids=new Set(Object.keys(c.capability));
const dest='private/architecture-audit/5.4/ui/';
const digest=x=>hash(JSON.stringify(x));
function fields(obj,base='',out={}){
 if(typeof obj==='string'&&ids.has(obj))out[obj]??=base;
 else if(obj&&typeof obj==='object')for(const [k,v] of Object.entries(obj)){
   if(ids.has(k)&&v!==false&&v!==null)out[k]??=base+'.'+k;
   fields(v,base+'.'+k,out);
 }
 return out;
}
const runs=[],errors=[],executions=[];
function inspect(f,phase){
 const s=f.state.play,k=s.actor,a=s.sheets[k],profile=C.profile(a);
 const v=dm.view(f.state),proposals=f.offers();
 const matches=proposals.flatMap(row=>{
   const visible=v.actions.find(x=>x.id===row.id);
   const target=row.target;
   if(!visible||!target||typeof target!=='object')return [];
   const id=target.mode||target.id||target.action;
   return ids.has(id)?[{id,choice:row.id,verb:row.verb,cost:target.cost??null,label:visible.label}]:[];
 });
 const before=dm.head(f.state),saved=digest(a),options=digest(v.actions);
 f.resume();A.equal(dm.head(f.state),before);A.equal(digest(f.state.play.sheets[k]),saved);
 A.equal(digest(dm.view(f.state).actions),options);
 runs.push({cls:a.cls,seat:k,phase,level:a.level,profile:fields({features:profile.features,actions:profile.actions,rituals:profile.rituals,prepared:profile.prepared,innate:profile.innate,cantrips:a.cantrips,skills:a.skills,picks:a.picks,inventory:a.inventory}),matches,before,saved,options});
}
for(let i=0;i<all.length;i++){
 const pair=[all[i],all[(i+1)%all.length]];
 try{
   const partyBuild=K.party(...pair.map(k=>K.defaults(k)));
   const f=fixture({partyBuild},dm);
   for(const level of [1,5]){
     if(level===5)f.train();
     for(const seat of ['hero','ally']){
       if(f.state.play.actor!==seat)f.act(f.offers().find(a=>a.op==='switch'));
       A.equal(f.state.play.sheets[seat].level,level);
       inspect(f,'exploration');
     }
     f.act(f.offers().find(a=>a.op==='switch'));
   }
   f.reach('mine-den-patrol-charge');
   if(f.state.play.fight)inspect(f,'encounter');
 }catch(e){errors.push({pair,reason:e.message.slice(0,140),at:e.stack.split('\n').slice(1,4)})}
}
for(const seat of ['hero','ally'])for(const phase of ['exploration','encounter']){
 const pair=seat==='hero'?['mystic','pugilist']:['pugilist','mystic'];
 try{
   const partyBuild=K.party(...pair.map(k=>K.defaults(k)));
   // Seed 7 with a Pugilist lead loses both actors before the Mystic's
   // first turn. Keep the terminal negative and use seed 1 for a living turn.
   const seed=seat==='ally'&&phase==='encounter'?1:7;
   if(seed===1){
     const lost=fixture({partyBuild,seed:7},dm);
     lost.act(lost.offers().find(a=>a.op==='switch'));lost.reach('mine-den-patrol-charge');
     lost.act(lost.offers().find(a=>a.target?.action==='end'));
     A.equal(lost.state.play.ending,'Defeat');A(!lost.offers().length);lost.resume();
   }
   const f=fixture({partyBuild,seed},dm);
   if(f.state.play.actor!==seat)f.act(f.offers().find(a=>a.op==='switch'));
   if(phase==='encounter')f.reach('mine-den-patrol-charge');
   if(f.state.play.actor!==seat)f.act(f.offers().find(a=>a.target?.action==='end'));
   A.equal(f.state.play.actor,seat);
   if(phase==='encounter')A(f.state.play.fight);
   const grant=f.offers().find(x=>(x.target?.mode||x.target?.id)==='exp-exaltation'&&x.target.cost===1);
   A(grant);A(dm.view(f.state).actions.some(a=>a.id===grant.id&&a.label.includes('1 psi')));
   const before=f.state.play.sheets[seat].resources.psi;
   f.act(grant);
   const paid=f.state.play.sheets[seat].resources.psi;
   A.equal(before-paid,1);
   const head=dm.head(f.state);f.resume();
   A.equal(f.state.play.sheets[seat].resources.psi,paid);A.equal(dm.head(f.state),head);
   executions.push({id:'exp-exaltation',seat,phase,seed,before,paid,head,choice:grant.id,restored:true});
 }catch(e){errors.push({pair,seat,phase,reason:e.message.slice(0,140),at:e.stack.split('\n').slice(1,4)})}
}
fs.writeFileSync(dest+'grants.json',JSON.stringify({runs,executions,errors,limits:'Default builds and actual starting choices only. Source associations and command offers are not evidence of execution or of an unavailable determination.'},null,1));
console.log(runs.length,executions.length,errors.length,errors.slice(0,2));if(errors.length)process.exitCode=1;
