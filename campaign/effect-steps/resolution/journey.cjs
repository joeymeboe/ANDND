'use strict';

// Isolated session integration. All frames, scopes, plans, draws, selected
// operations and evidence come from the authenticated owners. A player can
// supply a command only. No clock, storage, randomness or campaign imports.
module.exports = function(records,input,host) {
  const {fields,typed,ordered,integer,requireValue,index,list}=host.inputs;
  const {codec,opening,steps}=fields(input,['codec','opening','steps'],'journey');
  const canonical=x=>JSON.stringify(ordered(x));
  const same=(x,y)=>canonical(x)===canonical(y);
  const reload=x=>JSON.parse(JSON.stringify(x));
  let state=reload(opening);
  const log=[];
  for (const step of list(steps,'journey.steps')) {
    const {scope,continuation,channels,balances,receipts,samples}=state;
    const {request,plan,frame,intent,prior,policy,expression,updates}=step;
    requireValue(request.kind==='decision','journey.kind');
    const command=request.command;
    const previous=receipts.find(p=>p.command===command.id);
    const permit=previous ? {origin:scope.origin,session:scope.session,receipt:previous} : null;
    if (permit) {
      const repeated=host.commit(records,{scope,request,previous:permit,plan:null});
      requireValue(repeated.status==='replay','journey.changed');
      log.push({replay:repeated.receipt.command,at:repeated.receipt.revision});
      continue;
    }
    const tx=plan.transaction;
    requireValue(same(frame.grant,plan.permit.grant) && same(prior.frame,frame) &&
      same(prior.offer.intent,intent) && frame.actor===scope.actor,'journey.binding');
    let prices,answer=null;
    if (continuation) {
      const {event,cursor}=continuation;
      requireValue(tx.cause===event.id && cursor.offer===frame.id &&
        cursor.payments.every(id=>scope.spent.includes(id)) &&
        cursor.samples.every(id=>samples.some(s=>s.id===id)),'journey.resume');
      const saved={event,cursor,quote:prior,policy};
      const live={actor:scope.actor,frame,event,paid:cursor.payments,drawn:cursor.samples,
        used:scope.spent,tick:step.tick,permission:scope.authorized};
      const peek=host.response(records,{saved,live,command:null});
      requireValue(peek.status==='pending','journey.closed');
      const reply=host.response(records,{saved,live,command});
      requireValue(reply.status==='resolved' && reply.effect===step.outcome &&
        reply.queue.length===0,'journey.reply');
      answer=reply.effect;
      requireValue(answer!=='veto' || (!updates.length && !tx.changes.length &&
        tx.events.every(e=>e.status==='prevented')),'journey.veto');
      prices=reply.prices;
    } else {
      const chosen=host.offers(records,{frame,intent,command,previous:prior});
      requireValue(chosen.status==='validated','journey.quote');
      prices=chosen.prices;
    }
    requireValue(same(prices,tx.payments.map(p=>({resource:p.resource,amount:p.amount,milestone:p.milestone}))) &&
      tx.payments.every(p=>p.payer===scope.actor && p.stage==='paid'),'journey.price');
    if (expression!==null) {
      requireValue(expression.mode==='resolve' && same(expression.samples,tx.samples),'journey.samples');
      const value=host.values(records,expression);
      requireValue(value.answer.kind==='known' && same(value.samples,tx.samples),'journey.expression');
    } else requireValue(!tx.samples.length,'journey.samples');
    requireValue(!tx.samples.some(s=>samples.some(p=>p.request===s.request)),'journey.redraw');
    const next=host.commit(records,{scope,request,previous:null,plan});
    requireValue(next.status==='append','journey.commit');
    const pools=index(balances,'journey.balances');
    for (const p of tx.payments) {
      const pool=pools.get(p.resource);
      const selected=frame.choices.find(c=>c.id===command.options[0]);
      requireValue(pool && pool.owner===p.payer && p.amount.unit===pool.amount.unit &&
        selected.prices.filter(x=>x.resource===p.resource).every(x=>
          same(x.balance.fact.answer.value?.value,balances.find(b=>b.id===p.resource).amount)),
        'journey.account');
      pools.set(p.resource,{...pool,amount:{...pool.amount,
        atoms:integer(pool.amount.atoms-p.amount.atoms,'journey.remaining',0)}});
    }
    const targets=index(channels,'journey.channels');
    const changes=index(tx.changes,'journey.changes');
    for (const p of tx.payments) changes.delete(p.change);
    const ids=[command.id,tx.id,...tx.events.map(e=>e.id),...tx.changes.map(c=>c.id),
      ...tx.payments.map(p=>p.id),...tx.samples.map(s=>s.id)];
    if (continuation) ids.push(continuation.cursor.id,continuation.cursor.offer);
    for (const u of updates) {
      const c=changes.get(u.change), dst=targets.get(u.channel);
      const effect=typed(records,'Effect',u.effect);
      requireValue(c && dst && c.event===effect.originEvent && c.subject===effect.subject &&
        intent.targets.includes(c.subject) && effect.definition===frame.grant.definition &&
        effect.source===frame.grant.source && c.operation===dst.attach &&
        same(new Map(Object.entries(c)).get('arguments'),[effect.amount]),'journey.effect');
      if (u.sample!==null) requireValue(samples.some(x=>x.id===u.sample &&
        same(x.result,effect.amount)) && continuation?.cursor.samples.includes(u.sample),'journey.sample');
      changes.delete(c.id);
      const projected=host.lifecycle(records,{base:dst.base,rule:dst.rule,ledger:dst.ledger,
        steps:[{kind:'attach',entry:{effect,blocks:[]}}]});
      targets.set(dst.id,{...dst,ledger:projected.ledger});
      ids.push(effect.id);
    }
    requireValue(!changes.size && new Set(ids).size===ids.length &&
      ids.every(id=>!scope.spent.includes(id)),'journey.coverage');
    const head={...scope.head,digest:next.receipt.after,revision:next.receipt.revision};
    const pending=tx.next ? {cursor:{...tx.next,at:head.digest},
      event:tx.events.find(e=>e.id===tx.next.cause)} : null;
    state=reload({scope:{...scope,head,spent:[...scope.spent,...ids]},
      balances:Array.from(pools.values()),channels:Array.from(targets.values()),
      samples:[...samples,...tx.samples],receipts:[...receipts,next.receipt],continuation:pending});
    records=host.records(codec.contract,{...codec.scope,at:head.digest});
    typed(records,'Head',state.scope.head);
    if (pending) typed(records,'Continuation',state.continuation.cursor);
    log.push({command:command.id,revision:head.revision,outcome:next.receipt.outcome,
      pending:pending?.cursor.id || null,answer,order:next.order,
      paid:tx.payments.map(p=>p.id),drawn:tx.samples.map(s=>s.id),
      changed:tx.changes.map(c=>c.id),balances:state.balances});
  }
  const projections=state.channels.map(c=>{
    const p=host.lifecycle(records,{base:c.base,rule:c.rule,ledger:c.ledger,steps:[]});
    return {id:c.id,value:p.current.value,applied:p.current.applied};
  });
  return {log,projections,receipts:state.receipts,draws:state.samples,head:state.scope.head.digest};
};
