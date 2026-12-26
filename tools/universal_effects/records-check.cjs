// Reviewed test suffix for the one verified, import-free CommonJS source.
// stdin holds JSON only. No filename or helper comes from the candidate.
;(() => {
  const assert = require('node:assert/strict');
  const {createHash} = require('node:crypto');
  const {contract, positive, negative} = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
  const open = module.exports;
  const result = {roundTrips:0, observedFacts:0, examples:[], refused:[], challenges:[]};
  const diagnostic = {
    'unknown-unit':'unknown unit', 'mixed-measure-list':'unit mismatch',
    'unsafe-atom-count':'invalid integer', 'negative-zero':'invalid integer',
    'exponent-count':'noncanonical encoding', 'unknown-message-type':'unknown type',
    'forged-event-status':'unknown enum', 'substituted-observer':'wrong observer',
    'different-head':'stale head', 'unwitnessed-message':'unavailable reference',
    'inactive-reference':'unavailable reference', 'concealed-list-member':'unavailable reference',
    'asserted-lifecycle':'unexpected field', 'duplicate-nested-key':'noncanonical encoding',
    'noncanonical-order':'noncanonical encoding'
  };
  const canonical = x => Array.isArray(x) ? x.map(canonical) :
    x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map(k => [k, canonical(x[k])])) : x;
  function frozen(x) {
    if (!x || typeof x !== 'object') return;
    assert(Object.isFrozen(x));
    Object.values(x).forEach(frozen);
  }
  function refuse(title, test, reason, scope, group) {
    assert.throws(test, error => {
      assert(error instanceof TypeError && error.message.endsWith(reason), title + ' ' + error.message);
      for (const e of scope.entities) assert(!error.message.includes(e.id));
      group.push({name:title, reason:error.message});
      return true;
    });
  }
  assert.equal(positive.length, 2);
  const codecs = positive.map(({scope}) => open(contract, scope));
  for (const [index, {scope, records:rows, name}] of positive.entries()) {
    const api = codecs[index], digest = createHash('sha256');
    const get = (type, id) => rows.find(r => r.type === type && r.body.id === id).body;
    for (const r of rows) {
      const expected = JSON.stringify(canonical(r));
      const text = api.encode(r), copy = api.decode(text);
      assert.equal(text, expected);
      assert.deepEqual(copy, r);
      assert.equal(api.encode(copy), text);
      frozen(copy);
      digest.update(text + '\n');
      result.roundTrips++;
      if (r.type === 'Fact') {
        const f = copy.body, q = get('Query', f.query), w = get('Witness', f.witness);
        assert.deepEqual(api.answer(q, w, f), f.answer);
        result.observedFacts++;
      }
    }
    const projection = rows.find(r => r.type === 'Projection');
    const event = rows.find(r => r.type === 'Event');
    const hidden = scope.entities.find(e => !e.visible).id;
    refuse(name + ' hidden source', () => api.encode({...event, body:{...event.body, source:hidden}}),
      'unavailable reference', scope, result.challenges);
    refuse(name + ' cross-origin view', () => codecs[1-index].encode(projection),
      'stale head', scope, result.challenges);
    const q = rows.find(r => r.type === 'Query').body;
    const w = rows.find(r => r.type === 'Witness').body;
    const f = rows.find(r => r.type === 'Fact').body;
    refuse(name + ' swapped witness', () => api.answer(q, w, {...f, witness:'unbound.witness'}),
      'unavailable evidence', scope, result.challenges);
    assert.deepEqual(api.answer(q, w, {...f, answer:{kind:'unknown',reason:'missing.sample'}}),
      {kind:'unknown',reason:'missing.sample'});
    result.examples.push({name, records:rows.length, digest:digest.digest('hex')});
  }
  const api = open(contract, negative.scope);
  assert.deepEqual(negative.cases.map(c => c.name).sort(), Object.keys(diagnostic).sort());
  for (const c of negative.cases) {
    refuse(c.name, () => c.wire === undefined ? api.encode(c.message) : api.decode(c.wire),
      diagnostic[c.name], negative.scope, result.refused);
  }
  process.stdout.write(JSON.stringify(result));
})();
