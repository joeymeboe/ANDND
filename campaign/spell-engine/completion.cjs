'use strict';
// Extract a continuation key from TWO consecutive trusted host states only.
// A resolved cast can still miss or be resisted. The spell-specific receiver
// checks its actual effect events. This is never payment or access authority.
const {isDeepStrictEqual:equal}=require('node:util');
function completed(before,after){
  if(!Number.isSafeInteger(before?.revision)||after?.revision!==before.revision+1||
    after.pending||after.interrupt||after.review||!after.last||after.last.countered||after.last.wasted||
    equal(before.last,after.last))return null;
  const q=after.last.choice;
  if(!q||!Array.isArray(q.targets)||!before.casters?.[q.actor]||!after.casters?.[q.actor])return null;
  // The reaction path stores the initial choice, including its earlier
  // revision. A resumed long cast revalidates at the current decision.
  if(before.interrupt){
    if(!equal(before.interrupt.choice,q))return null;
  }else{
    if(q.revision!==before.revision)return null;
    if(before.pending&&!equal({...before.pending.choice,revision:before.revision},q))return null;
  }
  return Object.freeze({id:q.id,actor:q.actor,rank:q.rank,instance:after.revision,
    targets:Object.freeze([...q.targets])});
}
module.exports={completed};
