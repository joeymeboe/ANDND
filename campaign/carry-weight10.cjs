'use strict';
const {Characters:C}=require('./game-runtime.cjs');
const kit=require('./session-kit43.cjs');
const {measure,incomplete,permits}=require('../game/carry-weight.js');
const {check}=require('./rules-expansion/record.cjs');
const actors=['hero','ally'];
function bind(x){
 // No prices, approximate names, or bundle assumptions. The House records
 // units separately. Only exact, single-unit catalog matches have authority.
 const weights=new Map(Object.entries(x.rules.items).map(([id,item])=>[id,
   item.units===1?C.creator2.itemWeight(item.label):null]));
 function inventory(s,k,mode){
   const a=s.sheets[k],m=s.members[k],unit=s.fight?.board?.units?.[k];
   const carried=a.inventory.filter(i=>i.id!==m.spentGrant);
   let load=(unit?.profile??C.profile(a)).loadHundredths-kit.account(carried,m.equipment).spent;
   // A whole gold royalty removes one of the actual starting gold coins.
   if(m.jimPaid)load-=2*(m.jimPaid/100);
   // The empty vial and skin are already debited. Match the sheet's one
   // pound per finished holy water until the existing ward consumes it.
   if(m.blessedVials)load+=100*m.blessedVials;
   let unknown=incomplete(carried);
   for(const item of a.inventory)if(item.id===m.spentGrant&&item.weightHundredths!==null)
     load-=item.weightHundredths*item.quantity;
   for(const [id,owner] of Object.entries(s.owners)){
     if(owner!==k||s.counts[id]===0)continue;
     const weight=weights.get(id);
     if(weight==null)unknown=true;
     else{check(s.counts[id]===1);load+=weight}
   }
   return measure(load,Math.max(1,a.scores.str-m.strain)*1500,mode,unknown);
 }
 function project(s,actions,mode){
   const k=s.actor,other=k==='hero'?'ally':'hero';
   const load=inventory(s,k,mode),choices={};
   for(const action of actions){
     const c=action.op==='confirm'?s.pending:action;
     const a=c.op==='interact'?x.rules.actions[c.key]:null;
     const give=c.op==='give';
     if(!give&&a?.op!=='take'&&c.op!=='recover-ammo')continue;
     const to=give?other:k,before=give?inventory(s,to,mode):load;
     const info=choices[action.id]={};
     if(c.op==='recover-ammo'){
       for(const [id,counts] of Object.entries(s.ammoSearch.counts)){
         const sheet=structuredClone(s.sheets[id]);
         C.creator2.recoverAmmo(sheet,counts);
         const after=inventory({...s,sheets:{...s.sheets,[id]:sheet}},id,mode);
         if(!permits(inventory(s,id,mode),after))info.blocked=true;
       }
     }else{
       const id=give?c.key:a.grant;
       info.weight=s.counts[id]===0?0:weights.get(id);
       if(info.weight!=null&&before.limit!==null&&info.weight>0&&before.load+info.weight>before.limit)
         info.blocked=true;
       if(give)info.recipient=before;
     }
   }
   return {load,choices};
 }
 function validate(before,after,mode){
   // Compare the entire staged ownership change before it can publish.
   // No speed, equipment, lift or visibility rule is changed by Unlimited.
   for(const k of actors)check(permits(inventory(before,k,mode),inventory(after,k,mode)));
 }
 return {project,validate,inventory};
}
module.exports={bind};
