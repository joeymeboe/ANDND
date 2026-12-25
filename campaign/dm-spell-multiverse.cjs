'use strict';
// MPMM pp. 5–36. Keep earlier and later treatments of the same lineage
// separate. These extra class slots are funding choices, never learned spells.
const {isDeepStrictEqual:equal}=require('node:util');
const A=require('./spell-access.cjs');
const origins=new Set(['aarakocra','aasimar','deep-gnome','fairy','firbolg','githyanki','githzerai',
  'kobold','triton','yuan-ti','genasi-air','genasi-water','genasi-fire','genasi-earth','duergar']);
const hands=new Set(['githyanki','githzerai']);
const waive=new Map([['duergar',['enlarge-reduce','invisibility']],
  ['aarakocra',['gust-of-wind']],['deep-gnome',['nondetection']],
  ['genasi-air',['feather-fall','levitate']],['genasi-water',['water-walk']],
  ['genasi-earth',['pass-without-trace']],['genasi-fire',['flame-blade']]]);
function supports(k){return k.startsWith('race-mpmm-')&&origins.has(k.slice(10))}
function need(v){if(!v)throw Error('Unavailable multiverse lineage.')}
function apply(g,o,p,{choose,cantrip,grant,daily,permitted}){
  const key=g.id.slice(10);
  need(supports(g.id)&&g.id===o.group&&o.actor===p.actor&&o.since===1&&
    o.verified===true&&g.source==='mpmm'&&g.gate==='exact-lineage-and-variant');
  const fields=['group','actor','since','verified','ability'];
  if(key==='kobold')fields.push('picks','legacy');
  need(Object.keys(o).every(k=>fields.includes(k))&&['int','wis','cha'].includes(o.ability)&&
    g.routes.every(t=>t.ability.choose.includes(o.ability)));
  // The publication specifies Charisma for Light Bearer, overriding
  // the generic three-stat index entry.
  if(key==='aasimar')need(o.ability==='cha');
  if(key==='kobold'){
    const r=g.routes[0];
    need(o.legacy==='draconic-sorcery');
    choose(r,o.picks);
    const row=permitted(o.picks[0]);
    need(row.level===0&&row.classes.includes('sorcerer')&&!row.tags.includes('restricted'));
    cantrip({...r,ability:o.ability},row.id);
    return;
  }
  for(const t of g.routes){
    if(t.min>p.level)continue;
    const r={...t,ability:o.ability};
    for(const id of t.spells){
      // Require a separate targeting/effect adapter for these exceptions.
      if(hands.has(key)&&id==='mage-hand'||key==='yuan-ti'&&id==='animal-friendship')continue;
      const s=permitted(id);
      need(!s.tags.includes('restricted'));
      if(!s.level){cantrip(r,id);continue}
      need(t.access==='special-use');
      daily(r,id,s.level);
      for(const [pool,b] of Object.entries(p.pools))
        if(b.spell===null&&b.rank>=s.level&&/^(slot-[1-7]|pact)$/.test(pool))
          grant(r,id,'slot',b.rank,pool);
    }
  }
}
function components(p,g,spec){
  const key=g.provider.slice(10);
  const silent=hands.has(key);
  if(!silent&&!waive.get(key)?.includes(g.id))return spec;
  need(supports(g.provider)&&['slot','use'].includes(g.mode)&&
    A.funding(p,g.id).some(t=>equal(t,g)));
  const next=structuredClone(spec);
  delete next.material;
  if(silent){delete next.verbal;delete next.somatic}
  return next;
}
module.exports=Object.freeze({supports,apply,components});
