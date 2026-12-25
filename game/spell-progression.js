// Shared 2014 single-class rules for the new reader. No DOM or load-time state.
// Slot columns are ranks 1–7 only. Character levels above 13 remain useful for
// slot counts, subclass unlocks and cantrip scaling, not House level awards.
// https://www.dndbeyond.com/sources/dnd/basic-rules-2014/classes
const SpellProgression=(()=>{
  'use strict';
  const abilities={bard:'cha',cleric:'wis',druid:'wis',sorcerer:'cha',wizard:'int',
    paladin:'cha',ranger:'wis',artificer:'int',warlock:'cha'};
  const full=['','2','3','42','43','432','433','4331','4332','43331','43332',
    '433321','433321','4333211','4333211','4333211','4333211','4333211','4333311','4333321','4333322'];
  const check=(ok,why)=>{if(!ok)throw Error('Spell progression: '+why)};
  const within=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
  function progression(cls,level,subclass){
    check(within(level,1,20),'class level');
    const arcane=(cls==='fighter'&&subclass==='eldritch-knight')||(cls==='rogue'&&subclass==='arcane-trickster');
    const pact=cls==='warlock';
    let row=0;
    if(arcane)row=level<3?0:Math.ceil(level/3);
    else if(cls==='ranger'||cls==='paladin')row=level<2?0:Math.ceil(level/2);
    else if(cls==='artificer')row=Math.ceil(level/2);
    else if(!pact&&Object.hasOwn(abilities,cls))row=level;
    const slots=Array.from(full[row].padEnd(7,'0'),Number);
    const pactRank=pact?Math.min(5,Math.ceil(level/2)):0;
    const ability=arcane&&row?'int':(row||pact?abilities[cls]:null);
    const arcanum=pact?[6,7].filter(rank=>level>=rank*2-1):[];
    const pactCount=!pact?0:level===1?1:level<11?2:level<17?3:4;
    return {slots,pactRank,pactCount,arcanum,ability,maxLearnedRank:Math.max(pactRank,full[row].length)};
  }
  // Spend is attached to the granting resource. Pact rank changes must not
  // refresh expended uses. Pools never stand in for the grants themselves.
  function profile({edition,actor,cls,level,subclass=null,characterLevel=level,mods,arcanum={},features=[]},spent={}){
    check(typeof edition==='string'&&edition.length&&['hero','ally'].includes(actor),'identity');
    check(within(characterLevel,level,20)&&typeof cls==='string'&&/^[a-z][a-z-]*$/.test(cls),'actor');
    const rules=progression(cls,level,subclass);
    const proficiency=2+Math.floor((characterLevel-1)/4);
    const mod=rules.ability?mods[rules.ability]:0;
    check(within(mod,-5,10),'casting modifier');
    const pools={};
    function pool(key,max,rank,reset,spell=null){
      const used=Object.hasOwn(spent,key)?spent[key]:0;
      check(within(used,0,max),'spent '+key);
      pools[key]={max,rank,reset,spell,remaining:max-used};
    }
    rules.slots.forEach((n,i)=>{if(n)pool('slot-'+(i+1),n,i+1,'long')});
    if(rules.pactRank)pool('pact',rules.pactCount,rules.pactRank,'short');
    for(const [key,id] of Object.entries(arcanum)){
      check(rules.arcanum.includes(Number(key))&&String(Number(key))===key&&
        typeof id==='string'&&id.length>0,'arcanum');
      pool('arcanum-'+key,1,Number(key),'long',id);
    }
    for(const f of features){
      const key='feature-'+f.id;
      check(typeof f.id==='string'&&/^[a-z0-9-]+$/.test(f.id)&&!Object.hasOwn(pools,key)&&
        typeof f.spell==='string'&&f.spell.length&&within(f.max,1,1000)&&within(f.rank,0,7)&&
        ['long','short','never'].includes(f.reset),'feature');
      pool(key,f.max,f.rank,f.reset,f.spell);
    }
    check(Object.keys(spent).every(k=>Object.hasOwn(pools,k)),'unknown spent pool');
    return {edition,actor,cls,level,subclass,characterLevel,...rules,proficiency,
      attack:rules.ability?proficiency+mod:null,dc:rules.ability?8+proficiency+mod:null,pools};
  }
  function balances(p,rest=null){
    check([null,'short','long'].includes(rest),'rest');
    return Object.fromEntries(Object.entries(p.pools).map(([key,b])=>{
      const refresh=b.reset===rest||(rest==='long'&&b.reset==='short');
      return [key,refresh?0:b.max-b.remaining];
    }));
  }
  // Host-only, after validating the request and reconstructing legal grants.
  function debit(p,key,spell,rank){
    check(within(rank,0,7)&&Object.hasOwn(p.pools,key),'pool');
    const pool=p.pools[key];
    check(pool.rank===rank&&pool.remaining>0&&(pool.spell===null||pool.spell===spell),'unavailable source');
    return {...p,pools:{...p.pools,[key]:{...pool,remaining:pool.remaining-1}}};
  }
  return Object.freeze({progression,profile,balances,debit});
})();
if(typeof module!=='undefined')module.exports=SpellProgression;
