'use strict';
// Optional second host hook when the caller still has the committed state.
// Narrow the ambiguous 'target' of an ordinary personal grant to a second
// visible party slot. A role, a label or a nearby point cannot do this alone.
const {isDeepStrictEqual:equal}=require('node:util');
const session=require('./magic-session.cjs');
const map=require('./magic-map.cjs');
const {canonical,hash}=require('../game/area.js');
const recipients=new Set(['mage-armor','jump','longstrider','sanctuary','aid','prayer-of-healing',
  'healing-word','cure-wounds','lay-on-hands','preserve-life','bardic-inspiration','blessing-of-the-trickster']);
function personal(view,state,before,dm){
  try{
    const choice=before?.pending;
    if(choice?.op!=='ability'||!recipients.has(choice.key?.id))return [];
    const {id,target}=choice.key,play=state.play,k=view.actor,t=k==='hero'?'ally':'hero';
    if(before.actor!==k||play.actor!==k||play.pending||before.fight||play.fight||
       !Number.isSafeInteger(before.revision)||play.revision!==before.revision+1||
       view.revision!==play.revision||before.play!==play.play||!['both',t].includes(target))return [];
    const ctx=map.identity(view);
    if(!ctx||view.frame.walk.party[1]?.slot!==t)return [];
    const head=dm.head(state);
    if(hash(canonical([play.play,play.revision,head]))!==ctx.stamp)return [];
    // Match room-walk's opaque key too. Do not attach after a relocation.
    const place=play.members[k].place;
    if(typeof place!=='string'||view.frame.walk.key!==hash(JSON.stringify([play.play,k,place])).slice(0,16))return [];
    for(const slot of [k,t]){
      const a=before.members[slot],b=play.members[slot];
      if(a.place!==place||b.place!==place||a.status!=='alive'||b.status!=='alive'||a.emerged||b.emerged||
         !Array.isArray(a.position)||!equal(a.position,b.position))return [];
    }
    const rows=dm.resolve(state,{play:play.play,edition:dm.revision,rules:dm.rules,revision:play.revision,head});
    const ok=rows.filter(r=>r.line&&r.cause==='personal.'+id&&r.target===(target==='both'?k:t)&&
      r.audience?.includes(k)&&r.audience.includes(t)&&r.data?.actor===k&&r.data.id===id&&r.data.target===target);
    if(ok.length!==1||!equal(session.project(view,play,before,rows),view.magic))return [];
    const art=session.binding(id);
    const candidates=view.magic.events.filter(c=>c.from==='actor'&&c.to==='target'&&c.phase==='cast'&&
      c.count===1&&c.kind===art?.kind&&c.material===art.material&&map.supportsActor(c.kind));
    if(candidates.length!==1||dm.head(state)!==head)return [];
    return [{...ctx,id:candidates[0].id,phase:'cast',mode:'recipient',slot:t,disclosed:true}];
  }catch{return []}
}
module.exports=Object.freeze({personal});
