'use strict';
// Ordinary known lists, 2014. The host owns class, subclass, edition, available
// sources, earned levels and prior history. The player submits only one step.
// PHB pp. 53, 75, 90, 98, 100, 106, and 2014 errata for pp. 75 and 98.
const P=require('../game/spell-progression.js');
const Access=require('./spell-access.cjs');
const check=(ok,why)=>{if(!ok)throw Error('Known spells: '+why)};
const arcane={
  fighter:{path:'eldritch-knight',schools:['abjuration','evocation']},
  rogue:{path:'arcane-trickster',schools:['enchantment','illusion']}
};
const fields=(v,required,extra=[])=>{
  check(v&&typeof v==='object'&&!Array.isArray(v)&&required.every(k=>Object.hasOwn(v,k))&&
    Object.keys(v).every(k=>required.includes(k)||extra.includes(k)),'record');
};
function start(library,{actor,cls,subclass=null,optional=false}){
  check(['hero','ally'].includes(actor)&&typeof optional==='boolean','actor or optional policy');
  check(typeof cls==='string'&&['bard','ranger','sorcerer','warlock','fighter','rogue'].includes(cls),'class');
  check(subclass===null||typeof subclass==='string'&&/^[a-z][a-z0-9-]*$/.test(subclass),'subclass');
  if(arcane[cls])check(subclass===arcane[cls].path,'unsupported school path');
  return {edition:library.edition,actor,cls,subclass,optional,levels:[]};
}
function totals(cls,n){
  const through=levels=>levels.filter(at=>at<=n).length;
  const extra=through([4,10]);
  switch(cls){
    case 'bard':{
      // Reserve the class-table seats for Magical Secrets. Additional Magical
      // Secrets from Lore never consumes an ordinary seat.
      const reserved=2*through([10,14,18]);
      return {cantrips:2+extra,known:3+Math.min(n,9)+through([11,13,15,17]),reserved};
    }
    case 'ranger':return {cantrips:0,known:n<2?0:1+Math.ceil(n/2),reserved:0};
    case 'sorcerer':return {cantrips:4+extra,known:1+Math.min(n,11)+through([13,15,17]),reserved:0};
    case 'warlock':return {cantrips:2+extra,known:1+Math.min(n,9)+through([11,13,15,17,19]),reserved:0};
    default:return {cantrips:n<3?0:2+Number(cls==='rogue')+Number(n>=10),
      known:n<3?0:3+through([4,7,8,10,11,13,14,16,19,20]),reserved:0};
  }
}
function plan(library,h,state){
  const {cls,subclass}=h,n=state.level+1;
  check(n<=20,'last level');
  const {maxLearnedRank}=P.progression(cls,n,subclass);
  const {cantrips,known,reserved}=totals(cls,n);
  const path=arcane[cls],list=path?'wizard':cls;
  const rows=library.entries.filter(row=>!row.tags.includes('restricted')&&
    (row.classes.includes(list)||h.optional&&row.optionalClasses.includes(list))&&row.level<=maxLearnedRank);
  const auto=cls==='rogue'&&n===3?['mage-hand']:[];
  const already=new Set([...auto,...state.cantrips]);
  const cantripCount=cantrips-already.size;
  const cantripOptions=cantripCount?rows.filter(s=>!s.level&&!already.has(s.id)).map(s=>s.id):[];
  check(auto.every(id=>rows.some(s=>s.id===id&&s.level===0)),'required cantrip');
  const leveled=rows.filter(s=>s.level);
  const any=leveled.map(s=>s.id);
  const school=path?leveled.filter(s=>path.schools.includes(s.school)).map(s=>s.id):any;
  const newCount=known-state.slots.length;
  const free=path&&[3,8,14,20].includes(n)?1:0;
  return {level:n,maxLearnedRank,auto,cantripCount,cantripOptions,known,reserved,
    newCount,free,school,any,replace:state.slots.map(s=>({from:s.id,
      choices:(s.flexible?any:school).filter(id=>!state.slots.some(held=>held.id===id))}))};
}
function apply(state,p,step){
  fields(step,['level','cantrips','learn'],['swap','freeId']);
  check(step.level===p.level,'out of sequence');
  check(Array.isArray(step.cantrips)&&step.cantrips.length===p.cantripCount,'cantrip count');
  check(Array.isArray(step.learn)&&step.learn.length===p.newCount,'known count');
  const cantrips=[...state.cantrips,...p.auto];
  for(const id of step.cantrips){
    check(p.cantripOptions.includes(id)&&!cantrips.includes(id),'cantrip');
    cantrips.push(id);
  }
  const slots=state.slots.map(s=>({...s}));
  // Carry the original unrestricted entitlement even when an in-school
  // replacement occupies it. A swap never frees a second entitlement.
  if(Object.hasOwn(step,'swap')){
    fields(step.swap,['from','to']);
    const {from,to}=step.swap;
    check(p.replace.find(x=>x.from===from)?.choices.includes(to),'replacement');
    slots.find(s=>s.id===from).id=to;
  }
  const chosen=Object.hasOwn(step,'freeId');
  check(!chosen||p.free&&step.learn.includes(step.freeId),'unrestricted choice');
  const freeId=p.free?(chosen?step.freeId:step.learn.find(k=>!p.school.includes(k))??step.learn.at(-1)):null;
  for(const id of step.learn){
    const flexible=id===freeId;
    check((flexible?p.any:p.school).includes(id)&&!slots.some(s=>s.id===id),'spell choice');
    slots.push({id,unlockedAt:p.level,flexible});
  }
  check(slots.length===p.known,'total');
  return {level:p.level,cantrips,slots,reserved:p.reserved};
}
function replay(library,h){
  fields(h,['actor','edition','cls','subclass','optional','levels']);
  check(h.edition===library.edition&&Array.isArray(h.levels)&&h.levels.length<=20,'edition or history');
  start(library,h);
  let state={level:0,cantrips:[],slots:[],reserved:0};
  for(const step of h.levels)state=apply(state,plan(library,h,state),step);
  const learned=state.slots.map(s=>s.id);
  const rituals=h.cls==='bard'?learned.filter(id=>library.lookup(id).tags.includes('ritual')):[];
  return {...state,learned,rituals};
}
function options(library,h){return plan(library,h,replay(library,h))}
function advance(library,h,step){
  const current=replay(library,h);
  apply(current,plan(library,h,current),step);
  return structuredClone({...h,levels:[...h.levels,step]});
}
function profile(library,h,mods,spent={}){
  const {level,cantrips,learned,rituals}=replay(library,h);
  return Access.derive(library,{actor:h.actor,cls:h.cls,subclass:h.subclass,level,cantrips,learned,rituals,mods},spent);
}
// For the edition-bound host reader. Each trusted intermediate state must
// have been reconstructed from the first level, never supplied by a command.
module.exports={start,options,advance,replay,profile,plan,apply};
