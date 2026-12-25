'use strict';
// Additional earned 2014 ancestry spells. Bind only under dm-spell-traits.
// Exact book policy, seat, proficiency and one ancestry come from the host.
const {isDeepStrictEqual:equal}=require('node:util');
const L=require('./dm-spell-lists.cjs'),A=require('./spell-access.cjs');
const moon='race-scag-half-elf-variant-moon-elf-or-sun-elf-descent';
const drow='race-scag-half-elf-variant-drow-descent';
const fairy='race-wbtw-fairy',hexblood='race-vrgr-hexblood';
const pallid='race-egw-elf-pallid',lotus='race-egw-halfling-lotusden';
const yuan='race-vgm-yuan-ti-pureblood',triton='race-mot-triton';
const psionic=new Set(['race-mtf-gith-githyanki','race-mtf-gith-githzerai']);
const short=new Set(['race-vgm-firbolg','race-dmg-elf-eladrin']);
const selectable=new Set([fairy,hexblood]);
const allowed=new Set([moon,drow,pallid,lotus,yuan,triton,...psionic,...short,...selectable]);
const supports=id=>allowed.has(id);
function check(ok,why){if(!ok)throw Error('Ancestry choices: '+why)}
function withheld(group,id){
  // No target proof for a snake, self-only invisibility, invisible hand
  // behavior, or component exception for a cantrip at the paid boundary.
  return group===yuan&&id==='animal-friendship'||
    group===pallid&&['light','invisibility'].includes(id)||
    psionic.has(group)&&id==='mage-hand';
}
function apply(g,o,p,{cantrip,daily,grant,permitted,choose,books}){
  const k=g.id;
  check(supports(k)&&o.group===k&&equal(g,L.get(k))&&g.gate==='exact-lineage-and-variant'&&
    o.since===1&&o.verified===true&&p.actor===o.actor&&books.includes(g.source),'authority');
  const fields=['actor','group','verified','since'];
  if(k===moon)fields.push('descent','choice','picks');
  if(selectable.has(k))fields.push('ability');
  check(Object.keys(o).every(key=>fields.includes(key)),'unexpected selection');
  if(k===moon){
    const [row]=g.routes;
    check(['moon','sun'].includes(o.descent)&&o.choice==='cantrip'&&row.ability==='int','descent choice');
    choose(row,o.picks);
    cantrip(row,o.picks[0]);
    return;
  }
  if(k===triton)check(g.inherits==='race-vgm-triton'&&books.includes('vgm')&&
    equal(g.routes,L.get(g.inherits).routes),'inherited source');
  if(selectable.has(k))check(['int','wis','cha'].includes(o.ability)&&
    g.routes.every(row=>row.ability.choose.includes(o.ability)),'ability');
  for(const route of g.routes){
    if(route.min>p.level)continue;
    const row=selectable.has(k)?{...route,ability:o.ability}:route;
    for(const id of row.spells){
      if(withheld(k,id))continue;
      const spell=permitted(id);
      if(!spell.level){cantrip(row,id);continue}
      const rank=row.castRank??spell.level;
      daily(row,id,rank,short.has(k)?'short':'long');
      if(!selectable.has(k))continue;
      // WBTW and VRGR also allow ordinary slots. Retain this origin's
      // ability. Exclude spell-specific pools, Mystic Arcanum and items.
      for(const [pool,b] of Object.entries(p.pools)){
        if(b.spell!==null||b.rank<spell.level||!(/^(slot-[1-7]|pact)$/.test(pool)))continue;
        grant(row,id,'slot',b.rank,pool);
      }
    }
  }
}
function components(p,g,spec){
  const k=g.provider;
  const all=psionic.has(k);
  if(!all&&![pallid,lotus].includes(k))return spec;
  const route=L.get(k).routes.find(t=>t.spells.includes(g.id));
  const key=k+'-'+g.id,pool=p.pools[key];
  check(route&&route.min<=p.characterLevel&&!withheld(k,g.id)&&g.stat===route.ability&&
    g.mode==='use'&&g.pool===key&&pool?.spell===g.id&&pool.rank===g.rank&&
    pool.remaining===1&&pool.max===1&&pool.reset==='long'&&A.funding(p,g.id).some(t=>equal(t,g)),
    'unfunded component exception');
  const out=structuredClone(spec);
  delete out.material;
  if(all){delete out.verbal;delete out.somatic}
  return out;
}
module.exports=Object.freeze({supports,apply,components});
