'use strict';

function check(ok, message) {
  if (!ok) throw new TypeError('values: ' + message);
}

function shape(row, required, optional = []) {
  check(row && typeof row === 'object' && !Array.isArray(row) &&
    required.every(k => Object.hasOwn(row, k)) &&
    Object.keys(row).every(k => required.includes(k) || optional.includes(k)), 'invalid input fields');
}

function same(a, b) {
  return a.shape === b.shape && a.domain === b.domain;
}

function exact(n) {
  check(Number.isSafeInteger(n), 'integer overflow');
  return n === 0 ? 0 : n;
}

// Divide an exact product without rounding the quotient first. Compare the
// distances to each neighbor so even twice the remainder need not fit.
function scale(value, numerator, denominator, policy) {
  check(denominator > 0, 'nonpositive denominator');
  const product = exact(value * numerator);
  const n = Math.abs(product), r = n % denominator;
  const whole = (n - r) / denominator;
  const up = policy === 'scale.even'
    ? r > denominator - r || (r === denominator - r && whole % 2 === 1)
    : r !== 0 && (product < 0 ? policy === 'scale.floor' : policy === 'scale.ceil');
  return exact((product < 0 ? -1 : 1) * (up ? whole + 1 : whole));
}

module.exports = function(records, input) {
  shape(input, ['mode', 'budget', 'nodes'], ['facts', 'picks', 'draws', 'samples']);
  const {mode, nodes, budget, facts = [], picks = [], draws = [], samples = []} = input;
  check(mode === 'preview' || mode === 'resolve', 'unknown mode');
  check([nodes, facts, picks, draws, samples].every(Array.isArray) && nodes.length, 'invalid lists');
  check(Number.isSafeInteger(budget) && budget >= nodes.length &&
    facts.length + picks.length + draws.length <= nodes.length && samples.length <= draws.length,
    'invalid work budget or evidence count');
  check(mode === 'resolve' || !samples.length, 'sample during preview');
  const checked = (type, body) => records.decode(records.encode({v:1, type, body})).body;
  const known = value => ({kind:'known', value});
  const unknown = reason => ({kind:'unknown', reason});
  const answers = new Map(), choices = new Map(), tickets = new Map(), issued = new Map();
  const requestIds = new Set(), sampleIds = new Set(), requests = [], used = [];
  function put(table, key, row) {
    check(!table.has(key), 'duplicate binding');
    table.set(key, row);
  }
  for (const row of facts) {
    shape(row, ['query', 'witness', 'fact']);
    const answer = records.answer(row.query, row.witness, row.fact);
    put(answers, row.query.fact, {sort:row.query.sort, answer});
  }
  for (const row of picks) {
    shape(row, ['option', 'value']);
    put(choices, row.option, row.value);
  }
  for (const row of draws) {
    shape(row, ['term', 'request', 'issuer'], mode === 'resolve' ? ['proof'] : []);
    for (const id of [row.request, row.issuer]) {
      check(typeof id === 'string' && /^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)+$/.test(id), 'invalid draw id');
    }
    check(!requestIds.has(row.request), 'duplicate draw request');
    requestIds.add(row.request);
    put(tickets, row.term, row);
  }
  for (const raw of samples) {
    const sample = checked('Sample', raw);
    check(!sampleIds.has(sample.id), 'duplicate sample');
    sampleIds.add(sample.id);
    put(issued, sample.request, sample);
  }

  function draw(node, low, high) {
    const ticket = tickets.get(node.id);
    check(ticket && low <= high, 'invalid draw request');
    tickets.delete(node.id);
    const {request, issuer} = ticket;
    const unit = node.sort.domain;
    if (mode === 'preview') {
      requests.push({request, issuer, unit, low, high});
      return unknown('draw.pending');
    }
    const sample = issued.get(request);
    check(sample && sample.issuer === issuer && sample.proof === ticket.proof, 'unmatched sample');
    const result = sample.result;
    check(result.kind === 'measure' && result.value.unit === unit &&
      low <= result.value.atoms && result.value.atoms <= high, 'sample outside domain');
    issued.delete(request);
    used.push(sample);
    return known(result);
  }

  function compute(node, args) {
    const {operation:op, sort} = node;
    const count = args.length, [a, b, c] = args;
    const measure = x => x.sort.shape === 'measure';
    const like = x => same(x.sort, sort);
    const pair = count === 2 && args.every(like);
    const comparison = ['compare.lt', 'compare.eq', 'compare.ge'].includes(op);
    const scaling = ['scale.floor', 'scale.ceil', 'scale.even'].includes(op);
    const selecting = op === 'select.highest' || op === 'select.lowest';
    if (selecting) {
      check(sort.shape === 'ref' && count % 2 === 0 &&
        args.every((x, i) => i % 2 ? measure(x) && same(x.sort, b.sort) : like(x)), 'selection types');
    } else if (comparison) {
      check(count === 2 && sort.shape === 'flag' && measure(a) && same(a.sort, b.sort), 'comparison types');
    } else if (scaling) {
      check(count === 3 && args.every(measure) && like(a) && same(b.sort, c.sort), 'scale types');
    } else {
      check(['math.add', 'math.subtract', 'math.sum', 'draw.request'].includes(op), 'unknown operation');
      check(sort.shape === 'measure' && (op === 'math.sum' ? args.every(like) : pair), 'measure types');
    }
    // Validate the signature even when evidence is unavailable.
    const missing = args.find(x => x.answer.kind !== 'known');
    if (missing) {
      if (op === 'draw.request') tickets.delete(node.id);
      return missing.answer;
    }
    const atoms = x => x.answer.value.value.atoms;
    const quantity = n => known({kind:'measure', value:{unit:sort.domain, atoms:exact(n)}});
    if (selecting) {
      let best;
      const ids = new Set();
      for (let i = 0; i < count; i += 2) {
        const ref = args.at(i).answer.value;
        const score = atoms(args.at(i + 1));
        check(!ids.has(ref.id), 'duplicate selection');
        ids.add(ref.id);
        if (!best || (score === best.score ? ref.id < best.ref.id :
          op === 'select.highest' ? score > best.score : score < best.score)) best = {ref, score};
      }
      return best ? known(best.ref) : {kind:'absent'};
    }
    if (comparison) return known({kind:'flag', value:op === 'compare.lt' ? atoms(a) < atoms(b) :
      op === 'compare.eq' ? atoms(a) === atoms(b) : atoms(a) >= atoms(b)});
    if (scaling) return quantity(scale(atoms(a), atoms(b), atoms(c), op));
    if (op === 'draw.request') return draw(node, atoms(a), atoms(b));
    if (op === 'math.subtract') return quantity(atoms(a) - atoms(b));
    return quantity(args.reduce((total, x) => exact(total + atoms(x)), 0));
  }

  const values = new Map(), referenced = new Set(), factKeys = new Set(), optionKeys = new Set();
  let remaining = budget - nodes.length, answer;
  for (const raw of nodes) {
    if (Array.isArray(raw?.inputs)) remaining -= raw.inputs.length;
    check(remaining >= 0, 'expression budget exceeded');
    const node = checked('Term', raw);
    const {id, sort} = node;
    check(!values.has(id), 'duplicate node');
    if (node.kind === 'literal') answer = known(node.value);
    else if (node.kind === 'read') {
      const entry = answers.get(node.fact);
      check(!entry || same(entry.sort, sort), 'fact type');
      if (entry) factKeys.add(node.fact);
      answer = entry ? entry.answer : unknown('fact.missing');
    } else if (node.kind === 'pick') {
      check(choices.has(node.option), 'unbound option');
      optionKeys.add(node.option);
      answer = known(checked('Term', {kind:'literal', id, sort, value:choices.get(node.option)}).value);
    } else {
      answer = compute(node, node.inputs.map(key => {
        check(values.has(key), 'expected earlier node');
        referenced.add(key);
        return values.get(key);
      }));
    }
    values.set(id, {sort, answer});
  }
  check(referenced.size === nodes.length - 1, 'unused node');
  check(factKeys.size === answers.size && optionKeys.size === choices.size &&
    !tickets.size && !issued.size, 'unused evidence');
  return {answer, requests, samples:used};
};
