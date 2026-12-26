'use strict';

// The only untrusted argument is the request. The authenticated session supplies
// the current head, allocation sets, replay index and one freshly attested plan.
// Return one conditional append. This function never writes or performs a draw.
module.exports = function(records,input,host) {
  const {fields,integer,identity,index,list,requireValue,typed,ordered} = host.inputs;
  const {scope,request,previous,plan} = fields(input,['scope','request','previous','plan'],'commit');
  const {origin,session,actor,head,authorized,spent,windows} =
    fields(scope,['origin','session','actor','head','authorized','spent','windows'],'scope');
  const refuse = {status:'refused'};
  const canonical=x=>JSON.stringify(ordered(x));
  const decision=request.kind==='decision';
  const cmd=decision ? request.command : request;
  if (authorized!==true || cmd?.actor!==actor || !['decision','automatic'].includes(request.kind)) return refuse;
  const id=identity(cmd.id,'command');
  const payload=host.digestText(canonical(request));
  // Check authority and immutable payload before attempting a new-head decode.
  // A retry of a paid command can have an older head than the current one.
  if (previous!==null) {
    const receipt=typed(records,'Receipt',previous.receipt);
    if (previous.origin!==origin || previous.session!==session || receipt.actor!==actor ||
        receipt.command!==id || receipt.payload!==payload) return refuse;
    return {status:'replay',receipt};
  }
  const base=typed(records,'Head',head);
  if (base.session!==session || base.origin!==origin || !plan ||
      (decision && cmd.at!==base.digest) || canonical(plan.transaction.request)!==canonical(request) ||
      canonical(plan.transaction.base)!==canonical(base)) return refuse;
  const consumed=new Set(list(spent,'spent').map(n=>identity(n,'spent')));
  const reserved=new Set(list(windows,'windows').map(n=>identity(n,'window')));
  function fresh(key) {
    requireValue(!reserved.has(key) && !consumed.has(key),'commit.reused');
    consumed.add(key);
  }
  fresh(id);
  const {transaction,permit,after,phases,proofs,settlements} =
    fields(plan,['transaction','permit','after','phases','proofs','settlements'],'plan');
  const tx=typed(records,'Transaction',transaction);
  const grant=typed(records,'Grant',permit.grant);
  requireValue(permit.at===base.digest && grant.holder===actor && grant.id===tx.grant &&
    permit.cause===tx.cause && permit.command===id && permit.allowed===true,'commit.grant');
  if (decision) {
    requireValue(permit.offer===cmd.offer && permit.reply===cmd.reply &&
      canonical(permit.options)===canonical(cmd.options),'commit.option');
  } else {
    requireValue(cmd.event===tx.cause && cmd.witness===permit.witness,'commit.trigger');
  }
  fresh(tx.id);
  const evidence=index(proofs,'proofs');
  requireValue(new Set(tx.witnesses).size===tx.witnesses.length &&
    evidence.size===tx.witnesses.length && tx.witnesses.every(w=>evidence.has(w)) &&
    evidence.has(grant.witness) && (decision || evidence.has(cmd.witness)),'commit.evidence');
  for (const row of evidence.values()) typed(records,'Witness',row);
  const byId=index(tx.events,'events');
  const trace=host.events(records,{phases,roots:[tx.cause],events:tx.events,future:[],cancel:[]});
  const changes=index(tx.changes,'changes');
  const stages=index(tx.payments,'payments');
  for (const e of byId.values()) fresh(e.id);
  for (const change of changes.values()) {
    fresh(change.id);
    const event=byId.get(change.event);
    requireValue(event?.status==='committed' && event.subject===change.subject &&
      evidence.get(change.witness)?.authority===change.authority,'commit.change');
  }
  // Each charge must match exactly one approved price line and resource change.
  const lines=index(settlements,'settlements');
  requireValue(stages.size===lines.size,'commit.price');
  const applied=new Set();
  for (const p of stages.values()) {
    fresh(p.id);
    const line=lines.get(p.id);
    const ch=changes.get(p.change);
    const values=ch && new Map(Object.entries(ch)).get('arguments');
    requireValue(line && ch && !applied.has(ch.id) && ch.subject===p.payer &&
      p.amount.atoms>0 && p.payer===line.payer && p.resource===line.resource &&
      p.stage===line.stage && p.milestone===line.milestone && canonical(p.amount)===canonical(line.amount) &&
      ch.operation===line.operation && canonical(values)===canonical([{kind:'measure',value:p.amount}]),
      'commit.settlement');
    applied.add(ch.id);
  }
  requireValue(canonical(tx.samples)===canonical(permit.samples) &&
    canonical(tx.changes)===canonical(permit.changes),'commit.authority');
  for (const sample of tx.samples) fresh(sample.id);
  if (decision && cmd.reply==='cancel') {
    requireValue(!tx.next && !tx.samples.length && tx.payments.every(p=>p.stage==='released') &&
      tx.changes.every(c=>applied.has(c.id)),'commit.cancellation');
  }
  if (tx.next) {
    const next=tx.next, cause=byId.get(next.cause);
    requireValue(cause?.status==='proposed' && cause.phase===next.phase &&
      reserved.has(next.id) && !consumed.has(next.id) && !consumed.has(next.offer) &&
      !reserved.has(next.offer) && (!decision || cmd.offer!==next.offer) &&
      !next.queue.includes(next.cause) && !next.queue.includes(next.id) &&
      !next.queue.includes(next.offer), 'commit.continuation');
    const ids=[...next.payments,...next.samples,...next.queue];
    requireValue(new Set(ids).size===ids.length &&
      tx.payments.every(p=>next.payments.includes(p.id)) &&
      tx.samples.every(s=>next.samples.includes(s.id)) &&
      next.payments.every(k=>stages.has(k) || (spent.includes(k) && permit.paid?.includes(k))) &&
      next.samples.every(k=>tx.samples.some(s=>s.id===k) || (spent.includes(k) && permit.drawn?.includes(k))) &&
      next.queue.every(k=>byId.get(k)?.status==='proposed' ||
        (reserved.has(k) && !consumed.has(k))), 'commit.continuation');
  }
  requireValue(trace.queue.every(k=>tx.next && (k===tx.next.cause || tx.next.queue.includes(k))) &&
    !trace.held.length, 'commit.pending');
  requireValue(after!==base.digest,'commit.head');
  const revision=integer(base.revision+1,'commit.revision',1);
  const outcome=tx.next ? 'pending' : decision && cmd.reply==='cancel' ? 'cancelled' : 'committed';
  const receipt=typed(records,'Receipt',{command:id,payload,actor,before:base.digest,after,
    revision,outcome,transaction:tx.id,writer:'session'});
  return {status:'append',expected:base.digest,transaction:tx,order:trace.now,receipt,
    reissue:tx.next ? tx.next.id : null,outbox:{origin,session,revision,command:id,payload,after}};
};
