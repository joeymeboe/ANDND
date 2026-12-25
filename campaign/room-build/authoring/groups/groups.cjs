'use strict';
const {validate} = require('../schema/indicators.cjs');
const {front} = require('../../placement/coordinates.cjs');

function freeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const v of Object.values(value)) freeze(v);
    Object.freeze(value);
  }
  return value;
}

// Declarative dependencies for catalog generation. No class represents a
// particular mesh. Only the actual chosen variant can certify usable support.
const definitions = freeze({
  version:1,
  presets:{
    'house-warm': {finish:'dark-oak',wear:'polished-edges',clutter:'set',light:'amber'},
    'house-quiet':{finish:'smoked-oak',wear:'scuffed',clutter:'single',light:'dim'},
    'house-cold': {finish:'grey-oak',wear:'dusty',clutter:'bare',light:'unlit'}
  },
  templates:{
    dining:   {parent:'table', seats:['east','west'], surface:['pitcher','taper'], wallArt:false},
    tabletop: {parent:'table', seats:[], surface:['pitcher','taper'], wallArt:false},
    fireplace:{parent:'hearth',seats:[], surface:['taper'], wallArt:true}
  },
  parts:{
    chair:    {kind:'chair',support:'floor',relation:'seat'},
    pitcher:  {kind:'pitcher',support:'top',relation:'on'},
    taper:    {kind:'taper',support:'top',relation:'on'},
    art:      {kind:'wall-art',support:'wall',relation:'above'}
  }
});
const {presets,templates,parts} = definitions;
function check(ok,code) {
  if (!ok) throw Object.assign(new TypeError('Room group v1 '+code),{code});
}
function record(row,required,optional=[]) {
  check(row && Object.getPrototypeOf(row) === Object.prototype &&
    required.every(k=>Object.hasOwn(row,k)) &&
    Object.keys(row).every(k=>required.includes(k) || optional.includes(k)), 'shape');
}
function subset(xs,options) {
  check(Array.isArray(xs) && new Set(xs).size === xs.length &&
    Array.from(xs).every(k=>options.includes(k)), 'roles');
  return [...xs].sort();
}
const compare = (a,b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
const ownKey = (dict,k) => typeof k === 'string' && Object.hasOwn(dict,k);

function expand(file,context,recipe) {
  // Check the base before expansion so generated IDs cannot supply a missing
  // action marker. The second validation detects every cross-group collision.
  const base = validate(file,context);
  record(recipe,['version','room','style','groups']);
  check(recipe.version === 1 && recipe.room === base.room && Array.isArray(recipe.groups),'recipe');
  check(ownKey(presets,recipe.style),'style');
  const style = {id:recipe.style,...presets[recipe.style]};
  const byID = new Map(base.objects.map(m=>[m.id,m]));
  const used = new Set(), ids = new Set(byID.keys()), objects = [...base.objects];
  const groups = [], relations = [], omissions = [], emptyTops = [];

  for (const group of recipe.groups) {
    record(group,['parent','template'],['surface','seats','art','required']);
    const p = byID.get(group.parent);
    check(p && !used.has(p.id),'parent');
    used.add(p.id);
    check(ownKey(templates,group.template),'template');
    const spec = templates[group.template];
    check(p.kind === spec.parent && p.support === 'floor' && (!spec.wallArt || p.wall),'anchor');
    check((!Object.hasOwn(group,'seats') || group.template === 'dining') &&
      (!Object.hasOwn(group,'art') || (spec.wallArt && typeof group.art === 'boolean')), 'options');
    const seats = subset(Object.hasOwn(group,'seats') ? group.seats : spec.seats,front);
    const explicit = Object.hasOwn(group,'surface');
    const occupied = base.objects.some(m=>m.support?.parent === p.id);
    // An authored attachment takes precedence over every clutter default.
    // An author cannot both prescribe the whole surface and supply competing
    // individual attachments, even when the requested surface is empty.
    check(!(occupied && explicit),'surface-conflict');
    const surface = explicit ? subset(group.surface,spec.surface) :
      occupied || style.clutter === 'bare' ? [] :
      style.clutter === 'single' ? ['taper'] : spec.surface;
    if (explicit && !surface.length) emptyTops.push(p.id);
    const requests = seats.map(side=>({part:'chair',role:'chair-'+side,side}));
    for (const part of surface) requests.push({part,role:part});
    if (group.art ?? spec.wallArt) requests.push({part:'art',role:'art'});
    const required = Object.hasOwn(group,'required') ?
      subset(group.required, requests.map(x=>x.role)) : [];
    check(p.required || !required.length,'optional-parent');
    const children = [];
    for (const {part,role,side} of requests) {
      const {kind,support,relation} = parts[part], id = p.id+'-'+role;
      check(id.length<=96 && !ids.has(id),'collision');
      ids.add(id);
      const must = required.includes(role);
      const top = support === 'top';
      const available = (k,s) => context.types.find(t=>t.kind===k && t.support===s);
      const reason = !available(kind,support) ? 'missing-type' :
        top && !available(p.kind,p.support).top ? 'missing-top' : null;
      if (reason) {
        check(!must,reason);
        omissions.push({id,parent:p.id,kind,reason});
        continue;
      }
      const wall = support === 'wall';
      const child = {
        id,kind,region:[...p.region],...(wall ? {wall:p.wall} : {}),
        facing:side ? front[(front.indexOf(side)+2)%4] : wall ? 'inward' : 'any',
        support:top ? {parent:p.id,surface:'top'} : support,
        clearance:side ? 'front' : 'none',required:must,source:p.source,
        certainty:'artistic',action:null,visibility:p.visibility
      };
      children.push(id);
      relations.push({id,parent:p.id,role,relation,...(side ? {side} : {})});
      objects.push(child);
    }
    groups.push({id:p.id,template:group.template,children:children.sort()});
  }

  const result = validate({...base,objects},context);
  // These are requests for visual anchors only. Filter with their owning
  // visible object before evaluating light, shadows, bounds or cache keys.
  const lights = style.light === 'unlit' ? [] : result.objects
    .filter(m=>m.kind==='taper' || m.kind==='hearth')
    .map(m=>({id:m.id,anchor:m.kind==='taper' ? 'wick' : 'firebox',tone:style.light}));
  return freeze({version:1,style,file:result,groups:groups.sort(compare),
    relations:relations.sort(compare),lights,emptyTops:emptyTops.sort(),omissions:omissions.sort(compare)});
}
module.exports = Object.freeze({definitions,expand});
