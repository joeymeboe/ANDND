'use strict';
// Fork only by replaying the same verified predecessor for each offered choice.
const fs=require('fs'),A=require('assert/strict'),{hash}=require('./policy.cjs');
const {fixture}=require('../code/journey54.cjs'),C=require('../../../campaign/game-runtime.cjs').Characters,K=C.house43.creator;
const open=()=>require('../../../campaign/dm-house43.cjs').open(),dm=open(),cold=open(),dest='private/architecture-audit/5.4/ui/';
const all=Object.keys(K.classes),path=dest+'grants.json',data=JSON.parse(fs.readFileSync(path));
const seen=new Set(),runs=[],errors=[];
function budget(s,k){
 const a=s.play.sheets[k],u=s.play.fight?.board?.units?.[k];
 return {resources:a.resources,slots:a.slots,surge:a.surge,wind:a.wind,round:s.play.fight?.round,clock:s.play.clock,
   turn:u&&{action:u.action,bonus:u.bonus,resources:u.resources,slots:u.slots}};
}
function inspect(f,phase){
 const s=f.state,k=s.play.actor,cls=s.play.sheets[k].cls;
 const old=data.runs.findIndex(r=>r.cls===cls&&r.level===s.play.sheets[k].level&&r.phase===phase&&r.seat===k);
 A(old>=0);
 for(const a of f.offers()){
  const t=a.target,id=t?.mode||t?.id||t?.action;
  if(!id||id==='move'||!data.runs[old].matches.some(m=>m.id===id))continue;
  const key=JSON.stringify([phase,id]);
  if(seen.has(key))continue;
  const view=dm.view(s).actions.find(v=>v.id===a.id);A(view);
  const head=dm.head(s),before=budget(s,k);
  try{
   let next=dm.choose(s,{head,id:a.id}),confirm=null;
   if(next.play.pending){
     const pick=dm.scene(next).actions.find(v=>v.op==='confirm');A(pick);
     confirm=dm.view(next).actions.find(v=>v.id===pick.id).label;
     next=dm.choose(next,{head:dm.head(next),id:pick.id});
   }
   A(!next.play.pending);const after=budget(next,k),result=dm.head(next);A.notEqual(head,result);
   const restored=cold.restore(structuredClone(next),result);A.deepEqual(restored,next);A.equal(dm.head(s),head);
   A.throws(()=>dm.choose(restored,{head,id:a.id}));
   if(Number.isInteger(t.cost)&&cls==='mystic')A.equal(before.resources.psi-after.resources.psi,t.cost);
   runs.push({old,id,seat:k,phase,cls,op:a.op,verb:a.verb,choice:a.id,label:view.label,confirm,head,result,before,after,restored:true,staleRefused:true});
   seen.add(key);
  }catch(e){errors.push({id,cls,phase,message:e.message.slice(0,130),line:e.stack.split('\n')[1]?.slice(-120)});seen.add(key)}
 }
}
for(let i=0;i<all.length;i++){
 const pair=[all[i],all[(i+1)%all.length]];
 if(!data.runs.some(r=>pair.includes(r.cls)&&r.matches.some(m=>m.id!=='move'&&!seen.has(JSON.stringify([r.phase,m.id])))))continue;
 const f=fixture({partyBuild:K.party(...pair.map(k=>K.defaults(k)))},dm);
 for(const level of [1,5]){
  if(level===5)f.train();
  for(const seat of ['hero','ally']){
    if(f.state.play.actor!==seat)f.act(f.offers().find(a=>a.op==='switch'));
    inspect(f,'exploration');
  }
  f.act(f.offers().find(a=>a.op==='switch'));
 }
 f.reach('mine-den-patrol-charge');
 if(f.state.play.fight)inspect(f,'encounter');
 fs.writeFileSync(dest+'executions.json',JSON.stringify({grants:hash(fs.readFileSync(path)),runs,errors},null,1));
}
console.log(runs.length,errors.length,errors.slice(0,3));if(errors.length)process.exitCode=1;
