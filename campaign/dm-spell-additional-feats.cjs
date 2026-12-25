'use strict';
// Opt-in, trusted acquisition receipts only. TCE pp. 79, 81, XGE pp. 74–75,
// FTD p. 17 and SCC p. 36. Never infer an acquisition from a book or level.
const {isDeepStrictEqual:equal}=require('node:util');
const L=require('./dm-spell-lists.cjs'),A=require('./spell-access.cjs');
const art='feat-tce-artificer-initiate',mind='feat-tce-telepathic';
const gift='feat-ftd-gift-of-the-metallic-dragon',student='feat-scc-strixhaven-initiate';
const dark='feat-xge-drow-high-magic',wood='feat-xge-wood-elf-magic',fey='feat-xge-fey-teleportation';
const details={
  [art]:['cantrip','first','tool'],[mind]:['increase'],[gift]:['ability'],
  [student]:['option','first','ability'],[dark]:[],[wood]:['lineage','cantrip'],[fey]:['increase']
};
// Canonical artisan keys used by CreatorOrigins. Choosing a tool grants no
// inventory item or permission to ignore a material requirement.
const tools=new Set(['alchemist','brewer','calligrapher','carpenter','cartographer','cobbler','cook',
  'glassblower','jeweler','leatherworker','mason','painter','potter','smith','tinker','weaver','woodcarver']);
