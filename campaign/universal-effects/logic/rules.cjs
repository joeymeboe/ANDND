'use strict';

// One package per call. The caller supplies its scoped codec and policy inventory.
module.exports = function(records, input) {
  const names = new Set();
  function fail(reason) { throw new TypeError('rules.' + reason); }
  function fields(row, keys) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) fail('fields');
    const actual = Object.keys(row);
    if (actual.length !== keys.length || actual.some(key => !keys.includes(key))) fail('fields');
  }
  function declare(id) {
    if (typeof id !== 'string' || !/^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)+$/.test(id)) fail('id');
    if (names.has(id)) fail('collision');
    names.add(id);
  }
  function table(rows, keys, allowEmpty = false) {
    if (!Array.isArray(rows) || (!allowEmpty && !rows.length)) fail('declarations');
    const index = new Map();
    for (const row of rows) {
      fields(row, keys);
      declare(row.id);
      index.set(row.id, row);
    }
    return index;
  }
  function typed(type, body) {
    try { records.encode({v:1, type, body}); }
    catch { fail('record'); }
  }
  function knownUnits(ids) {
    if (!Array.isArray(ids) || !ids.length) fail('declarations');
    const units = new Set();
    for (const unit of ids) {
      if (units.has(unit)) fail('collision');
      typed('Measure', {unit, atoms:0});
      units.add(unit);
    }
    return units;
  }

  fields(input, ['policies','rules']);
  const r = input.rules;
  fields(r, ['v','id','records','units','facts','resources','windows','distributions','defaults']);
  if (r.v !== 1 || r.records !== 1) fail('compatibility');
  declare(r.id);
  const policies = table(input.policies, ['id','revision','spanUnits']);
  for (const p of policies.values()) {
    if (!Number.isSafeInteger(p.revision) || p.revision < 1) fail('compatibility');
    knownUnits(p.spanUnits);
  }
  // Unit definitions belong to the scoped vocabulary. A package may only import IDs.
  const units = knownUnits(r.units);
  for (const unit of units) declare(unit);
  const facts = table(r.facts, ['id','sort']);
  for (const fact of facts.values()) {
    typed('Sort', fact.sort);
    if (fact.sort.shape === 'measure' && !units.has(fact.sort.domain)) fail('unit');
  }
  const accounts = table(r.resources, ['id','fact'], true);
  const bound = new Set();
  const resources = [];
  for (const account of accounts.values()) {
    const fact = facts.get(account.fact);
    if (!fact || fact.sort.shape !== 'measure') fail('resource');
    if (bound.has(fact.id)) fail('collision');
    bound.add(fact.id);
    resources.push({id:account.id, fact:fact.id, unit:fact.sort.domain});
  }

  const windows = table(r.windows, ['id','span','policy','revision']);
  for (const w of windows.values()) {
    typed('Measure', w.span);
    if (!units.has(w.span.unit)) fail('unit');
    if (w.span.atoms <= 0) fail('span');
    const policy = policies.get(w.policy);
    if (!policy || policy.revision !== w.revision) fail('compatibility');
    if (!policy.spanUnits.includes(w.span.unit)) fail('span-unit');
  }
  const draws = table(r.distributions, ['id','kind','unit','min','max'], true);
  for (const d of draws.values()) {
    if (!units.has(d.unit)) fail('unit');
    typed('Measure', {unit:d.unit, atoms:d.min});
    typed('Measure', {unit:d.unit, atoms:d.max});
    if (d.kind !== 'uniform' || d.max < d.min || !Number.isSafeInteger(d.max - d.min + 1)) fail('distribution');
  }
  fields(r.defaults, ['timing','distribution']);
  const timing = windows.get(r.defaults.timing);
  const distribution = r.defaults.distribution === false ? false : draws.get(r.defaults.distribution);
  if (!timing || distribution === undefined) fail('defaults');
  return {
    v:1, id:r.id, resources,
    timing:{...timing, span:{...timing.span}},
    distribution:distribution === false ? false : {...distribution}
  };
};
