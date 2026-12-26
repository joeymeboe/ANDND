'use strict';
const {requireValue, fields, identity, integer, list, index, typed, attest} = require('./inputs.cjs');

// Only the integrating host binds the reviewed evaluator and policy table.
// Each sample is a prior authority result with a separate request witness.
// A rule resolves one occurrence. No outcome commits state or draws a die.
module.exports = function(records, input, host) {
  const table = host.policies;
  requireValue(table.v === 1, 'checks.policy-version');
  const policy = index(table.policies, 'policies').get(input?.policy);
  requireValue(policy, 'checks.policy');
  const event = typed(records, 'Event', input.event);
  requireValue(event.status === 'proposed', 'checks.settled');
  const unit = identity(input.unit, 'checks.unit');
  const measure = atoms => ({unit,atoms});
  const sort = {shape:'measure', domain:unit};
  function atoms(row) {
    const m = typed(records, 'Measure', row);
    requireValue(m.unit === unit, 'checks.unit');
    return m.atoms;
  }
  atoms(measure(0));
  const requests = new Set(), selected = [];
  function expression(op, numbers, evidence) {
    const nodes = numbers.map((n, i) => ({kind:'literal',id:'arg.n'+i,sort,
      value:{kind:'measure', value:measure(n)}}));
    const id = 'step.result';
    nodes.push({kind:'operation', operation:op, id, sort, inputs:nodes.map(n => n.id)});
    const packet = {nodes, mode:'resolve', budget:nodes.length + numbers.length};
    if (evidence) {
      fields(evidence, ['ticket','sample'], 'selection');
      const ticket = fields(evidence.ticket, ['event','request','issuer','proof'], 'ticket');
      requireValue(ticket.event === event.id && !requests.has(ticket.request), 'checks.request');
      requests.add(ticket.request);
      packet.draws = [{term:id,request:ticket.request,issuer:ticket.issuer,proof:ticket.proof}];
      packet.samples = [evidence.sample];
    }
    const out = host.values(records, packet);
    requireValue(out.answer.kind === 'known', 'checks.unknown');
    for (const sample of out.samples) {
      requireValue(!selected.includes(sample.id), 'checks.sample-reused');
      selected.push(sample.id);
    }
    return atoms(out.answer.value.value);
  }
  const total = ns => expression('math.sum', ns);
  function check(side) {
    fields(side, ['higher','lower','rolls','modifiers'], 'side');
    const high = integer(side.higher, 'side.higher', 0) > 0;
    const low = integer(side.lower, 'side.lower', 0) > 0;
    requireValue(policy.conflict === 'cancel', 'checks.conflict');
    requireValue(list(side.rolls, 'side.rolls').length === (high === low ? 1 : 2), 'checks.count');
    const raw = side.rolls.map(row => expression('draw.request', [policy.min,policy.max], row));
    const chosen = high === low ? raw[0] : high ? Math.max(...raw) : Math.min(...raw);
    const modifier = total(list(side.modifiers, 'modifiers').map(atoms));
    return {raw, chosen, modifier, total:total([chosen,modifier])};
  }

  if (policy.form === 'threshold') {
    fields(input, ['policy','event','unit','side','against'], 'check');
    const primary = check(input.side);
    const against = policy.opposed ? check(input.against) : {total:atoms(input.against)};
    const override = primary.chosen === policy.min ? policy.low :
      primary.chosen === policy.max ? policy.high : 'compare';
    const outcome = override !== 'compare' ? override :
      primary.total === against.total ? policy.tie : primary.total > against.total ? 'pass' : 'fail';
    return {event, unit, primary, against, outcome, selected};
  }

  // A spent protective pool is durable. It is never reconstructed by
  // recomputing the greatest of the recipient's past grants.
  function protection(effect) {
    const row = typed(records, 'Effect', effect);
    requireValue(row.subject === event.subject && row.amount.kind === 'measure', 'checks.protection');
    requireValue(atoms(row.amount.value) > 0, 'checks.empty');
    return row;
  }
  function retained(pool) {
    if (pool === null) return null;
    fields(pool, ['effect','remaining'], 'pool');
    const effect = protection(pool.effect);
    const amount = integer(atoms(pool.remaining), 'pool.remaining', 1);
    requireValue(amount <= effect.amount.value.atoms, 'checks.refill');
    return {effect,remaining:measure(amount)};
  }
  if (policy.form === 'exclusive') {
    fields(input, ['policy','event','unit','previous','incoming','decision'], 'protect');
    const previous = retained(input.previous);
    const incoming = protection(input.incoming);
    requireValue(incoming.originEvent === event.id && previous?.effect.id !== incoming.id, 'checks.origin');
    requireValue(policy.choices.includes(input.decision), 'checks.decision');
    if (input.decision === 'pending') {
      return {event,unit,selected,outcome:'pending',pool:previous,removed:[]};
    }
    const keep = input.decision === 'keep';
    requireValue(!keep || previous !== null, 'checks.no-previous');
    const pool = keep ? previous : {effect:incoming,remaining:incoming.amount.value};
    const removed = !keep && previous ? [previous.effect.id] : [];
    return {event,unit,selected,outcome:'proposed',pool,removed};
  }

  requireValue(policy.form === 'adjust', 'checks.form');
  fields(input, ['policy','event','unit','balance','limit','stage'], 'adjust',
    ['flat','rolls','groups','extra','traits','pool','prevention']);
  const before = integer(atoms(input.balance), 'balance', 0);
  const limit = integer(atoms(input.limit), 'limit', before);
  if (input.stage === 'prevented') {
    const proof = input.prevention;
    requireValue(proof?.query && Object.keys(input).length === 7, 'checks.prevention');
    // The scoped codec binds head and observer. Bind the attestation to the
    // affected subject, specific policy and unique proposed event as well.
    const answer = attest(records,proof,event.subject,policy.id,event.id,
      policy.preventAuthority,proof.query.at,proof.query.observer);
    requireValue(answer.kind === 'known' && answer.value.kind === 'flag' &&
      answer.value.value, 'checks.prevention');
    return {event:{...event,status:'prevented'},unit,before,after:before,selected,
      outcome:input.stage,preventionWitness:proof.witness.id};
  }
  if (input.stage === 'pending' && Object.keys(input).length === 6) {
    return {event,unit,before,after:before,selected,outcome:input.stage};
  }
  requireValue(input.stage === 'apply' && !Object.hasOwn(input,'prevention'), 'checks.stage');
  requireValue(typeof input.extra === 'boolean' && (!input.extra || policy.extraCopies > 0), 'checks.extra');
  const changes = list(input.traits, 'traits');
  const stages = index(policy.stages, 'stages', stage => stage.tag);
  requireValue(changes.every(tag => stages.has(tag)), 'checks.trait');
  const rolls = list(input.rolls, 'rolls');
  let count = 0;
  for (const group of list(input.groups, 'groups')) {
    fields(group, ['count','min','max'], 'group');
    integer(group.min, 'group.min');
    integer(group.max, 'group.max', group.min);
    const copies = input.extra ? policy.extraCopies + 1 : 1;
    count = integer(count + integer(group.count, 'group.count', 1) * copies, 'group.total');
    requireValue(count <= rolls.length, 'checks.roll-count');
  }
  requireValue(count === rolls.length, 'checks.roll-count');
  let offset = 0;
  const raw = [];
  for (const group of input.groups) {
    const n = group.count * (input.extra ? policy.extraCopies + 1 : 1);
    for (let i = 0; i < n; i++) {
      raw.push(expression('draw.request', [group.min,group.max], rolls.at(offset++)));
    }
  }
  const flat = total(list(input.flat, 'flat').map(atoms));
  let amount = Math.max(0, total([...raw, flat]));
  const applied = [];
  for (const s of stages.values()) {
    if (!changes.includes(s.tag)) continue;
    amount = expression('scale.floor', [amount, s.factor, s.by]);
    applied.push({tag:s.tag, amount});
  }
  if (policy.direction === 'require') {
    requireValue(amount > 0 && before >= amount, 'checks.funds');
  }
  const result = {event,unit,raw,flat,applied,amount,before,selected,outcome:'proposed'};
  let residual = amount;
  if (policy.intercept) {
    const current = retained(input.pool);
    const available = current ? current.remaining.atoms : 0;
    result.absorbed = Math.min(amount,available);
    residual -= result.absorbed;
    result.pool = available > amount ? {...current,remaining:measure(available - amount)} : null;
    result.removed = current && !result.pool ? [current.effect.id] : [];
  } else requireValue(!Object.hasOwn(input,'pool'), 'checks.protection');
  result.after = policy.direction === 'increase' ? before + Math.min(limit - before, residual) :
    Math.max(0, before - residual);
  return result;
};
