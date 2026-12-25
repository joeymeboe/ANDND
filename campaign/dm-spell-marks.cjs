'use strict';
// ERLW pp. 40–51, 2020 errata. Use the character owner's permanent,
// approved lineage at every step. No raw player selections or change of mark.
const {isDeepStrictEqual:equal}=require('node:util');
const L=require('./dm-spell-lists.cjs'),A=require('./spell-access.cjs');
const need=v=>{if(!v)throw Error('Invalid dragonmark authority.')};
const maker='race-erlw-human-mark-of-making',spell='magic-weapon',personal=maker+'-'+spell;
function spellsmith(g){
  if(g?.provider!==maker||g.id!==spell)return false;
  need(g.spellsmith===true&&g.mode==='use'&&g.pool===personal&&g.rank===2&&g.stat==='int');
  return true;
}
const facts={
  detection:['wis',['detect-magic','detect-poison-and-disease'],['see-invisibility']],
  finding:['wis',['hunters-mark'],['locate-object']],
  handling:['wis',['animal-friendship','speak-with-animals']],
  healing:['wis',['cure-wounds'],['lesser-restoration']],
  hospitality:['cha',['prestidigitation','purify-food-and-drink','unseen-servant']],
  // Magic Weapon has a distinct timing/concentration contract. No ordinary
  // slot or free standard activation may stand in for that special use.
  making:['int',['mending']],
  passage:['dex',['misty-step']],
  scribing:['int',['message','comprehend-languages'],['magic-mouth']],
  sentinel:['wis',['shield']],
  shadow:['cha',['minor-illusion'],['invisibility']],
  storm:['cha',['gust'],['gust-of-wind']],
  warding:['int',['alarm','mage-armor'],['arcane-lock']]
};
function origin(h){
  const {mark:m,books=[],actor}=h,g=L.get(m.group),key=g.id.split('-').at(-1);
  need(g.kind==='ancestry'&&g.source==='erlw'&&g.gate==='exact-lineage-and-variant'&&
    Object.hasOwn(facts,key)&&books.includes('erlw')&&
    equal(m,{actor,group:g.id,verified:true,since:1,sourceAllowed:true}));
  return {key,g};
}
function expand(lib,h){
  const {g}=origin(h);
  const {level,cls,subclass}=h;
  need(['bard','sorcerer','wizard','cleric','druid','warlock','ranger','paladin','artificer'].includes(cls));
  const p=require('../game/spell-progression.js').progression(cls,level,subclass);
  const out=[];
  if(p.ability)for(const t of g.routes){
    if(t.access!=='expanded-choice'||t.min>level||t.rank>p.maxLearnedRank)continue;
    need(t.gate==='corresponding-caster-rank');
    for(const id of t.spells){
      const row=lib.lookup(id);
      need(t.rank===row.level&&!row.tags.includes('restricted'));
      if(L.hasSource(row,h.books))out.push(id);
    }
  }
  return out;
}
function bind(lib,p,r){
  if(r.policy.mark===undefined){need(!r.spellsmith);return p}
  const h=r.policy,{key,g}=origin(h),[stat,start,next=[]]=facts[key];
  need(!r.ancestry&&!r.origins?.some(x=>L.get(x.group).kind==='ancestry')&&h.actor===p.actor);
  const mod=r.mods[stat];
  need(Number.isSafeInteger(mod)&&mod>=-5&&mod<=10);
  const attack=p.proficiency+mod;
  if(r.spellsmith!==undefined){
    // Old records predate this daily counter. Import it only with its
    // newly verified history, never by refreshing an existing slot.
    need(g.id===maker&&equal(r.spellsmith,{actor:p.actor,verified:true,since:1})&&
      g.routes.some(t=>t.access==='known'&&t.min===1&&t.ability==='int'&&t.spells.includes(spell))&&
      lib.lookup(spell)?.level===2&&lib.lookup(spell).tags.includes('concentration')&&
      !Object.hasOwn(p.pools,personal));
    p.pools[personal]={max:1,remaining:1,spell,rank:2,reset:'long'};
    p.grants.push({id:spell,stat,attack,dc:attack+8,provider:maker,mode:'use',pool:personal,rank:2,spellsmith:true});
  }
  // The 2014 published text supplies the missing third-level daily use
  // on Storm and Warding. Both spells already appear in their list rows.
  for(const id of [...start,...(h.level>=3?next:[])]){
    const row=lib.lookup(id),rank=row.level;
    need(g.routes.some(t=>t.spells.includes(id))&&L.hasSource(row,h.books)&&!row.tags.includes('restricted'));
    const pool=rank?g.id+'-'+id:null;
    if(rank){
      const reset=key==='handling'||key==='scribing'&&id==='comprehend-languages'?'short':'long';
      need(!Object.hasOwn(p.pools,pool));
      p.pools[pool]={max:1,remaining:1,spell:id,rank,reset};
    }
    p.grants.push({id,stat,attack,dc:attack+8,provider:g.id,mode:pool?'use':'cantrip',pool,rank});
  }
  return p;
}
function components(p,grant,spec){
  if(spellsmith(grant))need(p.pools[personal]?.remaining===1&&
    A.funding(p,spell).some(g=>equal(g,grant))&&spec.verbal&&spec.somatic&&!spec.material);
  const key=grant.provider.split('-').at(-1);
  if(!['detection','warding','handling'].includes(key))return spec;
  const [stat,initial,later=[]]=facts[key];
  need(grant.provider.startsWith('race-erlw-')&&grant.stat===stat&&grant.mode==='use'&&
    [...initial,...later].includes(grant.id)&&grant.pool===grant.provider+'-'+grant.id&&
    A.funding(p,grant.id).some(g=>equal(g,grant)));
  const next=structuredClone(spec);delete next.material;
  return next;
}
module.exports=Object.freeze({bind,expand,components,spellsmith});
