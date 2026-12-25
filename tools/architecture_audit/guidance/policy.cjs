'use strict';
// Evidence is derived from exact membership and witnessed outputs, never a
// producer's completion percentage. The caller supplies independent trust pins.
const crypto=require('node:crypto');
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const check=(x,why)=>{if(!x)throw Error(why)};
const key=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const object=x=>x&&typeof x==='object'&&!Array.isArray(x);
function exact(want,got,kind){
 check(object(got)&&Object.keys(want).length===Object.keys(got).length&&
   Object.keys(want).every(name=>Object.hasOwn(got,name)),kind+' membership');
}
function records(contract){
 const result=Object.create(null);
 for(const [id,value] of Object.entries(contract.capability)){
   const seats=value.group==='presentation'?['presentation']:['hero','ally'];
   for(const seat of seats)for(const phase of seat==='presentation'?['display']:['exploration','encounter','resume'])
     result[JSON.stringify([id,seat,phase])]=value.authority;
 }
 return result;
}
function owners(required,actual){
 exact(required,actual,'owner');
 for(const [operation,expected] of Object.entries(required)){
   const row=actual[operation];
   check(row.owner===expected.owner&&row.digest===expected.digest&&key(row.digest),operation+' changed authority');
   exact(expected.consumers,row.consumers,operation+' consumers');
   for(const consumer of Object.keys(row.consumers)){
     const binding=row.consumers[consumer];
     check(binding===expected.consumers[consumer]&&binding===row.owner,operation+' divergent caller');
   }
 }
}
function coverage(want,got,proof){
 exact(want,got,'entitlements');
 for(const [k,authority] of Object.entries(want)){
   const r=got[k];
   check(object(r)&&r.authority===authority&&key(r.proof)&&proof(r.proof,k),'unproved entitlement');
   if(r.status==='usable'){
     check(typeof r.action==='string'&&r.action.length&&r.action===r.offer&&r.offer===r.control&&
       r.control===r.executed&&key(r.expected)&&r.persisted===r.expected&&r.resumed===r.expected,'missing action or receipt');
   }else{
     check(['passive','inapplicable','spent','pending','unsupported','presentation','locked'].includes(r.status)&&
       typeof r.reason==='string'&&r.reason.trim()&&r.sourceVerified===true,'unexplained exclusion');
     if(r.status==='locked')check(r.lock===true&&r.sourceCondition===r.condition&&key(r.condition),'invented route gate');
     if(r.status==='unsupported')check(r.shared===true&&r.disclosed===true&&r.previouslySupported===false,'capability loss');
   }
 }
}
function evidence(expected,r,proof){
 check(object(r)&&r.scope===expected.scope&&r.inputs===expected.inputs&&key(r.inputs),'stale candidate');
 check(r.author===expected.author&&r.reviewer===expected.reviewer&&r.reviewer!==r.author&&
   r.approved===true&&typeof r.review==='string'&&r.review.trim(),'independent review required');
 exact(expected.artifacts,r.artifacts,'artifact');
 for(const [k,h] of Object.entries(expected.artifacts))check(key(h)&&r.artifacts[k]===h,'stale artifact');
 owners(expected.owners,r.owners);
 coverage(expected.entitlements,r.entitlements,proof);
 for(const group of ['checks','journeys','screens']){
   exact(expected[group],r[group],group);
   for(const [id,item] of Object.entries(r[group])){
     check(item.criterion===expected[group][id]&&key(item.proof)&&proof(item.proof,id),'unverified '+group);
     if(group==='checks'&&['unaffected','superseded'].includes(item.status)){
       check(typeof item.reason==='string'&&item.reason.trim()&&
         (item.status!=='superseded'||item.replacement&&r.checks[item.replacement]?.status==='passed'),'unresolved check');continue;
     }
     check(item.status==='passed','failed '+group);
     if(group==='screens')check(item.actualClient===true&&item.inspected===true,'missing visual inspection');
   }
 }
}
function reader(before,after){
 check(key(before)&&after.original===before&&!after.gameplay&&!after.writes&&['verified','quarantined'].includes(after.status),
   'recovery is read only');
}
module.exports=Object.freeze({hash,check,key,records,owners,coverage,evidence,reader});
