'use strict';

// Rank-priced, exclusive protection. The session supplies the signed definition,
// entitlement, target witness, available action and previous receipt. Output is
// a plan only. The session atomically binds its cost, action and effect.
module.exports = function(records,input,host) {
  const {fields,typed,index,requireValue,integer,ordered}=host.inputs;
  const {definition,policies,roster,grant,target,event,query,pool,action,previous,world}=fields(input,
    ['definition','policies','roster','grant','target','event','query','pool','action','previous'],'protect',['world']);
  const {actor}=roster;
  const id=definition.id;
  const refuse={id,status:'unavailable'};
  if (query.actor!==actor || query.definition!==id || query.target!==target.id) return refuse;
  const key=host.digestText(JSON.stringify(ordered(query)));
  if (previous!==null) {
    if (query.kind!=='confirm' || previous.key!==key || query.id!==previous.id ||
        previous.actor!==actor || previous.definition!==id) return refuse;
    return {id,status:'replay',receipt:previous.id};
  }
  if (query.kind==='cancel') return {id,status:'cancelled'};
  if (!['quote','confirm'].includes(query.kind) || target.eligible!==true || target.type!==definition.target ||
      action.available!==true || action.kind!==definition.timing || action.actor!==actor || action.at!==query.at)
    return refuse;
  typed(records,'Command',{id:query.id,at:query.at,actor,offer:action.id,reply:'confirm',options:[query.choice]});
  const occurrence=typed(records,'Event',event);
  if (occurrence.subject!==target.id || occurrence.source!==actor || occurrence.status!=='proposed')
    return refuse;
  const source=roster.grants.find(g=>g.id===grant)?.record;
  if (!source || source.source!==definition.source || source.definition!==id) return refuse;
  const account=index(roster.accounts,'protect.accounts').get(definition.currency);
  if (!account || account.owner!==actor || account.unit!==definition.priceUnit || roster.rest!==null) return refuse;
  const tiers=index(definition.tiers,'protect.tiers');
  const choices=Array.from(tiers.values()).filter(t=>t.level<=roster.level).map(t=>({
    id:t.id,cost:t.cost,resource:definition.currency,milestone:definition.timing,requires:[]}));
  const mode={id,definition:id,min:definition.min,requires:definition.requires,equipped:false,choices};
  const access=host.access(records,{roster,grant,mode:id,catalog:[mode]});
  if (access.status!=='available' || !access.offers.some(o=>o.id===query.choice)) return refuse;
  if (target.id!==actor) {
    // The owner supplies a current pair, never a distance chosen by the requester.
    // Apply the same authored range to exploration, encounters and different rooms.
    if (!world || !definition.range) return {id,status:'hold',reason:'target.unresolved'};
    const {scope,contract,measurement}=fields(world,['scope','contract','measurement'],'protect.world');
    const {reach,metric,requireLine}=fields(definition.range,['reach','metric','requireLine'],'protect.range');
    if (scope.at!==query.at || scope.observer!==actor || measurement?.at!==query.at ||
        measurement.observer!==actor || measurement.unit!==reach.unit) return refuse;
    const frame=host.records(contract,scope);
    const measured=host.measure(frame,{actor,target:target.id,measurement,reach,metric,requireLine});
    if (measured.shown.status!=='eligible') return refuse;
  }
  const tier=tiers.get(query.choice);
  const amount=integer(tier.cost*integer(definition.each,'protect.each',1),'protect.grant',1);
  const quote={id,price:tier.cost,benefit:amount};
  const effect={id:action.instance,definition:id,source:source.source,subject:target.id,
    originEvent:event.id,amount:{kind:'measure',value:{atoms:amount,unit:definition.unit}},expiry:definition.expiry};
  const response=host.checks(records,{policy:definition.policy,unit:definition.unit,event,previous:pool,
    incoming:effect,decision:query.decision},{values:host.values,policies});
  // Check the validated remainder before exposing a usable quote or planning
  // either debit. An acknowledged command was already handled above.
  requireValue(definition.replacement==='increase','protect.replacement');
  if (pool && pool.remaining.atoms>=amount)
    return {id,status:'unavailable',reason:'protection.not-increased'};
  if (query.kind==='quote') return {...quote,status:'quoted'};
  if (response.outcome==='pending') return {...quote,status:'pending'};
  if (query.decision!=='replace') return {id,status:'cancelled'};
  const receipt={id:query.id,key,actor,definition:id};
  return {...quote,status:'conditional',action:action.id,remaining:account.remaining-tier.cost,
    pool:response.pool,removed:response.removed,receipt};
};
