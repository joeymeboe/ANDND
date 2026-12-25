// 2014 single-class preparation. Only the host supplies actor data, book
// references, budgets and completed rest events. Choices contain IDs only.
// https://www.dndbeyond.com/sources/dnd/basic-rules-2014/classes
'use strict';
const Access=require('./spell-access.cjs');
const P=require('../game/spell-progression.js');
const check=(ok,why)=>{if(!ok)throw Error('Spell preparation: '+why)};
const count=n=>Number.isSafeInteger(n)&&n>=0;
const classes=['cleric','druid','wizard','paladin','artificer'];
function list(value){
  check(Array.isArray(value)&&new Set(value).size===value.length,'duplicate or invalid list');
  return value.slice();
}
function actorData(a){
  check(a&&classes.includes(a.cls)&&a.mods&&typeof a.mods==='object','prepared class');
  const {actor,cls,level,mods,subclass=null,optional=false,always=[],cantrips=[]}=a;
  check(typeof optional==='boolean'&&(subclass===null||typeof subclass==='string'),'class options');
  return {actor,cls,level,subclass,mods:{...mods},optional,always:list(always),cantrips:list(cantrips)};
}
function eligible(row,cls,optional){
  return !row.tags.includes('restricted')&&
    (row.classes.includes(cls)||(optional&&row.optionalClasses?.includes(cls)));
}
function resolve(lib,a,id,level=a.level){
  const row=lib.lookup(id);
  check(row&&row.id===id&&!row.tags.includes('restricted'),'unknown or restricted');
  check(row.level>0&&row.level<=P.progression(a.cls,level,a.subclass).maxLearnedRank,'rank');
  return row;
}
function cost(a,row,level){
  const half=level>=2&&(a.subclass==='school-of-'+row.school||
    a.subclass==='subclass-phb-wizard-illusion'&&row.school==='illusion');
  return {minutes:row.level*(half?60:120),copper:row.level*(half?2500:5000)};
}
// Learned in Access means all class choices that can be prepared. For the
// wizard this is the union of earned and copied spells. Keep origins separate
// in the source state so advancing, copying and preparing cannot grant each other.
function build(lib,s,complete){
  check(s.edition===lib.edition,'edition');
  const a=actorData(s.actor),{cls,level,mods,optional,always,cantrips}=a;
  const p=P.profile({...a,edition:lib.edition});
  const wizard=cls==='wizard',prepared=list(s.prepared);
  check(Array.isArray(s.learned)&&Array.isArray(s.copied),'book');
  check(s.learned.length===(wizard?level:0)&&(!s.copied.length||wizard),'book history');
  for(const id of cantrips){
    const row=lib.lookup(id);
    check(p.ability&&row?.id===id&&row.level===0&&eligible(row,cls,optional),'class cantrip');
  }
  // The host owns exceptional grants (domain, oath, circle or specialist).
  // Never allow their labels to bypass the restricted-source policy.
  for(const id of always)resolve(lib,a,id);
  let learned=[];
  if(wizard){
    for(const [i,batch] of s.learned.entries()){
      check(list(batch).length===(i===0?6:2),'wizard learning count');
      for(const id of batch){
        check(eligible(resolve(lib,a,id,i+1),cls,optional),'wizard level choice');
        learned.push(id);
      }
    }
    const scrolls=new Set();
    for(const entry of s.copied){
      const origin=entry.source;
      check(Number.isSafeInteger(entry.level)&&entry.level>=1&&entry.level<=level&&
        ['spellbook','transcribed-scroll'].includes(origin?.kind),'copy origin');
      const row=lib.resolve(entry.source.ref);
      check(eligible(resolve(lib,a,row.id,entry.level),cls,optional),'copy access');
      const expected=cost(a,row,entry.level);
      check(entry.copper===expected.copper&&entry.minutes===expected.minutes,'copy cost');
      if(origin.kind==='transcribed-scroll'){
        check(!scrolls.has(origin.instance),'used scroll');
        require('./dm-spell-transcript.cjs').validate(origin,row,a.actor,entry.level);
        scrolls.add(origin.instance);
      }
      learned.push(row.id);
    }
    list(learned);
    // PHB 2014 pp. 118–119. This is a book addition only. A spell bought
    // earlier remains a single entry and grants no replacement or refund.
    const grant=a.subclass==='school-of-necromancy'?['animate-dead',6]:
      a.subclass==='school-of-transmutation'?['polymorph',10]:null;
    if(grant&&level>=grant[1]){
      const [id,at]=grant;
      check(eligible(resolve(lib,a,id,at),cls,optional),'school entry');
      check(!s.learned.slice(at).some(ids=>ids.includes(id))&&
        !s.copied.some(x=>x.level>=at&&lib.resolve(x.source.ref).id===id),'duplicate school entry');
      if(!learned.includes(id))learned.push(id);
    }
  }else{
    learned=lib.entries.filter(row=>row.level>0&&row.level<=p.maxLearnedRank&&
      eligible(row,cls,optional)).map(row=>row.id);
  }
  const limit=Access.prepareLimit(p,mods);
  check(prepared.length<=limit&&(!complete||prepared.length===limit),'preparation limit');
  check(prepared.every(id=>learned.includes(id)&&!always.includes(id)),'ordinary choice');
  // Only Wizards may ritual-cast a book entry without preparing it. An
  // always-prepared spell stays available without occupying a choice.
  const allowed=wizard?learned:cls==='paladin'?[]:[...prepared,...always];
  const rituals=allowed.filter(id=>lib.lookup(id).tags.includes('ritual'));
  const {optional:_,...profile}=a;
  return {...profile,learned,prepared,rituals};
}
function input(lib,state){return build(lib,state,false)}
function create(lib,actor,choices){
  check(choices&&Object.keys(choices).every(k=>k==='prepared'||k==='learned'),'creation choices');
  const a=actorData(actor),wizard=a.cls==='wizard';
  check(wizard?a.level===1:!Object.hasOwn(choices,'learned'),'initial book');
  const s={edition:lib.edition,actor:a,prepared:list(choices.prepared),
    learned:wizard?[list(choices.learned)]:[],copied:[]};
  build(lib,s,true);
  return s;
}
function advance(lib,state,nextActor,learned=[],initialPrepared){
  input(lib,state);
  const a=actorData(nextActor),old=state.actor;
  check(old.actor===a.actor&&old.cls===a.cls&&old.level+1===a.level&&old.optional===a.optional&&
    (!old.subclass||old.subclass===a.subclass),'next class level');
  check(old.always.every(id=>a.always.includes(id)),'lost mandatory grant');
  check(a.cls==='wizard'||!list(learned).length,'not a spellbook');
  const s=structuredClone(state);
  if(a.cls==='wizard')s.learned.push(list(learned));
  s.actor=a;
  // Retain earlier decisions until a legal selection window. If a feature
  // now prepares an existing choice, free that space without losing the spell.
  s.prepared=s.prepared.filter(id=>!a.always.includes(id));
  // Grant the first Paladin list when spellcasting unlocks, matching
  // game/creator-growth43.js. Later advances cannot replace that list.
  const first=a.cls==='paladin'&&a.level===2;
  if(first)s.prepared=list(initialPrepared);
  else check(initialPrepared===undefined,'unexpected preparation change');
  build(lib,s,first);
  return s;
}
function copy(lib,state,source,budget){
  input(lib,state);
  const a=state.actor;
  check(a.cls==='wizard'&&source?.kind==='spellbook'&&budget?.bookAvailable===true,'book required');
  const row=lib.resolve(source.ref);
  const price=cost(a,row,a.level);
  for(const k of ['minutes','copper'])check(count(budget[k])&&budget[k]>=price[k],'insufficient '+k);
  const s=structuredClone(state);
  s.copied.push({level:a.level,source:{kind:source.kind,ref:lib.reference(row.id)},...price});
  input(lib,s);
  return {state:s,cost:price,remaining:{...budget,
    copper:budget.copper-price.copper,minutes:budget.minutes-price.minutes}};
}
function prepare(lib,state,choices,window){
  input(lib,state);
  check(window?.kind==='long-rest'&&window.complete===true,'finish a long rest');
  check(state.actor.cls!=='wizard'||window.bookAvailable===true,'book unavailable');
  const s=structuredClone(state);
  if(window.mods!==undefined)s.actor=actorData({...s.actor,mods:window.mods});
  s.prepared=list(choices);
  build(lib,s,true);
  const minutes=s.prepared.reduce((total,id)=>total+lib.lookup(id).level,0);
  check(count(window.minutes)&&minutes<=window.minutes,'study time');
  return {state:s,minutes};
}
module.exports={create,advance,copy,prepare,input,cost};
