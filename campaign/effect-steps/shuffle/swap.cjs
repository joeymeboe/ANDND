'use strict';

// Data-only verification adapter. Each pass opens a new session and codec.
// Select an operation by the requested proof, never by the name of a package.
module.exports = function(records,input,host) {
  const {fields,requireValue,list}=host.inputs;
  const {runs}=fields(input,['runs'],'swap');
  return list(runs,'swap.runs').map(row=>{
    const {codec,definition,session,exercises}=row;
    const bound=host.records(codec.contract,codec.scope);
    const rules=host.rules(bound,definition);
    const initial=session.steps[0];
    const payment=initial.plan.transaction.payments[0];
    const eligible=rules.resources.some(r=>r.id===payment.resource && r.unit===payment.amount.unit);
    requireValue(eligible && payment.milestone===rules.timing.id,'swap.resource');
    if (initial.expression!==null) {
      const [low,high]=initial.expression.nodes;
      requireValue(rules.distribution && rules.distribution.unit===low.sort.domain &&
        rules.distribution.min===low.value.value.atoms && rules.distribution.max===high.value.value.atoms,
        'swap.draw');
    }
    const trace=host.journey(bound,{...session,codec});
    const output={rules:rules.id,draws:trace.draws.map(s=>s.result.value.atoms),
      commits:trace.receipts.map(r=>r.outcome),balance:trace.log[0].balances[0].amount.atoms,
      benefit:trace.projections[0].value.value,events:trace.log.flatMap(e=>e.order || []),
      retries:trace.log.filter(x=>x.replay).length};
    for (const op of exercises) {
      if (op.kind==='timeline') {
        const span=rules.timing.span;
        const due=initial.updates[0].effect.until;
        requireValue(span.unit===due.unit && span.atoms===due.atoms,'swap.duration');
        output.timed=host.timeline(bound,{run:{...session,codec},...op.input}).timeline;
      } else if (op.kind==='retry') {
        const refreshed=host.records(codec.contract,{...codec.scope,at:trace.head});
        const funds=trace.log[0].balances[0];
        const price=op.input.frame.choices[0].prices[0];
        requireValue(op.input.command.id!==initial.request.command.id &&
          price.resource===funds.id && price.amount.unit===funds.amount.unit &&
          price.balance.fact.answer.value.value.atoms===funds.amount.atoms,'swap.balance');
        output.offer=host.offers(refreshed,{frame:op.input.frame,intent:op.input.intent}).status;
        output.retry=host.offers(refreshed,op.input).status;
      } else if (op.kind==='automatic') {
        const result=host.commit(bound,op.input);
        requireValue(result.status==='append' && result.transaction.request.kind==='automatic','swap.auto');
        output.automatic={paid:result.transaction.payments.map(p=>p.amount.atoms),
          applied:result.transaction.changes.map(c=>c.id),order:result.order};
      } else throw new TypeError('swap.operation');
    }
    return output;
  });
};
