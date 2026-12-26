'use strict';

// The session supplies current holdings and signed policy data. The actor may
// request only a grant and a mode. Never accept a caller-declared price.
module.exports = function(records, input, host) {
  const {fields,typed,index,identity,integer,requireValue,list} = host.inputs;
  const {roster,grant,mode,catalog} = fields(input,['roster','grant','mode','catalog'],'access');
  const {actor,tick,level,grants,accounts,earned,inventory,rest} = fields(roster,
    ['actor','tick','level','grants','accounts','earned','inventory','rest'],'roster');
  typed(records,'Value',{kind:'ref',id:actor});
  integer(level,'level',1);
  integer(tick,'tick',0);
  const unavailable = {status:'unavailable'};
  const source = index(grants,'grants').get(grant);
  if (!source) return unavailable;
  const {record,active,until} = fields(source,['id','record','active','until'],'source');
  const g = typed(records,'Grant',record);
  if (active !== true || g.id !== grant || g.holder !== actor ||
      (until !== null && tick >= integer(until,'until',0))) return unavailable;
  const policy = index(catalog,'modes').get(mode);
  if (!policy) return unavailable;
  fields(policy,['id','definition','min','requires','equipped','choices'],'mode');
  if (policy.definition !== g.definition || level < integer(policy.min,'min',1)) return unavailable;
  const known = index(earned,'earned');
  const has = k => {
    const fact = known.get(identity(k,'requirement'));
    return fact && fact.actor === actor && fact.source === g.source && fact.present === true;
  };
  if (!list(policy.requires,'requirements').every(has)) return unavailable;
  requireValue(typeof policy.equipped === 'boolean','mode.equip');
  if (policy.equipped) {
    const item = index(inventory,'inventory').get(g.source);
    if (!item || item.owner !== actor || item.equipped !== true) return unavailable;
  }
  const pools = index(accounts,'accounts');
  const offers = [];
  for (const [id,choice] of index(policy.choices,'prices')) {
    fields(choice,['id','requires','resource','cost','milestone'],'price');
    if (!list(choice.requires,'conditions').every(has)) continue;
    const atoms = integer(choice.cost,'cost',0);
    if (!atoms) {
      requireValue(choice.resource === null && choice.milestone === null,'price.free');
      offers.push({id,prices:[]});
      continue;
    }
    const account = pools.get(choice.resource);
    if (!account || account.owner !== actor) continue;
    fields(account,['id','owner','unit','total','remaining','limit','recover','lastRest'],'account');
    const total = integer(account.total,'total',0);
    const left = integer(account.remaining,'remaining',0);
    requireValue(left <= total,'account.overdraw');
    // Only project the post-rest balance for a verified completed recovery.
    // Its owner must apply that recovery once before issuing the new frame.
    const renew = rest !== null && rest.complete === true && rest.owner === actor &&
      account.lastRest !== rest.id && account.recover !== null && account.recover === rest.kind;
    if (atoms > integer(account.limit,'limit',0) || atoms > (renew ? total : left)) continue;
    const amount = typed(records,'Measure',{unit:account.unit,atoms});
    offers.push({id,prices:[{resource:account.id,amount,milestone:identity(choice.milestone,'price')}],
      recovery:renew ? identity(rest.id,'rest') : null});
  }
  return {status:offers.length ? 'available' : 'exhausted',grant:g.id,mode,offers};
};
