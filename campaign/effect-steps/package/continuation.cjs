'use strict';

// Exercise a saved intervention before a proposal is applied. The session
// supplies a checked, immutable snapshot and authenticates the live answer.
// A check belongs to the opening only. Resuming never calls the draw path.
module.exports = function(records,input,host) {
  const {fields,typed,integer,ordered,requireValue}=host.inputs;
  const {trigger,following,answer}=fields(input,['trigger','following','answer'],'continuation');
  const {proposal,baseline,increase,response}=trigger;
  const equal=(a,b)=>JSON.stringify(ordered(a))===JSON.stringify(ordered(b));
  const cursor=response.saved.cursor;
  requireValue(response.command===null && !cursor.payments.length &&
    !response.live.used.includes(cursor.id),'continuation.open');
  const first=host.interrupt(records,trigger);
  requireValue(first.status==='pending' && first.check && first.check.outcome==='fail' &&
    equal(first.check.samples,cursor.samples),'continuation.check');
  const samples=trigger.prevention.save.side.rolls.map(x=>typed(records,'Sample',x.sample));
  requireValue(equal(samples.map(x=>x.id),cursor.samples),'continuation.samples');
  const saved=JSON.parse(JSON.stringify({check:first.check,samples,stored:response.saved,
    proposal,baseline,increase,following}));
  const restored={saved:saved.stored,live:answer.live,command:answer.command};
  const reply=host.response(records,restored);
  if (reply.status!=='resolved') return {status:reply.status};
  requireValue(reply.prices.length===0 && ['continue','veto'].includes(reply.effect),
    'continuation.price');
  const next=saved.following;
  requireValue(equal(reply.drawn,saved.samples.map(x=>x.id)) && reply.cause===saved.proposal.id &&
    equal(reply.queue,next.map(e=>e.id)) && next.every(e=>e.status==='proposed' &&
      e.cause===reply.cause && e.phase===reply.phase),'continuation.queue');
  const veto=reply.effect==='veto';
  const event={...saved.proposal,status:veto?'prevented':'committed'};
  const trace=host.events(records,{phases:[reply.phase],roots:[event.cause],
    events:[event,...next],future:[],cancel:[]});
  requireValue(equal(veto?trace.held:trace.queue,reply.queue),'continuation.order');
  const repeated=host.response(records,{...restored,live:{...answer.live,
    used:[...answer.live.used,reply.closed,reply.command]}});
  requireValue(repeated.status==='consumed','continuation.reused');
  return {status:event.status,check:saved.check,samples:reply.drawn,closed:reply.closed,
    repeat:repeated.status,queue:trace.queue,held:trace.held,
    value:veto?saved.baseline:integer(saved.baseline+saved.increase,'continuation.value')};
};
