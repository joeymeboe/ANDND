'use strict';
// Host-only query against a validated grouped encounter. The caller owns
// action timing, effect eligibility, selection counts and payment.
const turns=require('../../encounter-turns.cjs');
const placement=require('../../encounter-placement.cjs');
const {canSee}=require('../../dm-house-events43.cjs');

const living=(s,k)=>s.members[k]?.status==='alive'&&s.sheets[k]?.hp>0&&s.members[k].position;
const invisible=(s,k)=>s.buffs?.some(v=>v.spell==='invisibility'&&v.target===k&&v.left>0)||
  s.concentrations?.some(v=>v.spell==='invisibility'&&v.targets.includes(k));

// partyFeet verifies the line but doesn't report cover. On a two-member
// party's line only witnessed enemy footprints can provide creature cover.
function allyCover(s,k,t){
  const f=s.fight,g=placement.grid(f);
  const units=f.hp.flatMap((hp,i)=>hp>0&&f.origins[i]?
    turns.visibleCells(s,k,i).map(p=>({...p,id:turns.foeId(i)})):[]);
  return g.sight({units},placement.pos(s.members[k].position),placement.pos(s.members[t].position)).cover;
}

/**
 * spec.kind is 'self', 'ally' (other party member) or 'hostile'.
 * spec.range is inclusive feet, 'touch' or 'reach' (both 5 feet here).
 * Only self can omit range. spec.sight=true requires sight even for self.
 * Other targets always require actual sight, even for a touch power.
 * Returns {id,feet,cover} rows in encounter order. IDs match the combat
 * projection. No origins, hidden units, HP, or command keys leave this query.
 */
function targets(s,spec){
  const f=s?.fight,k=s?.actor;
  if(!f?.field||f.board||!f.party.includes(k)||!living(s,k)||!spec)return [];
  const {kind,range,sight}=spec;
  if(sight!==undefined&&typeof sight!=='boolean')return [];
  const max=range==='touch'||range==='reach'?5:range===undefined&&kind==='self'?0:range;
  if(!Number.isSafeInteger(max)||max<0)return [];
  if(kind==='self')return !sight||canSee(s,k)?[{id:k,feet:0,cover:0}]:[];
  if(kind==='ally'){
    if(!canSee(s,k))return [];
    return f.party.flatMap(id=>{
      if(id===k||!living(s,id)||invisible(s,id))return [];
      const feet=turns.partyFeet(s,k,id);
      if(!feet||feet>max)return [];
      return [{id,feet,cover:allyCover(s,k,id)}];
    });
  }
  if(kind!=='hostile')return [];
  return f.hp.flatMap((hp,i)=>{
    if(!(hp>0)||!f.origins[i]||!turns.visible(s,k,i))return [];
    const feet=turns.feet(s,k,i);
    if(!feet||feet>max)return [];
    return [{id:turns.foeId(i),feet,cover:turns.cover(s,k,i)}];
  });
}
module.exports={targets};
