'use strict';
const {requireValue,fields,identity,integer,list,index,typed,ordered} = require('./inputs.cjs');

// The host, never the content packet, chooses the accepted grammar, signatures
// and source records. Array order matters except for definitions and requires.
module.exports = function(records, input, host) {
  const fingerprint = data => host.digestText(JSON.stringify(ordered(data)));
  fields(input, ['id','v','pins','definitions'], 'pack');
  identity(input.id, 'pack');
  requireValue(input.v === 1, 'pack.v');
  const reg = host.registry;
  const rules = host.rules(records, reg.package);
  fields(input.pins, ['rules','registry','source'], 'pack.pins');
  requireValue(input.pins.rules === fingerprint(reg.package), 'pack.pins.rules');
  requireValue(input.pins.registry === fingerprint(reg.catalog), 'pack.pins.registry');
  requireValue(input.pins.source === fingerprint(reg.sources), 'pack.pins.source');
  const catalog = reg.catalog;
  const pack = index(catalog.packs, 'packs').get(input.id);
  requireValue(pack && pack.v === input.v, 'pack.id.unknown');
  const sources = index(reg.sources, 'sources');
  const resources = index(rules.resources, 'resources');
  const facts = index(reg.package.rules.facts, 'facts');
  const choices = index(catalog.choices, 'choices');
  const reads = index(catalog.reads, 'reads');
  const expressions = index(catalog.expressions, 'expressions');
  const actions = index(catalog.actions, 'actions');
  const boolean = {shape:'flag',domain:'type.boolean'};
  const match = (a,b) => a.shape === b.shape && a.domain === b.domain;
  const get = (table,id,path) => {
    requireValue(table.has(id), path + '.unknown');
    return table.get(id);
  };
  const signatures = (sorts, expected, path) => {
    requireValue(sorts.length === expected.length, path + '.arity');
    sorts.forEach((sort,n) => requireValue(match(sort,expected.at(n)), path + '.' + n + '.type'));
  };
  const deps = new Set();
  function dependency(id) {
    deps.add(id);
    return id;
  }
  function compile(raw, position) {
    const path = 'definitions.' + position;
    let def;
    try { def = typed(records, 'Definition', raw); }
    catch (e) { throw new TypeError(path + '.' + e.message); }
    const src = get(sources,def.clause,path+'.clause');
    requireValue(src.definition === def.id && src.revision === def.revision, path+'.revision');
    dependency(def.clause);
    for (const [id, allowed, field] of [
      [def.trigger,catalog.triggers,'trigger'], [def.grantType,catalog.grants,'grantType'],
      [def.conflict,catalog.conflicts,'conflict'], [def.expiry,catalog.expiries,'expiry']
    ]) {
      requireValue(allowed.includes(id), path+'.'+field+'.unknown');
      dependency(id);
    }
    const needed = new Set();
    function need(id) {
      requireValue(catalog.capabilities.includes(id), path+'.requires.unknown');
      needed.add(id);
    }
    const nodes = new Map();
    function sortOf(id, suffix) { return get(nodes,id,path+'.'+suffix).sort; }
    function condition(id, suffix) {
      requireValue(match(sortOf(id,suffix),boolean), path+'.'+suffix+'.flag');
    }
    for (const [n,node] of def.nodes.entries()) {
      const sub = 'nodes.'+n;
      const at = path+'.'+sub;
      requireValue(!nodes.has(node.id), at+'.id.duplicate');
      if (node.sort.shape === 'measure') {
        requireValue(reg.package.rules.units.includes(node.sort.domain), at+'.unit');
      }
      if (node.kind === 'read') {
        const fact = get(facts,dependency(node.fact),at+'.fact');
        need(get(reads,node.fact,at+'.capability').capability);
        requireValue(match(fact.sort,node.sort), at+'.sort');
      }
      if (node.kind === 'pick') {
        requireValue(match(get(choices,dependency(node.option),at+'.option').sort,node.sort), at+'.sort');
      }
      if (node.kind === 'operation') {
        const spec = get(expressions,dependency(node.operation),at+'.operation');
        const operandSorts = node.inputs.map((id,i) => sortOf(id,sub+'.inputs.'+i));
        signatures(operandSorts,spec.inputs,at+'.inputs');
        requireValue(match(node.sort,spec.result), at+'.result');
      }
      nodes.set(node.id,node);
    }
    condition(def.predicate,'predicate');
    requireValue(sortOf(def.selector,'selector').shape === 'ref', path+'.selector.ref');
    index(def.prices,path+'.prices');
    for (const [i,price] of def.prices.entries()) {
      const sub = 'prices.'+i;
      const account = get(resources,dependency(price.resource),path+'.'+sub+'.resource');
      const sort = sortOf(price.quantity,sub+'.quantity');
      requireValue(sort.shape === 'measure' && sort.domain === account.unit, path+'.'+sub+'.unit');
      requireValue(catalog.milestones.includes(dependency(price.milestone)), path+'.'+sub+'.milestone');
      condition(price.condition,sub+'.condition');
    }
    for (const [i,change] of def.changes.entries()) {
      const sub = 'changes.'+i;
      const spec = get(actions,dependency(change.operation),path+'.'+sub+'.operation');
      requireValue(spec.authority === change.authority, path+'.'+sub+'.authority');
      need(spec.capability);
      requireValue(match(sortOf(change.subject,sub+'.subject'),spec.subject), path+'.'+sub+'.subject.type');
      const ids = new Map(Object.entries(change)).get('arguments');
      signatures(ids.map((id,j) => sortOf(id,sub+'.args.'+j)),spec.inputs,path+'.'+sub+'.args');
      condition(change.condition,sub+'.condition');
    }
    requireValue(new Set(def.requires).size === def.requires.length &&
      def.requires.length === needed.size && def.requires.every(id => needed.has(id)), path+'.requires');
    for (const cap of needed) dependency(cap);
    const normalized = {...def,requires:[...needed].sort()};
    requireValue(src.body === fingerprint(normalized), path+'.source');
    return normalized;
  }
  const defs = list(input.definitions,'definitions').map(compile);
  requireValue(defs.length > 0, 'definitions.empty');
  const identified = index(defs,'definitions');
  requireValue(pack.members.length === identified.size && new Set(pack.members).size === identified.size &&
    pack.members.every(id => identified.has(id)), 'pack.members');
  const artifact = ordered({id:input.id,v:input.v,pins:input.pins,
    definitions:[...identified.keys()].sort().map(key => identified.get(key))});
  const manifest = {v:1,pack:input.id,output:fingerprint(artifact),rules:rules.id,
    terms:defs.reduce((n,d) => integer(n+d.nodes.length,'terms'),0),bindings:[...deps].sort()};
  return {artifact,manifest};
};