const number=(v,lo,hi)=>Number.isSafeInteger(v)&&v>=lo&&v<=hi;
function check(v,why){if(!v)throw Error('Additional feat: '+why)}
function exact(o,keys){
  check(o&&Object.getPrototypeOf(o)===Object.prototype&&equal(Object.keys(o).sort(),keys.slice().sort()),'fields');
}
function prerequisite(p,r,f,g){
  const {actor}=p,elf=g.requires?.[0]?.race?.[0]?.subrace;
  const lineage=p.grants.filter(t=>t.provider.startsWith('race-'));
  if(elf)check(r.policy.mark===undefined,'conflicting mark');
  if(f.group===dark){
    check(elf==='drow'&&r.ancestry==='race-phb-elf-drow'&&lineage.some(t=>t.provider===r.ancestry),'drow');
  }else if(f.group===fey){
    const high=r.origins?.find(t=>t.group==='race-phb-elf-high');
    check(elf==='high'&&high?.actor===actor&&high.since===1&&high.verified===true&&
      lineage.some(t=>t.provider===high.group),'high elf');
  }else if(f.group===wood){
    // Wood elves have no spell-grant group. Require the independent origin
    // owner's verified identity using the game's exact race and subrace keys.
    const l=f.lineage;
    exact(l,['actor','race','subrace','verified','since']);
    check(elf==='wood'&&l.actor===actor&&l.race==='Elf'&&l.subrace==='Wood'&&l.verified===true&&
      l.since===1&&!r.ancestry&&!lineage.length&&!r.origins?.some(t=>t.group.startsWith('race-')),'wood elf');
  }else check(!g.requires,'unhandled prerequisite');
  if(f.group===mind||f.group===fey){
    const inc=f.increase;
    exact(inc,['stat','before','after']);
    check((f.group===mind?['int','wis','cha']:['int','cha']).includes(inc.stat)&&
      number(inc.before,1,19)&&inc.after===inc.before+1,'ability increase receipt');
    if(f.since===p.level)check(Math.floor((inc.after-10)/2)===r.mods[inc.stat],'acquired modifier');
  }
  if(f.group===art)check(tools.has(f.tool),'artisan choice');
}
function bind(lib,base,r){
  if(!Object.hasOwn(r,'additionalFeats'))return base;
  const feats=r.additionalFeats,{actor,level}=base,{books=[]}=r.policy;
  check(Array.isArray(feats)&&feats.length<=Object.keys(details).length&&r.edition===lib.edition&&
    base.edition===lib.edition&&r.revision===L.digest&&['hero','ally'].includes(actor)&&
    r.policy.actor===actor&&r.policy.cls===base.cls&&r.policy.level===level&&base.characterLevel===level&&
    number(level,1,20)&&Array.isArray(books)&&new Set(books).size===books.length,'authority');
  if(!feats.length)return base;
  const p=structuredClone(base);
  const used=new Set([...p.grants.map(t=>t.provider),...[...(r.feats??[]),...(r.origins??[]),
    ...(r.features?.learned??[])].map(t=>t.group)]);
  for(const f of feats){
    const provider=f?.group;
    check(typeof provider==='string'&&Object.hasOwn(details,provider)&&!used.has(provider),'unknown or duplicate');
    used.add(provider);
    exact(f,['actor','group','since','verified',...details[provider]]);
    const g=L.get(provider);
    check(f.actor===actor&&f.verified===true&&number(f.since,1,level)&&g.kind==='feat'&&
      g.gate==='feat-and-prerequisites'&&books.includes(g.source),'acquisition');
    prerequisite(p,r,f,g);
    const routes=provider===student?g.routes.filter(t=>t.option===f.option):g.routes;
    if(provider===student)check(typeof f.option==='string'&&routes.length===2&&
      routes[0].set===routes[1].set&&routes[0].spells.length===2,'college choice');
    for(const t of routes){
      const stat=provider===mind?f.increase.stat:t.ability?.choose?f.ability:t.ability;
      check(t.min<=f.since&&['int','wis','cha'].includes(stat)&&
        (!t.ability?.choose||t.ability.choose.includes(stat))&&number(r.mods[stat],-5,10),'ability');
      const attack=p.proficiency+r.mods[stat];
      const zero=t.access==='known',ids=t.count?[zero?f.cantrip:f.first]:t.spells;
      check((zero||t.access==='special-use')&&(!t.count||t.count===1),'route');
      for(const id of ids){
        check(typeof id==='string'&&t.spells.includes(id),'selection');
        const s=lib.lookup(id);
        check(s?.id===id&&L.hasSource(s,books)&&!s.tags.includes('restricted')&&
          (zero?s.level===0:t.count?s.level===1:number(s.level,1,7)),'unavailable source');
        if(t.filter)check(s.classes.some(c=>t.filter.split('class=')[1].split(';').includes(c)),'list');
        function add(mode,pool=null,rank=s.level){
          check(!p.grants.some(x=>x.id===id&&x.provider===provider&&x.mode===mode&&x.rank===rank),
            'duplicate grant');
          p.grants.push({provider,id,rank,mode,pool,stat,attack,dc:attack+8});
        }
        if(zero){add('cantrip');continue}
        if(t.usage[0]==='will'){
          check(provider===dark&&id==='detect-magic','at will');
          add('use');continue;
        }
        check(t.usage[0]==='daily'&&['1','1e'].includes(t.usage[1]),'usage');
        // XGE p. 74 explicitly restores Fey Teleportation after a short
        // rest too. Separate counters for the two uses of each elf feat.
        const key=provider+'-'+id;
        check(!Object.hasOwn(p.pools,key),'duplicate pool');
        p.pools[key]={max:1,remaining:1,rank:s.level,spell:id,reset:provider===fey?'short':'long'};
        add('use',key);
        if([art,gift,student,mind].includes(provider)){
          for(const [k,pool] of Object.entries(p.pools)){
            if((k==='pact'||/^slot-[1-7]$/.test(k))&&pool.spell===null&&pool.rank>=s.level)
              add('slot',k,pool.rank);
          }
        }
      }
    }
  }
  return p;
}
// Only the free use dispenses with components. Slot-funded use follows the
// ordinary spell and never reaches this exception.
function components(p,grant,spec){
  if(grant.provider!==mind||grant.mode!=='use')return spec;
  const key=mind+'-detect-thoughts',pool=p.pools[key];
  check(grant.id==='detect-thoughts'&&grant.rank===2&&grant.pool===key&&
    pool?.spell===grant.id&&pool.rank===2&&pool.reset==='long'&&pool.max===1&&pool.remaining===1&&
    A.funding(p,grant.id).some(g=>equal(g,grant)),'unfunded components');
  return {verbal:false,somatic:false};
}
module.exports=Object.freeze({bind,components});
