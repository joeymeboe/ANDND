'use strict';
// Approved fixed ancestry routes. The host supplies a verified selection to
// dm-spell-traits, which enforces one ancestry and book eligibility per actor.
const {isDeepStrictEqual:equal}=require('node:util');
const L=require('./dm-spell-lists.cjs'),A=require('./spell-access.cjs');
const fixed=new Set([
  ...['asmodeus','baalzebul','dispater','fierna','glasya','levistus','mammon','mephistopheles','zariel']
    .map(id=>'race-mtf-tiefling-'+id),
  ...['fallen','protector','scourge'].map(id=>'race-vgm-aasimar-'+id),
  'race-vgm-triton','race-scag-tiefling-variant-devils-tongue'
]);
const mammon='race-mtf-tiefling-mammon';
const supports=id=>fixed.has(id);
function check(ok,why){if(!ok)throw Error('Lineage access: '+why)}
function apply(g,o,level,{cantrip,daily,permitted}){
  check(supports(g.id)&&equal(g,L.get(g.id))&&o.group===g.id&&o.since===1&&o.verified===true&&
    Object.keys(o).every(k=>['group','actor','since','verified'].includes(k)),'fixed selection');
  check(g.kind==='ancestry'&&g.gate==='exact-lineage-and-variant'&&Number.isInteger(level)&&
    level>=1&&level<=20,'authority');
  for(const t of g.routes){
    if(t.min>level)continue;
    const [id]=t.spells;
    check(t.spells.length===1&&t.ability==='cha'&&!t.count,'route');
    const spell=permitted(id);
    if(t.access==='known'){
      check(spell.level===0&&!t.castRank,'cantrip');
      cantrip(t,id);
    }else{
      check(t.access==='special-use'&&spell.level>0&&equal(t.usage,['daily','1']),'single use');
      // MTF p. 22. The index groups both uses as daily. The supplied
      // Legacy of Minauros permits the disk again after a short rest too.
      const reset=g.id===mammon&&id==='tensers-floating-disk'?'short':'long';
      daily(t,id,t.castRank??spell.level,reset);
    }
  }
}
function components(p,grant,spec){
  const key=mammon+'-arcane-lock',pool=p.pools[key];
  check(grant.provider===mammon&&grant.id==='arcane-lock'&&grant.stat==='cha'&&grant.mode==='use'&&
    grant.rank===2&&grant.pool===key&&p.characterLevel>=5&&pool?.spell===grant.id&&pool.rank===2&&
    pool.reset==='long'&&pool.max===1&&pool.remaining===1&&
    A.funding(p,grant.id).some(g=>equal(g,grant)),'unfunded material exception');
  const out=structuredClone(spec);
  delete out.material;
  return out;
}
module.exports=Object.freeze({supports,apply,components});
