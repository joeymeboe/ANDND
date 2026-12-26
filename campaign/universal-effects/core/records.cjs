'use strict';

// Pure data boundary. Only the integrating host supplies the reviewed schema
// and the authenticated observer's scope. Neither is read from a message.
const idPattern = /^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)+$/;
const hashPattern = /^[a-f0-9]{64}$/;
const own = Object.getOwnPropertyDescriptor;

function demand(ok, path, reason) {
  // Paths here are schema names and indices. Never include rejected values.
  if (!ok) throw new TypeError(path + ' ' + reason);
}

function fields(item, path) {
  demand(item !== null && typeof item === 'object' && !Array.isArray(item)
    && Object.getPrototypeOf(item) === Object.getPrototypeOf({})
    && Object.getOwnPropertySymbols(item).length === 0, path, 'expected record');
  const result = new Map();
  for (const key of Object.getOwnPropertyNames(item)) {
    const field = own(item, key);
    demand(field.enumerable && Object.hasOwn(field, 'value'), path, 'expected data field');
    result.set(key, field.value);
  }
  return result;
}

function sequence(items, path, read) {
  demand(Array.isArray(items) && Object.getPrototypeOf(items) === Object.getPrototypeOf([])
    && Object.getOwnPropertyNames(items).length === items.length + 1
    && !Object.getOwnPropertySymbols(items).length, path, 'expected dense array');
  const output = [];
  for (let i = 0; i < items.length; i++) {
    const field = own(items, String(i));
    demand(field?.enumerable && Object.hasOwn(field, 'value'), path, 'expected data element');
    output.push(read(field.value, path + '[' + i + ']'));
  }
  return Object.freeze(output);
}

function unique(table, key, value, path) {
  demand(!table.has(key), path, 'duplicate identity');
  table.set(key, value);
}

