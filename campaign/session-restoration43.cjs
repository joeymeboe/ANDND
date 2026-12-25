'use strict';
// Room combat owns these two conditions. The tactical board and field
// have separate lifecycles and cannot gain a condition from this reader.
const {isDeepStrictEqual:same}=require('node:util');
const {Characters:C}=require('./game-runtime.cjs');
const {check}=require('./rules-expansion/record.cjs');
const E=require('./dm-house-events43.cjs');
const id='lesser-restoration';
const names={poisoned:'poisoning',paralyzed:'paralysis'};

function touch(s,k,t,zone){
  if(t===k)return true;
  if(s.fight.field)return E.canSee(s,k)&&require('./encounter-turns.cjs').partyFeet(s,k,t)===5;
  const from=s.members[k].position,to=s.members[t].position;
  if(!from||!to||from[0]!==to[0]||Math.abs(from[1]-to[1])+Math.abs(from[2]-to[2])!==1||
     !E.canSee(s,k))return false;
  const g=zone(s.fight.place);
  const linked=(a,b)=>g.cells.some(c=>!c.solid&&same(c.at,a)&&c.neighbors.some(n=>same(n,b)));
  return g?.status==='measured'&&linked(from,to)&&linked(to,from);
}
function plans(s,zone){
  const f=s.fight,k=s.actor,a=s.sheets[k];
  if(!f||f.board||f.reaction||f.used||s.pending||s.ending||s.withdrawn||
     f.order?.[f.index]!==k||!f.party.includes(k)||f.effects[k].frozen||f.effects[k].surprised||
     a.creator!==2||a.cards||!a.prepared.includes(id))return [];
  const available=t=>s.members[t].status==='alive'&&(f.field||s.members[t].place===f.place)&&
    !s.members[t].emerged&&!s.members[t].fallen&&s.sheets[t].hp>0;
  if(!available(k))return [];
  const p=C.profile(a);
  if(!p.prepared.includes(id))return [];
  const slots=a.slots.flatMap((n,i)=>i>=1&&n>0&&n<=p.maxSlots[i]?[i+1]:[]);
  const out=[];
  if(!slots.length)return out;
  for(const t of f.party){
    if(!available(t))continue;
    const e=f.effects[t],conditions=[];
    // A failed stench save sets poisoned. The attack rider's paralysis
    // counter is separate. Ending the former never earns stench immunity.
    if(e.poisoned===true)conditions.push('poisoned');
    if(Number.isInteger(e.frozen)&&e.frozen>0)conditions.push('paralyzed');
    if(!conditions.length||!touch(s,k,t,zone))continue;
    for(const condition of conditions)for(const slot of slots)
      out.push({action:id,key:t,condition,slot});
  }
  return out;
}
function options(s,zone,choice){
  for(const {key,condition,slot} of plans(s,zone)){
    const target=key===s.actor?'Yourself':s.sheets[key].name;
    choice(id,key,'Lesser Restoration · '+target+' · End '+names[condition]+
      ' · Action · Slot '+slot,{condition,slot});
  }
}
function cast(s,cmd,zone,rows){
  check(plans(s,zone).some(plan=>same(plan,cmd)));
  const {key:t,slot,condition}=cmd,k=s.actor,f=s.fight;
  s.sheets[k].slots[slot-1]--;
  f.used=true;
  if(condition==='poisoned')f.effects[t].poisoned=false;
  else f.effects[t].frozen=0;
  E.effect(rows,'battle.'+id,t,k===t?[k]:[k,t],
    'Lesser Restoration ends '+names[condition]+' for '+s.sheets[t].name+'.',
    {actor:k,target:t,condition,slot});
}
module.exports={id,options,cast,touch};
