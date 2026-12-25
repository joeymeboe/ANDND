'use strict';
// This is a creature rule only. Use the physical reader separately for
// clear lines, cover and range. Callers qualify any range-limited senses.
const enabled=()=>require('./dm-house-crossings43.cjs').version()>=3;
const includes=(ids,k)=>Array.isArray(ids)&&ids.includes(k);
function inspect(observer,subject,context={}){
  if(!observer||!subject||observer.active===false||subject.active===false||
     (require('./dm-house-crossings43.cjs').version()>=5&&
       (subject.dormant||subject.dead||observer.dormant||observer.dead)))
    return {visible:false,reason:'absent'};
  const sense=k=>observer[k]===true||context[k]===true;
  if((observer.blind||observer.blinded)&&!sense('blindsight'))return {visible:false,reason:'blind'};
  const reveal=context.reveal===true||subject.revealed===true||includes(subject.revealedTo,observer.id);
  // Outlining counters invisibility. It does not cancel a separate Hide
  // against this observer, or cure blindness. A reveal never edits an effect.
  if(!reveal&&(subject.hidden===true||includes(subject.hiddenFrom,observer.id)))
    return {visible:false,reason:'hidden'};
  if(!reveal&&subject.invisible&&!subject.outlined&&!sense('seeInvisible')&&!sense('blindsight')&&!sense('truesight'))
    return {visible:false,reason:'invisible'};
  return {visible:true,reason:reveal?'revealed':'visible'};
}
const visible=(observer,subject,context)=>inspect(observer,subject,context).visible;
function member(s,id){
  const m=s.members[id],f=s.fight,e=f?.effects?.[id]??{};
  if(!m||m.status!=='alive'||m.emerged||m.active===false||e.active===false)return {id,active:false};
  const invisible=m.invisible||e.invisible||[s.buffs,s.concentrations].some(rows=>
    rows?.some(b=>b.spell==='invisibility'&&b.left>0&&(b.target===id||includes(b.targets,id))));
  return {...m,...e,id,active:true,
    blind:m.conditions?.blinded?.until>s.clock||m?.canSee===false||m?.blind||e.blind||e.solarBlind>f?.round,invisible,
    outlined:m?.outlined||e.outlined||!!invisible&&require('./dm-house-events43.cjs').moonlit(s,id)};
}
const partyVisible=(s,observer,subject)=>observer===subject||!enabled()||visible(member(s,observer),member(s,subject));
const canObserve=(s,k)=>visible(member(s,k),{});
module.exports={canObserve,enabled,inspect,visible,member,partyVisible};
