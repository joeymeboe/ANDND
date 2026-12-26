'use strict';

// General isolated comparison for one selected, paid and timed contribution.
// Definitions, units, durations, conversions and controls come from owner data.
module.exports = function(records,input,host) {
  const {fields,requireValue,ordered}=host.inputs;
  const {run,commands,conversions,recheck}=fields(input,
    ['run','commands','conversions','recheck'],'timeline');
  const {frame,updates}=run.steps[0];
  requireValue(updates.length===1 && run.steps.length===1 && run.opening.channels.length===1,
    'timeline.scope');
  const {actor,observer,at}=frame;
  const cards=host.offers(records,{discovery:{actor,observer,at,frames:[frame]}}).cards;
  if (!cards.length) return {status:'unavailable'};
  const effect=updates[0].effect;
  if (!cards[0].targets.includes(effect.subject)) return {status:'unavailable'};
  const {base,rule,ledger}=run.opening.channels[0];
  const result=host.journey(records,run);
  const next=host.records(run.codec.contract,{...run.codec.scope,at:result.head});
  const same=(a,b)=>JSON.stringify(ordered(a))===JSON.stringify(ordered(b));
  const revised=result.log[0].balances;
  requireValue(recheck.at===result.head && recheck.actor===actor && recheck.observer===observer &&
    recheck.mode===frame.mode && recheck.grant.id===frame.grant.id &&
    recheck.choices.length===frame.choices.length,'timeline.reissue');
  for (const choice of recheck.choices) {
    const before=frame.choices.find(c=>c.id===choice.id);
    const price=x=>({amount:x.amount,resource:x.resource,milestone:x.milestone});
    requireValue(before && same(choice.prices.map(price),before.prices.map(price)) &&
      choice.prices.every(x=>same(x.balance.fact.answer.value?.value,
        revised.find(pool=>pool.id===x.resource)?.amount)),'timeline.balance');
  }
  const again=host.offers(next,{discovery:{actor,observer,at:result.head,frames:[recheck]}}).cards;
  const applied=host.lifecycle(next,{base,rule,ledger,steps:[{kind:'attach',entry:{effect,blocks:[]}}]});
  requireValue(same(applied.current.value,result.projections[0].value) &&
    applied.current.applied.includes(effect.id),'timeline.attachment');
  let active=applied.ledger;
  let clock={now:ledger.time,closed:[],pending:[{id:effect.id,source:effect.source,due:effect.until.atoms,rank:0}]};
  const timeline=[];
  for(const cmd of commands) {
    const move=host.clock(next,{clock,conversions,commands:[cmd]});
    const steps=move.events.map(e=>({kind:'remove',source:e.source,id:e.timer}));
    steps.push({kind:'advance',time:move.clock.now});
    const layer=host.lifecycle(next,{base,rule,ledger:active,steps});
    active=JSON.parse(JSON.stringify(layer.ledger));
    clock=JSON.parse(JSON.stringify(move.clock));
    timeline.push({tick:clock.now.atoms,active:layer.current.applied,value:layer.current.value,
      events:move.events});
  }
  return {status:'applied',eligible:cards[0].targets,applied:result.projections[0].applied,
    balance:revised,charges:result.log[0].paid,again:again.length,draws:result.draws,timeline};
};
