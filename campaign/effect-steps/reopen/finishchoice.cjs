'use strict';

// The authenticated writer supplies owner and stored. Only reply comes from
// the player. Consume the exact pending choice and head together or neither.
module.exports = function(records,input,host) {
  const {fields,ordered}=host.inputs;
  const {owner,stored,reply}=fields(input,['owner','stored','reply'],'finishchoice');
  if (!stored) return {status:'hold'};
  const run=(request,checkpoint)=>host.journal(records,{owner,stored:checkpoint,request});
  if (stored.receipt!==null) return run(reply,stored);
  const restored=run(null,stored);
  if (reply===null || restored.status!=='unpaid') return restored;
  const cancel=reply.command?.reply==='cancel';
  const allowed=restored.quote.request;
  const expected=cancel ? {...allowed,command:{...allowed.command,reply:'cancel'}} : allowed;
  const text=x=>JSON.stringify(ordered(x));
  if (text(reply)!==text(expected)) return {status:'refused'};
  const condition={head:owner.scope.head,anchor:owner.recovery.anchor};
  if (cancel) return {status:'discard',condition};
  const change=run(allowed,null);
  if (change.status!=='append' || change.expected!==condition.head.digest ||
      text(change.stored.request)!==text(allowed)) return {status:'hold'};
  return {status:'replace',condition,change};
};
