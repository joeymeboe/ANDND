'use strict';

// The session owns the saved window and supplies a fresh authorized quote frame.
// Only the command can originate at the client. A returned plan has no writer.
module.exports = function(records, input, host) {
  const {fields, identity, integer, list, typed, ordered, requireValue} = host.inputs;
  const {saved, live, command} = fields(input, ['saved','live','command'], 'response');
  const {cursor, event, quote, policy} = fields(saved, ['cursor','event','quote','policy'], 'saved');
  fields(live, ['actor','frame','event','paid','drawn','used','tick','permission'], 'live');
  const same = (a,b) => JSON.stringify(ordered(a)) === JSON.stringify(ordered(b));
  const hold = {status:'hold'};
  if (cursor.responder !== live.actor || (command !== null && command.actor !== live.actor)) {
    return {status:'refused'};
  }
  if (!same(live.paid,cursor.payments) || !same(live.drawn,cursor.samples)) return hold;
  const stale = cursor.payments.length || cursor.samples.length ? hold : {status:'replan'};
  if (live.permission !== true || live.frame.at !== cursor.at || !same(event,live.event) ||
      !same(quote.frame,live.frame)) return stale;
  const c = typed(records,'Continuation',cursor);
  const e = typed(records,'Event',event);
  requireValue(e.id === c.cause && c.phase === e.phase && e.status === 'proposed' &&
    c.offer === live.frame.id && c.responder === live.frame.actor, 'response.binding');
  for (const ids of [c.payments,c.samples,c.queue]) {
    requireValue(new Set(ids).size === ids.length,'response.duplicate');
  }
  const used = new Set(list(live.used,'response.used').map(id => identity(id,'response.used')));
  if (used.has(c.id) || (command && used.has(command.id))) return {status:'consumed'};
  const opened = host.offers(records,{frame:live.frame,intent:quote.offer.intent});
  if (opened.status !== 'offered' || !same(opened.offer,quote.offer)) return stale;
  const {mode, deadline, fallback, rules, request} =
    fields(policy,['mode','deadline','fallback','rules','request'],'response.policy');
  requireValue(['optional','automatic'].includes(mode),'response.mode');
  const tick = integer(live.tick,'response.tick',0);
  const due = deadline !== null && tick >= integer(deadline,'response.deadline',0);
  const options = new Map();
  for (const rule of list(rules,'response.rules')) {
    fields(rule,['id','effect','next'],'response.rule');
    requireValue(['continue','veto','replace'].includes(rule.effect) &&
      !options.has(rule.id) && opened.offer.options.some(o => o.id === rule.id), 'response.rule');
    if (rule.next !== null) {
      identity(rule.next,'response.next');
      requireValue(rule.next !== c.id && !used.has(rule.next) && !c.queue.includes(rule.next), 'response.cycle');
    }
    options.set(rule.id,rule);
  }
  requireValue(options.size === opened.offer.options.length,'response.incomplete');
  const automatic = mode === 'automatic' || due;
  requireValue(fallback === null || options.has(fallback),'response.fallback');
  if (automatic && command !== null) return {status:'closed'};
  if (!automatic && command === null) return {status:'pending',continuation:c};
  const answer = automatic ? {id:identity(request,'response.request'), actor:c.responder,
    at:c.at, offer:c.offer, reply:fallback === null ? 'cancel' : 'confirm',
    options:fallback === null ? [] : [fallback]} : typed(records,'Command',command);
  if (used.has(answer.id)) return {status:'consumed'};
  if (answer.offer !== c.offer || answer.actor !== c.responder || answer.at !== c.at) return stale;
  requireValue(['respond','confirm','cancel'].includes(answer.reply),'response.reply');
  const checked = host.offers(records,{frame:live.frame, intent:quote.offer.intent, previous:quote,
    command:{...answer,reply:answer.reply === 'respond' ? 'confirm' : answer.reply}});
  if (checked.status === 'replan') return stale;
  const declined = checked.status === 'cancelled';
  const rule = declined ? {effect:'continue',next:null} : options.get(checked.option);
  const queue = rule.next === null ? c.queue : [rule.next,...c.queue];
  return {status:'resolved',command:answer.id,closed:c.id,cause:e.id,phase:c.phase,
    via:mode === 'automatic' ? 'automatic' : due ? 'timeout' : declined ? 'decline' : 'reply',
    effect:rule.effect, option:declined ? null : checked.option, prices:declined ? [] : checked.prices,
    paid:c.payments, drawn:c.samples, queue};
};
