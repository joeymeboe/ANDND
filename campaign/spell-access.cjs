'use strict';
// Only call from a trusted reader. Raw phone input never supplies a sheet,
// a grant, an ability, a counter balance or a cost.
const P=require('../game/spell-progression.js');
function check(ok,why){if(!ok)throw Error('Spell access: '+why)}
const preparedClasses=new Set(['cleric','druid','paladin','artificer','wizard']);
function prepareLimit(p,mods){
  if(!p.ability||!preparedClasses.has(p.cls))return 0;
  const n=['paladin','artificer'].includes(p.cls)?Math.floor(p.level/2):p.level;
  return Math.max(1,n+mods[p.ability]);
}
// The trusted source decides which spells can be learned. Being on a class
// list cannot contribute a cast until the actor actually learns or prepares it.
function derive(library,input,spent={}){
  const profile=P.profile({...input,edition:library.edition},spent);
  const {cls,maxLearnedRank,ability}=profile;
  const lists={};
  const definition=id=>{
    const row=library.lookup(id);
    check(row&&row.id===id,'unknown spell '+id);
    return row;
  };
  for(const key of ['cantrips','learned','prepared','always','rituals']){
    const ids=input[key]??[];
    check(Array.isArray(ids)&&ids.length===new Set(ids).size,key);
    for(const id of ids){
      const row=definition(id);
      check(key==='cantrips'?row.level===0:row.level>0&&row.level<=maxLearnedRank,'ineligible rank '+id);
    }
    lists[key]=ids.slice();
  }
  const ready=new Set([...lists.prepared,...lists.always]);
  const ordinary=lists.prepared.filter(id=>!lists.always.includes(id));
  if(preparedClasses.has(cls)){
    check(ordinary.length<=prepareLimit(profile,input.mods),'preparation limit');
    check(ordinary.every(id=>lists.learned.includes(id)),'outside prepared list');
  }else{
    check(ordinary.every(id=>lists.learned.includes(id)),'not known');
    for(const id of lists.learned)ready.add(id);
  }
  const grants=[];
  function grant(id,provider,stat,mode,pool,rank){
    check(['int','wis','cha','str','dex','con'].includes(stat)&&Number.isInteger(input.mods[stat]),'ability');
    const attack=input.mods[stat]+profile.proficiency;
    grants.push({id,provider,stat,attack,dc:8+attack,mode,pool,rank});
  }
  for(const id of lists.cantrips)grant(id,'class',ability,'cantrip',null,0);
  for(const id of ready){
    const base=definition(id).level;
    for(const [key,pool] of Object.entries(profile.pools)){
      if(!pool.spell&&pool.rank>=base)grant(id,'class',ability,'slot',key,pool.rank);
    }
  }
  for(const id of lists.rituals){
    check((cls==='wizard'?lists.learned.includes(id):['druid','cleric','bard','artificer'].includes(cls)&&ready.has(id)),
      'illegal ritual access');
    check(definition(id).tags.includes('ritual'),'missing ritual tag');
    grant(id,'class',ability,'ritual',null,definition(id).level);
  }
  for(const [key,pool] of Object.entries(profile.pools)){
    if(!pool.spell)continue;
    const row=definition(pool.spell);
    check(row.level<=pool.rank&&(row.level===0)===(pool.rank===0),'invalid special cast rank');
    const arc=key.startsWith('arcanum-');
    if(arc)check(row.level===pool.rank&&row.classes.includes('warlock'),'arcanum grant');
    const stat=arc?ability:input.features.find(f=>'feature-'+f.id===key).ability;
    grant(pool.spell,key,stat,'use',key,pool.rank);
  }
  return {...profile,lists,grants};
}
// Derive from the current creator, retaining its own approved lists. More
// complex grants (cards, innate, granted rituals) must be bound separately.
function fromSheet(library,characters,actor){
  characters.validate(actor);
  const p=characters.profile(actor);
  check(actor.creator===2&&['cleric','druid','wizard','bard','sorcerer','warlock','paladin','ranger',
    'fighter','rogue','barbarian','monk'].includes(actor.cls),'unsupported actor');
  const spent={};
  p.maxSlots.forEach((max,i)=>{
    if(max)spent[actor.cls==='warlock'?'pact':'slot-'+(i+1)]=max-actor.slots[i];
  });
  const result=derive(library,{actor:actor.id,level:actor.level,cls:actor.cls,mods:p.mods,
    subclass:actor.subclass,cantrips:actor.cantrips,prepared:actor.prepared,learned:actor.learned,
    always:actor.alwaysPrepared,rituals:actor.cls==='warlock'?[]:p.rituals},spent);
  for(const [i,max] of p.maxSlots.entries()){
    const capacity=result.pactRank===i+1?result.pactCount:result.slots[i];
    check(capacity===max,'reader slot mismatch');
  }
  return result;
}
function funding(p,id){
  return p.grants.filter(g=>g.id===id&&(!g.pool||p.pools[g.pool].remaining>=(g.charges??1))).map(g=>({...g}));
}
function spend(p,choice){
  check(!Object.hasOwn(choice,'actor')||choice.actor===p.actor,'actor');
  const g=funding(p,choice.id).find(g=>g.provider===choice.provider&&g.mode===choice.mode&&g.rank===choice.rank);
  check(g,'no eligible payment');
  if(g.itemInstance){
    const b=p.pools[g.pool];
    check(g.pool==='item-'+g.itemInstance&&g.provider===g.pool&&b.spell===g.id&&
      Number.isInteger(g.charges)&&g.charges>0&&g.charges<=b.remaining,'invalid charges');
    return {...p,pools:{...p.pools,[g.pool]:{...b,remaining:b.remaining-g.charges}}};
  }
  return g.pool?P.debit(p,g.pool,g.id,g.rank):p;
}
module.exports={derive,fromSheet,funding,spend,prepareLimit};
