'use strict';
// Persist obligations, not credentials, drafts, decisions or network frames.
const {check,sha,keys,integer,token,digest}=require('./common.cjs');
function validate(play,q){
 switch(q.op){
 case 'content-receipt':
   keys(q,['op','set','indexDigest']);check(sha(q.set)&&sha(q.indexDigest));break;
 case 'update-receipt':
   keys(q,['op','installed','installedHash'],['staged','stagedHash']);
   check(integer(q.installed)&&q.installed>=45&&sha(q.installedHash));
   if(Object.hasOwn(q,'staged')||Object.hasOwn(q,'stagedHash'))
     check(integer(q.staged)&&q.staged>q.installed&&sha(q.stagedHash));
   break;
 case 'dm-status':case 'dm-cancel':
   keys(q,['op','play','actor','stamp','operation','review']);
   check(q.play===play&&['hero','ally'].includes(q.actor)&&sha(q.stamp)&&token(q.operation)&&sha(q.review));break;
 default:check(false);
 }
 return digest(q);
}
function queue(play,list,q){
 const id=validate(play,q);
 if(list.some(x=>digest(x)===id))return false;
 if(q.op==='dm-cancel'||q.op==='dm-status'){
   const i=list.findIndex(x=>x.operation===q.operation);
   if(i>=0){
     check(q.op==='dm-cancel'&&digest({...list[i],op:q.op})===id);
     list.splice(i,1);
   }
 }
 list.push(q);return true;
}
function confirmed(play,q,reply){
 validate(play,q);
 if(q.op==='content-receipt')return reply.state==='installed'&&reply.set===q.set&&reply.indexDigest===q.indexDigest;
 // The legacy 'current' response may also mean no artifact. Require the
 // native owner to verify a matching staged/installed hash before removal.
 if(q.op==='update-receipt')return q.staged!==undefined?
   reply.state==='staged'&&reply.code===q.staged&&reply.sha256===q.stagedHash:
   reply.state==='installed'&&reply.code===q.installed&&reply.sha256===q.installedHash;
 return ['cancelled','expired','complete','unknown','stale','refused'].includes(reply.state);
}
module.exports={queue,confirmed};
