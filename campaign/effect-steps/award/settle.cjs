'use strict';

// One authorized protection transaction. Only the session can append it.
// A comparison may also request a separate trace of later owner events.
module.exports = function(records,input,host) {
  const {fields,requireValue,integer,typed,ordered}=host.inputs;
  const {use,session,action,after,expiry,health}=fields(input,
    ['use','session','action','after','expiry','health'],'settle');
  const {query,roster,definition,policies}=use;
  const award=host.protect(records,use);
  if (award.status!=='conditional') return {status:award.status};
  const {scope,request,plan}=session;
  const tx=plan.transaction;
  const same=(x,y)=>JSON.stringify(ordered(x))===JSON.stringify(ordered(y));
  const args=c=>new Map(Object.entries(c)).get('arguments');
  const [charge,spend,change]=tx.changes;
  const [payment]=tx.payments;
  const source=roster.grants.find(g=>g.id===use.grant).record;
  requireValue(scope.actor===roster.actor && same(source,plan.permit.grant) &&
    tx.events[0].subject===scope.actor && tx.events[0].source===scope.actor &&
    tx.cause===use.event.cause && tx.events.length===2 && tx.events[0].id===charge.event &&
    spend.event===charge.event && same(tx.events[1],{...use.event,status:'committed'}) &&
    request.kind==='decision' && same(request.command,{id:query.id,reply:'confirm',at:query.at,
      actor:query.actor,offer:award.action,options:[query.definition,query.choice,query.target]}) && !session.previous &&
    !tx.next && !tx.samples.length,'settle.binding');
  if (query.target!==query.actor) {
    const witness=use.world.measurement.sight.witness;
    requireValue(scope.origin===use.world.scope.origin && plan.proofs.some(p=>same(p,witness)) &&
      tx.witnesses.includes(witness.id),'settle.sight');
  }
  requireValue(tx.changes.length===3 && tx.payments.length===1 && payment.payer===scope.actor &&
    payment.stage==='paid' && payment.amount.atoms===award.price &&
    payment.amount.unit===definition.priceUnit && payment.resource===definition.currency &&
    payment.milestone===definition.timing && payment.change===charge.id &&
    charge.operation===action.debit && charge.authority==='rules','settle.price');
  requireValue(spend.operation===action.spend && spend.subject===scope.actor &&
    spend.authority==='rules' && args(spend).length===0 && action.actor===scope.actor &&
    action.id===award.action && integer(action.remaining,'settle.actions',1)>0,'settle.action');
  requireValue(award.pool.effect.id===use.action.instance &&
    change.event===award.pool.effect.originEvent && change.subject===use.target.id &&
    change.operation===action.apply && change.authority==='rules' &&
    same(args(change),[award.pool.effect.amount]),'settle.benefit');
  const append=host.commit(records,session);
  requireValue(append.status==='append','settle.commit');
  const saved=JSON.parse(JSON.stringify({actor:scope.actor,receipt:append.receipt,
    grant:award.receipt,remaining:award.remaining,pool:award.pool,actions:action.remaining-1}));
  if (after===null) return {status:'conditional',append,saved,removed:award.removed};
  const replay=host.commit(records,{scope:{...scope,head:{...scope.head,digest:append.receipt.after,
    revision:append.receipt.revision},spent:[...scope.spent,query.id]},request,
    previous:{origin:scope.origin,session:scope.session,receipt:saved.receipt},plan:null});
  requireValue(replay.status==='replay' && same(replay.receipt,saved.receipt),'settle.replay');
  let pool=saved.pool;
  let hp=typed(records,'Measure',health);
  const log=[];
  const seen=new Set(tx.events.map(e=>e.id));
  for (const row of after) {
    const event=typed(records,'Event',row.event);
    requireValue(event.subject===use.target.id && !seen.has(event.id),'settle.cause');
    seen.add(event.id);
    let absorbed=0;
    if (row.kind==='signal') {
      requireValue(event.status==='committed' && expiry.id===definition.expiry,'settle.signal');
      if (pool && row.complete===true && row.owner===event.subject && expiry.ends.includes(event.kind)) pool=null;
    } else {
      requireValue(row.kind==='adjust' && event.status==='proposed' && hp.unit===definition.unit,
        'settle.adjust');
      const params={...row.check,balance:hp,event,unit:definition.unit};
      const policy=policies.policies.find(p=>p.id===params.policy);
      requireValue(policy && policy.form==='adjust' && event.kind===params.policy,'settle.adjust');
      if (policy.intercept) params.pool=pool;
      const observed=host.checks(records,params,{policies,values:host.values});
      requireValue(observed.outcome==='proposed','settle.outcome');
      hp={...hp,atoms:observed.after};
      if (policy.intercept) {
        pool=observed.pool;
        absorbed=observed.absorbed;
      }
    }
    log.push({event:event.id,absorbed,remaining:pool?pool.remaining.atoms:0,hp:hp.atoms});
  }
  return {status:'conditional',receipt:append.receipt.command,revision:append.receipt.revision,
    actionLeft:saved.actions,funds:saved.remaining,grant:saved.pool.remaining.atoms,
    removed:award.removed,retry:replay.status,log};
};
