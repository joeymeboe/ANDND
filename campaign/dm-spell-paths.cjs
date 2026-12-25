'use strict';
// Trusted source choices. For a once-per-rest choice with two possible
// spells the feature owner selects one view at a time, using the SAME pool.
// Swapping a view never refunds a charge.
const {isDeepStrictEqual:equal}=require('node:util');
const A=require('./spell-access.cjs'),L=require('./dm-spell-lists.cjs');
const chain='optionalfeature-phb-pact-of-the-chain',primal='xml-primal-awareness',
  eldritch='subclass-xge-fighter-arcane-archer',psi='subclass-tce-fighter-psi-warrior',
  ancestor='subclass-xge-barbarian-ancestral-guardian',totem='subclass-phb-barbarian-totem-warrior',
  giant='subclass-bgg-barbarian-giant';
function need(v){if(!v)throw Error('Unverified path grant.')}
const single=[giant,ancestor,eldritch];
function bind(lib,p,r){
  if(r.pathGrants===undefined)return p;
  const {actor,level,cls}=p,h=r.policy;
  const t=r.pathGrants;
  need(t?.actor===actor&&t.verified===true&&t.earned===true&&
    [chain,primal,psi,giant,ancestor,eldritch,totem].includes(t.group));
  const g=L.get(t.group),key=g.id;
  need(g.class===cls&&t.since===g.routes[0].min&&level>=t.since&&
    (g.source==='phb'||h.books?.includes(g.source)));
  if(cls==='barbarian')need(t.raging===false);
  if(g.kind==='subclass')need(h.subclass==null);
  if(key===primal)need(t.replaces==='primeval-awareness');
  if(key===chain)need(t.pact==='chain'&&!(r.origins??[]).some(x=>x.group==='optionalfeature-phb-pact-of-the-tome')&&
    (!r.features||r.features.pact==='chain'));
  if(single.includes(key))need(g.routes.some(u=>u.spells.includes(t.selection)));
  else need(!Object.hasOwn(t,'selection'));
  const stat=key===totem?null:key===giant||key===ancestor?'wis':g.ability;
  const mod=stat===null?null:r.mods[stat];
  need(stat===null||Number.isSafeInteger(mod)&&mod>=-5&&mod<=10);
  const attack=stat===null?null:p.proficiency+mod;
  const out=structuredClone(p);
  const add=(id,rank,mode,pool=null)=>{
    need(!out.grants.some(z=>z.provider===key&&z.id===id&&z.mode===mode&&z.rank===rank));
    out.grants.push({provider:key,stat,attack,dc:stat===null?null:attack+8,id,rank,mode,pool});
  };
  for(const line of g.routes){
    if(level<line.min)continue;
    for(const id of line.spells){
      if(single.includes(key)&&t.selection!==id)continue;
      const row=lib.lookup(id),rank=row.level;
      need(L.hasSource(row,h.books||[])&&!row.tags.includes('restricted'));
      if(!rank){
        need(key===eldritch||key===giant);
        add(id,0,'cantrip');continue;
      }
      if([chain,totem].includes(key)){
        need(row.tags.includes('ritual')&&line.usage?.[0]==='ritual');
        add(id,rank,'ritual');
      }
      if([primal,chain].includes(key)&&!out.lists.learned.includes(id)){
        out.lists.learned.push(id);
        for(const [pool,b] of Object.entries(p.pools))
          if(b.spell===null&&b.rank>=rank&&/^(slot-[1-7]|pact)$/.test(pool))add(id,b.rank,'slot',pool);
      }
      if([primal,ancestor,psi].includes(key)){
        const pool=key===ancestor?key:key+'-'+id;
        need(!Object.hasOwn(out.pools,pool));
        out.pools[pool]={rank,spell:id,max:1,remaining:1,reset:key===ancestor?'short':'long'};
        add(id,rank,'use',pool);
      }
    }
  }
  return out;
}
function components(p,g,spec){
  if(![ancestor,psi].includes(g.provider))return spec;
  need(g.mode==='use'&&p.pools[g.pool]?.spell===g.id&&A.funding(p,g.id).some(t=>equal(t,g)));
  const next=structuredClone(spec);
  delete next.material;
  if(g.provider===psi){delete next.verbal;delete next.somatic}
  return next;
}
module.exports=Object.freeze({bind,components});
