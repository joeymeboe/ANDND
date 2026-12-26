'use strict';

// The owner reads an authenticated snapshot and supplies the trusted anchor
// separately. A returned checkpoint is a proposal for a single atomic write.
// No adapter may rebuild state from the receipt or charge on a cold reopen.
module.exports = function(records,input,host) {
  const {fields,ordered}=host.inputs;
  const {owner,request,stored}=fields(input,['owner','request','stored'],'journal');
  const {scope,codec,state,recovery}=owner;
  const {actor,head,spent}=scope;
  const hash=x=>host.digestText(JSON.stringify(ordered(x)));
  const hold={status:'hold'};
  if (scope.authorized!==true) return {status:'refused'};
  if (!state || hash(state)!==head.digest) return hold;
  if (stored!==null) {
    if (!recovery || recovery.anchor?.decision!==hash(stored)) return hold;
    if (stored.actor!==actor) return {status:'refused'};
    let quote=null;
    if (stored.receipt===null && stored.base.digest===head.digest &&
        !spent.includes(stored.request.command.id)) {
      const select={kind:'decision',command:{...stored.request.command,reply:'select'}};
      const fresh=host.resolve(records,{owner,request:select});
      if (fresh.status==='quoted') quote=fresh;
    }
    const live={scope,codec,state,quote,anchor:recovery.anchor,ledger:recovery.ledger};
    return host.resume(records,{stored,live,retry:request});
  }
  if (!request) return hold;
  const result=host.resolve(records,{owner,request});
  if (!['quoted','conditional'].includes(result.status)) return result;
  const paid=result.status==='conditional';
  const receipt=paid ? result.append.receipt : null;
  const tx=paid ? result.append.transaction : null;
  const decision={actor,base:head,request:paid ? request : result.request,
    quote:paid ? null : result,receipt,transaction:tx};
  const next=paid ? result.next : state;
  const nextHead=paid ? {...head,digest:receipt.after,revision:receipt.revision} : head;
  const consumed=paid ? [...spent,receipt.command] : spent;
  const ledger=paid ? {receipt,transaction:hash(tx),payments:tx.payments,samples:tx.samples,pending:null} : null;
  if (hash(next)!==nextHead.digest) return hold;
  const anchor={at:nextHead.digest,decision:hash(decision),
    current:hash({head:nextHead,state:next,ledger,spent:consumed})};
  return {status:paid?'append':'unpaid',expected:head.digest,head:nextHead,stored:decision,
    recovery:{anchor,ledger},state:next,spent:consumed,outbox:paid?result.append.outbox:null};
};
