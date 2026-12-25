'use strict';
// Offline authoring contract. The caller supplies reviewed room-scoped
// references independently of the indicator file. No placement or grants.
const {unitsPerSquare, front} = require('../../placement/coordinates.cjs');
const {footprint} = require('./footprint.cjs');

const fields = ['id','kind','region','facing','support','clearance','required',
  'source','certainty','action','visibility'];
const supports = ['floor','wall','ceiling','top'];
const token = x => typeof x === 'string' && x.length <= 96 &&
  /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(x) && x !== 'constructor';
const plain = x => x && typeof x === 'object' &&
  [Object.prototype, null].includes(Object.getPrototypeOf(x));
function check(ok, code, path) {
  if (!ok) {
    // Never echo unknown keys, supplied values or underlying private IDs.
    const error = new TypeError('Indicator v1 ' + code + ' at ' + path);
    throw Object.assign(error, {code,path});
  }
}
function shape(x, keys, path, optional=[]) {
  check(plain(x), 'record', path);
  for (const key of keys) check(Object.hasOwn(x,key), 'missing', path+'.'+key);
  for (const key of Reflect.ownKeys(x)) {
    check(keys.includes(key) || optional.includes(key), 'extra', path);
    const field = Object.getOwnPropertyDescriptor(x,key);
    check(field.enumerable && Object.hasOwn(field,'value'), 'record', path);
  }
}
function list(xs, path) {
  check(Array.isArray(xs) && Reflect.ownKeys(xs).length === xs.length+1 &&
    Array.from(xs.keys()).every(i => Object.hasOwn(xs,i)), 'list', path);
}
function typesFromCatalog(catalog) {
  check(catalog?.version === 1 && catalog.units === 'half-foot' &&
    catalog.unitsPerSquare === unitsPerSquare && Array.isArray(catalog.models),
    'catalog', 'context.catalog');
  // Collapse variants by support type. A usable top on one variant does
  // not certify every variant. The solver must choose a capable variant.
  const byType = new Map();
  for (const m of catalog.models) {
    check(token(m?.kind) && supports.includes(m.support) && Array.isArray(m.surfaces),
      'catalog', 'context.catalog');
    const key = m.kind+':'+m.support;
    const top = m.surfaces.some(s => s?.id === 'top' && Array.isArray(s.size) &&
      s.size.length === 2 && Array.from(s.size).every(n => Number.isFinite(n) && n > 0));
    byType.set(key, {kind:m.kind, support:m.support, top:top || byType.get(key)?.top === true});
  }
  return [...byType.values()];
}

function policy(context) {
  check(plain(context) && token(context.room), 'room', 'context.room');
  const {reference,outline,types,sources,actions} = context;
  const region = footprint(reference,outline,check);
  list(types, 'context.types');
  const kinds = new Map();
  for (const t of types) {
    check(token(t?.kind) && supports.includes(t.support) && typeof t.top === 'boolean',
      'type', 'context.types');
    if (!kinds.has(t.kind)) kinds.set(t.kind, new Map());
    const variants = kinds.get(t.kind);
    check(!variants.has(t.support), 'type', 'context.types');
    variants.set(t.support, t);
  }
  list(sources, 'context.sources');
  check(sources.every(token) && new Set(sources).size === sources.length, 'source', 'context.sources');
  list(actions, 'context.actions');
  const bindings = new Map(), used = new Set();
  for (const a of actions) {
    check(token(a?.id) && kinds.has(a.kind) && token(a.action) && !used.has(a.action) &&
      !bindings.has(a.id) && (a.wall === undefined || front.includes(a.wall)),
      'binding', 'context.actions');
    bindings.set(a.id, a);
    used.add(a.action);
  }
  return {region,kinds,bindings};
}

function validate(file, context) {
  const {region,kinds,bindings} = policy(context);
  shape(file, ['version','room','units','objects'], '$');
  check(file.version === 1, 'version', '$.version');
  check(file.room === context.room, 'room', '$.room');
  check(file.units === 'half-foot', 'units', '$.units');
  list(file.objects,'$.objects');
  const nodes = new Map();
  for (const [i,m] of file.objects.entries()) {
    const path = '$.objects['+i+']';
    shape(m, fields, path, ['wall']);
    check(token(m.id), 'id', path+'.id');
    check(!nodes.has(m.id), 'duplicate', path+'.id');
    check(kinds.has(m.kind), 'kind', path+'.kind');
    check(['inward','any',...front].includes(m.facing), 'facing', path+'.facing');
    check(['front','around','none'].includes(m.clearance), 'clearance', path+'.clearance');
    check(typeof m.required === 'boolean', 'required', path+'.required');
    check(context.sources.includes(m.source), 'source', path+'.source');
    check(['measured','reviewed','artistic'].includes(m.certainty), 'certainty', path+'.certainty');
    check(['when-visible','when-revealed'].includes(m.visibility), 'visibility', path+'.visibility');
    const mounted = Object.hasOwn(m,'wall');
    check(!mounted || front.includes(m.wall), 'wall', path+'.wall');
    const shelf = plain(m.support);
    if (shelf) {
      shape(m.support,['parent','surface'],path+'.support');
      check(token(m.support.parent) && m.support.surface === 'top','attachment',path+'.support');
    } else {
      check(['floor','wall','ceiling'].includes(m.support), 'support', path+'.support');
    }
    const type = kinds.get(m.kind).get(shelf ? 'top' : m.support);
    check(type && (m.support !== 'wall' || mounted) && (!mounted || !shelf),
      'support', path+'.support');
    list(m.region, path+'.region');
    region(m.region,m.wall,path);
    const binding = bindings.get(m.id);
    if (binding) {
      check(m.kind === binding.kind && m.action === binding.action && binding.wall === m.wall &&
        m.required && m.certainty !== 'artistic', 'binding', path+'.action');
    } else {
      check(m.action === null, 'action', path+'.action');
    }
    nodes.set(m.id, {m,type,path});
  }
  for (const id of bindings.keys())
    check(nodes.has(id), 'missing-binding', '$.objects');
  // Dependencies can appear in either order. Resolve them by marker ID.
  const resolved = new Set();
  for (const node of nodes.values()) {
    const chain = new Set();
    let current = node;
    while (!resolved.has(current)) {
      const {m,path} = current;
      check(!chain.has(current), 'cycle', path+'.support');
      chain.add(current);
      if (typeof m.support === 'string') break;
      const parent = nodes.get(m.support.parent);
      check(parent, 'parent', path+'.support.parent');
      check(parent.type.top, 'surface', path+'.support');
      check(!m.required || parent.m.required, 'optional-parent', path+'.required');
      check(m.visibility === 'when-revealed' || parent.m.visibility === 'when-visible',
        'parent-visibility', path+'.visibility');
      const [x,y,w,d] = m.region, [a,b,c,e] = parent.m.region;
      check(x < a+c && a < x+w && y < b+e && b < y+d, 'separated', path+'.region');
      current = parent;
    }
    for (const item of chain) resolved.add(item);
  }
  const objects = [...nodes.keys()].sort().map(id => {
    const m = nodes.get(id).m;
    return Object.freeze({...m,region:Object.freeze([...m.region]),
      support:typeof m.support === 'string' ? m.support : Object.freeze({...m.support})});
  });
  return Object.freeze({version:1,room:file.room,units:file.units,objects:Object.freeze(objects)});
}

module.exports = Object.freeze({version:1,validate,typesFromCatalog});