function records(contract, scope) {
  demand(contract?.v === 1, 'contract', 'unsupported schema');
  // Detach the reviewed type descriptions from the producer's object.
  const schema = JSON.parse(JSON.stringify(contract));
  const shapes = new Map(Object.entries(schema.records));
  const variants = new Map(Object.entries(schema.variants).map(([type, cases]) =>
    [type, new Map(Object.entries(cases))]));
  const enums = new Map(Object.entries(schema.enums));
  const units = new Map(), entities = new Map(), families = new Set();
  const visible = new Map(), elementSorts = new Map();
  const inputs = fields(scope, 'scope');
  const {origin, observer, at, visible:exposed} = shape(inputs,
    {origin:'Id', observer:'Id', at:'Hash', units:'[Unit]', entities:'[Entity]',
      visible:'[Id]', sorts:'?[Element]'}, 'scope', true);

  function reference(id, path, family) {
    const entity = entities.get(id);
    demand(entity?.active && entity.visible && entity.origin === origin
      && (family === undefined || family === entity.family), path, 'unavailable reference');
  }

  function shape(input, spec, path, initializing = false) {
    const pairs = [];
    for (const key of Object.keys(spec).sort()) {
      const field = own(spec, key).value;
      const here = path + '.' + key;
      if (field.startsWith('?') && !input.has(key)) continue;
      demand(input.has(key), here, 'missing field');
      pairs.push([key, read(field.replace(/^\?/, ''), input.get(key), here, initializing)]);
    }
    demand(input.size === pairs.length, path, 'unexpected field');
    return Object.freeze(Object.fromEntries(pairs));
  }

  function sortMatches(value, sort, path) {
    demand(value.kind === sort.shape, path, 'different value kind');
    if (value.kind === 'measure') demand(value.value.unit === sort.domain, path, 'unit mismatch');
    if (value.kind === 'ref') reference(value.id, path, sort.domain);
    if (value.kind === 'list') {
      const expected = elementSorts.get(sort.domain);
      demand(expected && value.element.shape === expected.shape
        && value.element.domain === expected.domain, path, 'different element sort');
    }
  }

  function validateSort(sort, path) {
    const valid = (sort.shape === 'flag' && sort.domain === 'type.boolean')
      || (sort.shape === 'ref' && families.has(sort.domain))
      || (sort.shape === 'measure' && units.has(sort.domain))
      || (sort.shape === 'list' && elementSorts.has(sort.domain));
    demand(valid, path, 'unknown sort domain');
  }

  function semantics(type, row, path) {
    if (type === 'Unit') {
      const source = units.get(row.id);
      demand(source && row.perWhole === source.perWhole && row.dimension === source.dimension,
        path, 'unknown or changed unit');
    }
    if (type === 'Measure') demand(units.has(row.unit), path + '.unit', 'unknown unit');
    if (type === 'Sort') validateSort(row, path);
    if (type === 'Value' && row.kind === 'ref') reference(row.id, path + '.id');
    if (type === 'Value' && row.kind === 'list') {
      row.values.forEach((value, i) => sortMatches(value, row.element, path + '.values[' + i + ']'));
    }
    if (type === 'Term' && row.kind === 'literal') sortMatches(row.value, row.sort, path + '.value');
    if (Object.hasOwn(row, 'at')) demand(row.at === at, path + '.at', 'stale head');
    if (Object.hasOwn(row, 'origin')) demand(row.origin === origin, path + '.origin', 'wrong origin');
    if (Object.hasOwn(row, 'observer')) {
      demand(row.observer === observer, path + '.observer', 'wrong observer');
    }
    if (type === 'Head') demand(row.digest === at, path + '.digest', 'stale head');
    if (type === 'Offer') demand(row.expiresAt === at, path + '.expiresAt', 'stale offer');
    if (row.actor) reference(row.actor, path + '.actor');
    if (row.payer) reference(row.payer, path + '.payer');
    if (row.holder) reference(row.holder, path + '.holder');
    if (row.responder) reference(row.responder, path + '.responder');
    if (row.subject && type !== 'Proposal') reference(row.subject, path + '.subject');
    if (row.targets) row.targets.forEach((id, i) => reference(id, path + '.targets[' + i + ']'));
    if (type === 'Projection') {
      for (const ids of [row.effects, row.events, row.messages, row.offers]) {
        demand(new Set(ids).size === ids.length, path, 'duplicate projection');
        for (const id of ids) demand(visible.has(id), path, 'unavailable reference');
      }
    }
    return row;
  }

  function read(type, value, path, initializing = false) {
    if (type.startsWith('[')) {
      return sequence(value, path, (x, here) => read(type.slice(1, -1), x, here, initializing));
    }
    if (type === 'Int' || type === 'Nat' || type === 'Pos') {
      demand(Number.isSafeInteger(value) && !Object.is(value, -0)
        && (type === 'Int' || value >= (type === 'Pos' ? 1 : 0)), path, 'invalid integer');
      return value;
    }
    if (type === 'Id' || type === 'Hash') {
      demand(typeof value === 'string' && (type === 'Id' ? idPattern : hashPattern).test(value),
        path, 'invalid ' + type);
      if (!initializing && type === 'Id' && entities.has(value)) reference(value, path);
      return value;
    }
    if (type === 'Bool') {
      demand(typeof value === 'boolean', path, 'expected boolean');
      return value;
    }
    if (enums.has(type)) {
      demand(enums.get(type).includes(value), path, 'unknown enum');
      return value;
    }
    const input = fields(value, path);
    let spec = shapes.get(type);
    if (initializing && type === 'Entity') {
      spec = {id:'Id', family:'Id', origin:'Id', active:'Bool', visible:'Bool'};
    }
    if (initializing && type === 'Element') spec = {id:'Id', sort:'Sort'};
    if (variants.has(type)) {
      const arm = variants.get(type).get(input.get('kind'));
      demand(arm, path + '.kind', 'unknown variant');
      // The discriminator is validated by that exact lookup.
      const kind = input.get('kind');
      input.delete('kind');
      const body = shape(input, arm, path);
      const pairs = new Map(Object.entries(body));
      pairs.set('kind', kind);
      const sorted = [...pairs.keys()].sort().map(key => [key, pairs.get(key)]);
      return semantics(type, Object.freeze(Object.fromEntries(sorted)), path);
    }
    demand(spec, path, 'unknown type');
    const row = shape(input, spec, path, initializing);
    if (!initializing) return semantics(type, row, path);
    if (type === 'Unit') unique(units, row.id, row, path);
    if (type === 'Entity') {
      unique(entities, row.id, row, path);
      if (row.active && row.visible) families.add(row.family);
    }
    if (type === 'Element') unique(elementSorts, row.id, row.sort, path);
    return row;
  }

  for (const e of entities.values()) demand(e.origin === origin, 'scope.entities', 'wrong origin');
  reference(observer, 'scope.observer');
  for (const [name, sort] of elementSorts) {
    validateSort(sort, 'scope.sorts');
    const seen = new Set([name]);
    let part = sort;
    while (part?.shape === 'list') {
      demand(!seen.has(part.domain), 'scope.sorts', 'cyclic element sort');
      seen.add(part.domain);
      part = elementSorts.get(part.domain);
    }
  }
  for (const id of exposed) {
    demand(!entities.has(id), 'scope.visible', 'entity in projection manifest');
    unique(visible, id, true, 'scope.visible');
  }
  function validate(message) {
    const envelope = fields(message, 'message');
    demand(envelope.size === 3 && envelope.get('v') === 1, 'message', 'unexpected fields or version');
    const type = envelope.get('type');
    demand(shapes.has(type) || variants.has(type), 'message.type', 'unknown type');
    const body = read(type, envelope.get('body'), type);
    return Object.freeze({body, type, v:1});
  }
  function encode(message) {
    return JSON.stringify(validate(message));
  }
  function decode(wire) {
    demand(typeof wire === 'string', 'message', 'expected canonical text');
    let message;
    try { message = JSON.parse(wire); }
    catch { throw new TypeError('message invalid JSON'); }
    const copy = validate(message);
    demand(JSON.stringify(copy) === wire, 'message', 'noncanonical encoding');
    return copy;
  }
  // Join already authorized query evidence. This checks links and value
  // types only. Proof verification remains with the originating authority.
  function answer(query, witness, fact) {
    const q = read('Query', query, 'Query');
    const w = read('Witness', witness, 'Witness');
    const f = read('Fact', fact, 'Fact');
    demand(f.query === q.id && f.witness === w.id && w.visibility !== 'internal',
      'Fact', 'unavailable evidence');
    if (f.answer.kind === 'known') sortMatches(f.answer.value, q.sort, 'Fact.answer');
    return f.answer;
  }
  return Object.freeze({encode, decode, answer});
}

module.exports = records;
