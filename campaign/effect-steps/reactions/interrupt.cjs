'use strict';

// Verified owner inputs for a single proposed increase. A passive modifies the
// check, a successful prevention replaces the proposal, a response may veto it.
// No later recovery or implicit spending is inferred from prevention.
module.exports = function(records,input,host) {
  const {fields,typed,integer,requireValue,ordered}=host.inputs;
  const {policies,trigger,proposal,seen,baseline,increase,passive,prevention,response}=
    fields(input,['policies','trigger','proposal','seen','baseline','increase',
      'passive','prevention','response'],'interrupt');
  const event=typed(records,'Event',proposal);
  const same=(a,b)=>JSON.stringify(ordered(a))===JSON.stringify(ordered(b));
  integer(baseline,'change.base',0);
  integer(increase,'change.amount',1);
  if (seen.includes(event.id)) return {status:'repeat',value:baseline};
  if (event.kind!==trigger.kind || event.phase!==trigger.phase ||
      event.status!=='proposed' || event.subject!==trigger.subject) return {status:'ignore',value:baseline};
  function applies(source) {
    if (!source || source.roster.actor!==event.subject) return false;
    const result=host.access(records,source);
    if (result.status!=='available') return false;
    requireValue(result.offers.length===1 && !result.offers[0].prices.length,'interrupt.paid');
    return true;
  }
  let check=null,prevents=false,reply=null;
  const wearing=applies(passive?.source);
  if (applies(prevention?.source)) {
    const {unit,against,policy,side}=prevention.save;
    requireValue(prevention.ability===trigger.ability,'interrupt.ability');
    const modifiers=wearing ? [...side.modifiers,passive.bonus] : side.modifiers;
    const result=host.checks(records,{event,unit,against,policy,side:{...side,modifiers}},
      {values:host.values,policies});
    check={ability:prevention.ability,dc:result.against.total,total:result.primary.total,
      outcome:result.outcome,samples:result.selected};
    prevents=result.outcome===prevention.stopOn;
  }
  if (!prevents && response) {
    requireValue(same(event,response.saved.event) &&
      response.saved.cursor.responder===event.subject,'interrupt.window');
    const choice=host.response(records,response);
    if (choice.status==='pending') return {status:'pending',value:baseline,check,wearing};
    requireValue(choice.status==='resolved' && !choice.prices.length &&
      ['veto','continue'].includes(choice.effect),'interrupt.choice');
    reply={closed:choice.closed,via:choice.via,queue:choice.queue};
    prevents=choice.effect==='veto';
  }
  return {status:prevents?'prevented':'applied',event:event.id,
    value:prevents?baseline:integer(baseline+increase,'change.total'),check,wearing,reply};
};
