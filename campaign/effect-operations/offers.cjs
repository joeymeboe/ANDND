'use strict';
const {requireValue, fields, identity, integer, list, index, typed, ordered, attest} = require('./inputs.cjs');
const measure = require('./measure.cjs');

// Discovery and single-target preview share the same authority and price checks.
// Discovery produces action cards only. It never issues a confirmable offer.
function evaluate(records, input, discovering) {
  fields(input, ['frame','intent'], 'offer', ['previous','command']);
  const frame = fields(input.frame,
    ['id','actor','observer','at','grant','mode','limits','authority','criteria','choices'], 'frame');
  const confirming = Object.hasOwn(input, 'command');
  requireValue(Object.hasOwn(input, 'previous') === confirming, 'offer.previous');
  const stale = {status:'replan'};
  const {at, actor, observer} = frame;
  if (input.intent?.at !== at || input.intent.observer !== observer ||
      (confirming && input.command?.at !== at)) return stale;
  const refused = confirming ? stale : {status:'unavailable'};
  let intent;
  try { intent = typed(records, 'Intent', input.intent); }
  catch (error) {
    if (!(error instanceof TypeError)) throw error;
    return refused;
  }
  const grant = typed(records, 'Grant', frame.grant);
  if (intent.at !== at || intent.actor !== actor || intent.observer !== observer ||
      intent.grant !== grant.id || grant.holder !== actor || intent.mode !== frame.mode) return stale;
  let command;
  if (confirming) {
    const p = fields(input.previous, ['offer','frame'], 'previous');
    command = typed(records, 'Command', input.command);
    if (command.at !== at || command.actor !== actor || command.offer !== frame.id ||
        p.offer.id !== frame.id || p.offer.expiresAt !== at ||
        JSON.stringify(ordered(p.offer.intent)) !== JSON.stringify(ordered(intent)) ||
        JSON.stringify(ordered(p.frame)) !== JSON.stringify(ordered(frame))) return stale;
    if (command.reply === 'cancel') {
      requireValue(command.options.length === 0, 'offer.cancel-options');
      return {status:'cancelled'};
    }
    requireValue(command.reply === 'confirm' && command.options.length === 1, 'offer.decision');
  }

  const limits = fields(frame.limits, ['min','max'], 'limits');
  integer(limits.min, 'limits.min', 0);
  integer(limits.max, 'limits.max', limits.min);
  const targets = intent.targets;
  if ((!discovering && targets.length < limits.min) || targets.length > limits.max ||
      new Set(targets).size !== targets.length) return stale;

  function fact(row, subject, key, authority, shape) {
    const answer = attest(records, row, subject, grant.definition, key, authority, at, observer);
    if (answer.kind !== 'known') return undefined;
    requireValue(answer.value.kind === shape, 'offer.fact-type');
    return answer.value.value;
  }
  function flag(row, subject, key, authority) {
    return fact(row, subject, key, authority, 'flag');
  }
  // Eligibility and the originating grant must both be witnessed. An unknown
  // price condition never creates a free alternative.
  if (flag(frame.authority, actor, grant.id, 'rules') !== true ||
      frame.authority.witness.id !== grant.witness) return refused;
  const criteria = fields(frame.criteria, ['requirements','targets','measurements'], 'criteria');
  for (const row of list(criteria.requirements, 'requirements')) {
    fields(row, ['key','evidence'], 'requirement');
    if (flag(row.evidence, actor, row.key, 'rules') !== true) return refused;
  }
  const bySubject = index(criteria.targets, 'targets', row => row.query.subject);
  // A non-spatial rule explicitly uses null. When spatial evidence is
  // required, an existing target entitlement alone cannot authorize reach.
  const geometry = criteria.measurements === null ? null :
    index(criteria.measurements, 'measurements', row => row.target);
  function available(subject) {
    const row = bySubject.get(subject);
    if (!row) return false;
    try { typed(records, 'Value', {kind:'ref',id:subject}); }
    catch (error) {
      if (!(error instanceof TypeError)) throw error;
      return false;
    }
    if (flag(row, subject, frame.mode, 'world') !== true) return false;
    if (geometry) {
      const query = geometry.get(subject);
      if (!query || query.actor !== actor || query.measurement?.at !== at ||
          query.measurement.observer !== observer || measure(records, query).shown.status !== 'eligible') return false;
    }
    return true;
  }
  if (!targets.every(available)) return refused;

  const options = [], payments = new Map();
  for (const [id, choice] of index(frame.choices, 'choices')) {
    fields(choice, ['id','preview','prices','replaces'], 'choice');
    const lines = [], balances = new Map();
    let offered = true;
    for (const price of list(choice.prices, 'prices')) {
      fields(price, ['resource','amount','balance','milestone'], 'price', ['when']);
      if (Object.hasOwn(price, 'when')) {
        fields(price.when, ['key','evidence'], 'condition');
        const applies = flag(price.when.evidence, actor, price.when.key, 'rules');
        if (applies === undefined) offered = false;
        if (applies !== true) continue;
      }
      const amount = typed(records, 'Measure', price.amount);
      integer(amount.atoms, 'price', 1);
      const balance = fact(price.balance, actor, price.resource, 'rules', 'measure');
      if (!balance) { offered = false; continue; }
      requireValue(amount.unit === balance.unit, 'offer.unit');
      const account = balances.get(price.resource) || {unit:balance.unit, available:balance.atoms, total:0};
      requireValue(account.unit === balance.unit && account.available === balance.atoms, 'offer.balance');
      account.total = integer(account.total + amount.atoms, 'offer.total', 1);
      if (account.total > account.available) offered = false;
      balances.set(price.resource, account);
      lines.push({resource:price.resource, amount, milestone:identity(price.milestone, 'price.milestone')});
    }
    if (!offered) continue;
    options.push({id, preview:choice.preview, replaces:choice.replaces, prices:lines.map(line => line.amount)});
    payments.set(id, lines);
  }
  if (!options.length) return refused;
  const offer = typed(records, 'Offer', {id:frame.id, intent, expiresAt:at, options});
  if (discovering) {
    const eligible = limits.max ? [...bySubject.keys()].filter(available) : [];
    const status = !limits.min ? 'ready' : eligible.length >= limits.min ? 'choose-targets' : 'no-target';
    return {status, grant:grant.id, mode:intent.mode, min:limits.min, max:limits.max,
      options:offer.options.map(({id,preview,prices}) => ({id,preview,prices})), targets:eligible};
  }
  if (!confirming) return {status:'offered', offer};
  const option = command.options[0];
  if (!payments.has(option) || JSON.stringify(ordered(input.previous.offer)) !== JSON.stringify(offer)) return stale;
  return {status:'validated', command:command.id, option, prices:payments.get(option)};
}

// The host supplies sealed frames for one authorized actor, observer and head.
// It retains the private binding. The player can submit only an intent or command.
module.exports = function(records, input) {
  if (!input || !Object.hasOwn(input,'discovery')) return evaluate(records,input,false);
  fields(input,['discovery'],'plan');
  const {actor,observer,at,frames} = fields(input.discovery,['actor','observer','at','frames'],'discovery');
  const cards = [], seen = new Set();
  for (const frame of index(frames,'frames').values()) {
    if (frame.actor !== actor || frame.observer !== observer || frame.at !== at) continue;
    const intent = {actor,observer,at,grant:frame.grant.id,mode:frame.mode,targets:[]};
    const card = evaluate(records,{frame,intent},true);
    if (card.status === 'unavailable' || card.status === 'replan') continue;
    const key = card.grant + '/' + card.mode;
    requireValue(!seen.has(key),'discovery.duplicate');
    seen.add(key);
    cards.push(card);
  }
  return {cards};
};
