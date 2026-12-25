'use strict';
// TCE optional class features. Do not infer an election from a book,
// proficiency, ability increase or optional expanded list. Exercise the
// one choice inside its original level or completed rest transaction.
const L=require('./dm-spell-lists.cjs');
const {isDeepStrictEqual:equal}=require('node:util');
const check=v=>{if(!v)throw Error('Unavailable training choice.')};
const increase=n=>[4,8,12,16,19].includes(n);
function grants(h,authority){
  if(!authority)return [];
  const {actor,cls,levels,verified,unspent}=authority;
  check(actor===h.actor&&cls===h.cls&&verified===true&&unspent===true&&
    ['bard','sorcerer','warlock'].includes(cls)&&h.books.includes('tce')&&Array.isArray(levels)&&
    new Set(levels).size===levels.length&&levels.every(n=>increase(n)&&n<=h.level));
  return levels;
}
function routes(lib,h,cantrips,arcanum,known,background){
  const choices=L.lists(lib,{...h,choice:null,subclass:null,discovery:false}).options
    .map(id=>lib.lookup(id)).filter(x=>!known.includes(x.id)&&!x.tags.includes('restricted'));
  if(h.cls==='wizard'&&h.level>=3&&h.subclass?.startsWith('subclass-egw-wizard-')&&
    !known.includes('sapping-sting')&&L.lists(lib,h).options.includes('sapping-sting')&&
    !choices.some(x=>x.id==='sapping-sting')){
    choices.push(lib.lookup('sapping-sting'));
    choices.sort((a,b)=>a.id.localeCompare(b.id));
  }
  if(background){
    for(const id of require('./dm-spell-background.cjs').eligible(lib,h,background)){
      const row=lib.lookup(id);
      if(row.level===0&&!known.includes(id)&&!choices.some(x=>x.id===id))choices.push(row);
    }
    choices.sort((a,b)=>a.id.localeCompare(b.id));
  }
  const next=rank=>choices.filter(x=>x.level===rank).map(x=>x.id);
  const swaps=cantrips.map(from=>({from,choices:next(0),rank:0}));
  if(h.cls==='warlock'&&h.level>=12){
    for(const [key,from] of Object.entries(arcanum)){
      const rank=Number(key);
      if(rank===6||rank===7)swaps.push({from,choices:next(rank).filter(id=>
        lib.lookup(id).classes.includes('warlock')),rank});
    }
  }
  return swaps;
}
function choose(swaps,pick){
  check(!!pick&&typeof pick==='object'&&equal(Object.keys(pick).sort(),['from','to']));
  const row=swaps?.find(t=>t.from===pick.from);
  check(row?.choices.includes(pick.to));
  return row.rank;
}
// Host has already derived and checked the new sheet. For a level event
// supply the prior sheet as well, so a newly acquired cantrip cannot replace
// a second old one. Only formulas use a completed long rest instead.
function window(lib,record,e,previous){
  const X=require('./dm-spell-access.cjs'),h=record.policy,{actor,cls,level}=h;
  const p=X.rebuild(lib,record),ordinary=record.book.actor.cantrips;
  check(e.actor===actor&&e.cls===cls&&e.authorized===true&&e.level===level&&
    e.edition===lib.edition&&e.complete===true&&Number.isSafeInteger(e.serial)&&
    e.serial>(record.practice?.serial??0)&&['artificer','cleric','druid','wizard'].includes(cls));
  let allowed=ordinary;
  if(cls==='wizard'){
    check(!previous&&level>=3&&e.kind==='long-rest'&&e.bookAvailable===true&&
      e.consulted===true&&e.formulas===true&&h.books.includes('tce'));
    if(record.illusion?.knewMinorIllusion)allowed=ordinary.filter(k=>k!=='minor-illusion');
  }else{
    const a=previous.policy;
    check(e.kind==='advance'&&level>=2&&a.level===level-1&&a.actor===actor&&a.cls===cls&&
      equal(previous.practice,record.practice)&&(!record.practice||record.practice.level<level)&&
      (cls==='artificer'||increase(level)&&e.versatility===true&&h.books.includes('tce')));
    X.rebuild(lib,previous);
    allowed=previous.book.actor.cantrips;
    check(allowed.every(k=>ordinary.includes(k)));
  }
  return routes(lib,h,allowed,{},p.lists.cantrips,record.background);
}
function practice(lib,record,e,pick,previous){
  const options=window(lib,record,e,previous);
  check(choose(options,pick)===0);
  const out=structuredClone(record),ids=out.book.actor.cantrips;
  ids[ids.indexOf(pick.from)]=pick.to;
  out.practice={serial:e.serial,level:e.level,kind:e.kind};
  if(e.cls==='wizard'&&e.level===3&&record.policy.subclass?.startsWith('subclass-egw-wizard-')&&
      ids.includes('sapping-sting'))out.practice.formula='sapping-sting';
  require('./dm-spell-access.cjs').rebuild(lib,out);
  return out;
}
module.exports={grants,routes,choose,window,practice};
