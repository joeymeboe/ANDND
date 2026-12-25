'use strict';
// Order grants, discipline activation and actual spellcasting use different
// authorities. A spell reference is a dependency, never a learned spell.
const {check,name,object,plain,unique,strings}=require('../validate.cjs');
const {library}=require('../spells.cjs');
const spells=require('../../spell-build/bind.cjs');
const ua=require('./ua-powers/index.cjs');
const extra=require('./expansion/index.cjs');
const core=require('./ua-class/index.cjs');
const families=['avatar','awakened','immortal','nomad','wu-jen'];
const limits=[2,2,3,3,5];
const ids=new Map(),orderById=new Map(),sources=new Map(),tiers=[],links=[];
const holds=x=>x?.holds??[];
const key=x=>name(x)&&/^[a-z0-9]+(-[a-z0-9]+)*$/.test(x);
function add(id,value,source){
  check(key(id)&&!ids.has(id),'duplicate or invalid Mystic power '+id);
  ids.set(id,value);
  sources.set(id,source);
}
function link(owner,def){
  for(const id of def.spellIds??[]){
    const spell=library.lookup(id);
    const route=spell?.id===id?spells.describe(spell):null;
    links.push({owner,id,edition:library.edition,route:route?.route??'missing',
      adapter:route?.adapter??null,grant:false});
  }
}
function validateMode(parent,mode,kind){
  check(key(mode.id)&&strings(holds(mode)),'bad mode '+parent.id);
  const costs=mode.costs;
  check(unique(costs)&&costs.every(n=>Number.isInteger(n)&&n>=0&&n<=5),'price table '+parent.id+'/'+mode.id);
  check(costs.length||mode.excluded||holds(mode).length||mode.minimumPsi>5,'unexplained price gap '+mode.id);
  const levels=limits.map((limit,i)=>i+1>=(mode.minLevel??1)?costs.filter(x=>x<=limit):[]);
  tiers.push({kind,power:parent.id,mode:kind==='talent'?null:mode.id,costs,levels,
    timing:mode.timing??null,concentration:mode.concentration??null,
    holds:holds(mode),excluded:mode.excluded??null});
  link(parent.id+'/'+mode.id,mode);
}
for(const [reader,counts,expected] of [[ua,[8,9,10,5,8],12],[extra,[6,6,6,6,7],null]]){
  const {disciplines,talents,source}=reader;
  plain({disciplines,talents,source});
  if(expected!==null)check(talents.length===expected,'UA talents');
  check(disciplines.length===counts.reduce((a,b)=>a+b),'discipline count');
  for(const [i,f] of families.entries())
    check(disciplines.filter(d=>d.family===f).length===counts[i],'discipline family '+f);
  for(const t of talents){
    add(t.id,t,source);
    validateMode(t,t,'talent');
    check(t.costs.length===1&&t.costs[0]===0,'paid talent '+t.id);
  }
  for(const d of disciplines){
    add(d.id,d,source);
    check(Array.isArray(d.modes)&&unique(d.modes.map(m=>m.id))&&
      (object(d.focus)||holds(d).length>0),'incomplete discipline '+d.id);
    link(d.id,d);
    if(d.focus)link(d.id+'/focus',d.focus);
    for(const m of d.modes)validateMode(d,m,'discipline');
  }
}
for(const o of [...core.orders,...extra.orders]){
  check(key(o.id)&&!orderById.has(o.id)&&strings(o.holds)&&
    (o.bonus===null||Number.isInteger(o.bonus)&&o.bonus>=0)&&
    (o.family===null||families.includes(o.family)),'invalid order '+o.id);
  orderById.set(o.id,o);
  for(const f of o.features)link(o.id+'/'+f.id,f);
  for(const id of o.fixed??[])check(ids.get(id)?.modes,'missing automatic discipline '+id);
}
const disciplines=[...ua.disciplines,...extra.disciplines],talents=[...ua.talents,...extra.talents];
function options(approved,known,order,level){
  const available=p=>approved.includes(sources.get(p.id).digest)&&level>=(p.minLevel??1)&&
    !known.includes(p.id)&&p.learnable!==false;
  return {
    talents:talents.filter(available).map(t=>t.id),
    disciplines:disciplines.filter(available).map(d=>d.id),
    bonus:disciplines.filter(d=>available(d)&&(!order.family||order.family===d.family)).map(d=>d.id),
    fixed:order.fixed??[]
  };
}
function preview(sheet,{id,mode=null,cost=0}){
  const def=ids.get(id),{level,learning,profile}=sheet;
  check(def&&Number.isInteger(level)&&level>=1&&level<=5,'unknown power or level');
  const discipline=!!def.modes;
  check((discipline?learning.disciplines:learning.talents).includes(id),'unlearned power');
  const focus=mode==='focus';
  const item=discipline?(focus?def.focus:def.modes.find(m=>m.id===mode)):mode===null?def:null;
  check(item&&level>=(item.minLevel??1),'unavailable mode');
  check(Number.isInteger(cost)&&cost>=0&&cost<=limits[level-1]&&
    (focus?cost===0:item.costs.includes(cost)),'unavailable psi cost');
  const fromBase=sources.get(id)===ua.source;
  const info=fromBase?ua.preview({id,mode,cost,level,intelligence:profile.scores.int}):ua.scale(item,cost,level);
  const dependencies=links.filter(l=>l.owner===id+'/'+(mode??id));
  const reasons=[...holds(item),...dependencies.filter(l=>['held','missing'].includes(l.route))
    .map(l=>'Unbound spell dependency '+l.id)];
  return structuredClone({id,mode,cost,kind:focus?'focus':discipline?'discipline':'talent',
    timing:focus?'bonus':item.timing??null,concentration:!focus&&item.concentration===true,
    requiresMode:item.requiresMode??null,requires:item.requires??[],info,dependencies,reasons});
}
module.exports={disciplines,talents,orderById,tiers,links,options,preview,limits};
