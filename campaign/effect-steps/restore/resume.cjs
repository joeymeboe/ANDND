'use strict';

// Only the authenticated session supplies live state, references and codec.
// A stored choice can reopen a control or recover a receipt. It can never
// invoke an action, issue a grant, restore a spent pool or repeat a roll.
module.exports = function(records,input,host) {
  const {fields,integer,index,ordered,typed}=host.inputs;
  const {live,stored,retry}=fields(input,['live','stored','retry'],'resume');
  const {scope,codec,anchor,state,quote,ledger}=fields(live,
    ['scope','codec','anchor','state','quote','ledger'],'resume.live');
  const {actor,head,origin,session,spent,authorized}=scope;
  const hold={status:'hold'}, denied={status:'refused'}, stale={status:'replan'};
  const text=x=>JSON.stringify(ordered(x));
  const same=(a,b)=>text(a)===text(b);
  const stamp=x=>host.digestText(text(x));
  if (authorized!==true || !stored || stored.actor!==actor || stored.base?.session!==session ||
      stored.base.origin!==origin || (retry && retry.command?.actor!==actor)) return denied;
  if (!anchor || anchor.at!==head.digest || anchor.decision!==stamp(stored) ||
      anchor.current!==stamp({head,state,ledger,spent}) || head.session!==session ||
      head.origin!==origin || codec.scope.origin!==origin) return hold;
  const open=at=>host.records(codec.contract,{...codec.scope,observer:actor,at});
  const current=open(head.digest);
  typed(current,'Head',head);
  const {base,request,receipt,transaction}=stored;
  const old=open(base.digest);
  typed(old,'Head',base);
  if (request.kind!=='decision' || request.command?.actor!==actor ||
      request.command.at!==base.digest || (retry && !same(request,retry))) return denied;
  const command=typed(old,'Command',request.command);
  if (receipt===null) {
    if (transaction!==null || spent.includes(command.id) || ledger!==null) return hold;
    if (!same(base,head) || !quote || !same(quote,stored.quote) ||
        quote.status!=='quoted' || !same(quote.request,request)) return stale;
    return {status:'unpaid',quote};
  }
  // Bind the exact journal entry to the pinned terms and deduplication index.
  // A later checkpoint may have consumed the benefit or ended its duration.
  if (!ledger || !transaction || !same(base.binding,head.binding) ||
      !spent.includes(command.id) || !same(ledger.receipt,receipt) ||
      ledger.transaction!==stamp(transaction)) return hold;
  const tx=typed(old,'Transaction',transaction);
  if (receipt.before!==base.digest || receipt.writer!=='session' || receipt.transaction!==tx.id ||
      receipt.revision!==base.revision+1 || receipt.revision>head.revision ||
      (receipt.revision===head.revision && receipt.after!==head.digest) ||
      !same(tx.base,base) || !same(tx.request,request)) return hold;
  const found=host.commit(current,{scope,request,previous:{origin,session,receipt},plan:null});
  if (found.status!=='replay') return hold;
  const changes=index(tx.changes,'resume.changes');
  const payments=index(ledger.payments,'resume.payments');
  const samples=index(ledger.samples,'resume.samples');
  for (const payment of tx.payments) {
    const charge=changes.get(payment.change);
    if (!payments.has(payment.id) || !same(payment,payments.get(payment.id)) ||
        !charge || charge.subject!==payment.payer || payment.amount.atoms<=0) return hold;
  }
  for (const roll of tx.samples) {
    if (!samples.has(roll.id) || !same(roll,samples.get(roll.id))) return hold;
  }
  fields(state,['accounts','actions','pools','timers'],'resume.state');
  integer(state.actions,'resume.actions',0);
  for (const entry of index(state.accounts,'resume.accounts').values()) {
    if (entry.owner!==actor || typed(current,'Measure',entry.remaining).atoms<0) return hold;
  }
  for (const p of index(state.pools,'resume.pools',row=>row.effect.id).values()) {
    const e=typed(current,'Effect',p.effect);
    const left=typed(current,'Measure',p.remaining);
    if (e.amount.kind!=='measure' || left.unit!==e.amount.value.unit ||
        left.atoms<1 || left.atoms>e.amount.value.atoms) return hold;
  }
  for (const timer of index(state.timers,'resume.timers').values()) {
    if (typed(current,'Measure',timer.remaining).atoms<0) return hold;
  }
  if (!tx.next) {
    if (!['committed','cancelled'].includes(receipt.outcome) || ledger.pending!==null) return hold;
    return {status:'replay',receipt:found.receipt,state};
  }
  const pending=ledger.pending;
  if (receipt.outcome!=='pending' || !pending || spent.includes(tx.next.id) ||
      tx.next.responder!==actor || !scope.windows.includes(tx.next.id) ||
      !same(pending.cursor,{...tx.next,at:head.digest})) return hold;
  const cursor=typed(current,'Continuation',pending.cursor);
  const cause=tx.events.find(e=>e.id===cursor.cause);
  if (!cause || cause.status!=='proposed' || cause.phase!==cursor.phase ||
      !same(cursor.queue,pending.events.map(e=>e.id))) return hold;
  const ids=[...cursor.queue,...cursor.payments,...cursor.samples,cursor.id,cursor.cause,cursor.offer];
  if (new Set(ids).size!==ids.length ||
      !tx.payments.every(p=>cursor.payments.includes(p.id)) ||
      !tx.samples.every(s=>cursor.samples.includes(s.id))) return hold;
  const causes=new Set([cursor.cause]);
  const issued=index(tx.events,'resume.events');
  for (const item of pending.events) {
    const e=typed(current,'Event',item);
    if (e.status!=='proposed' || spent.includes(e.id) || !causes.has(e.cause)) return hold;
    if (issued.has(e.id) ? !same(issued.get(e.id),e) : !scope.windows.includes(e.id)) return hold;
    causes.add(e.id);
  }
  for (const key of cursor.payments) {
    if (!payments.has(key) || typed(current,'Payment',payments.get(key)).stage!=='paid') return hold;
  }
  for (const key of cursor.samples) {
    if (!samples.has(key)) return hold;
    typed(current,'Sample',samples.get(key));
  }
  return {status:'pending',receipt:found.receipt,state,cursor,events:pending.events,
    payments:cursor.payments.map(k=>payments.get(k)),samples:cursor.samples.map(k=>samples.get(k))};
};
