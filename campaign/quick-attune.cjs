'use strict';
// Offline adapter for complete, trusted host ledgers only. House inventories
// currently have neither a complete bond register nor per-instance clearance.
// Never construct a ledger from a client, a sheet count or a displayed label.
const W=require('./dm-spell-wands.cjs'),{isDeepStrictEqual:same}=require('node:util');
const groups=new Set(require('./dm-spell-conditions.json').rows.filter(t=>
  t.authority==='held-attuned-wand'&&t.attune==='spellcaster'&&t.disposition==='conditional').map(t=>t.id));
const uint=n=>Number.isSafeInteger(n)&&n>=0;
// Rebuild an actor's private view of the ledger at each use. The slot is
// occupied until an authoritative ending, even when the benefit is suspended.
// Switching timing off cannot release a bond or strip an existing benefit.
function usable(i,k){
 return i.owner===k&&i.holder===k&&i.held===true&&i.identified===true&&
   i.quantity===1&&!i.destroyed&&!i.retired&&groups.has(i.group)&&
   i.spellcasterVerified===true&&i.propertiesActive===true;
}
function account(s,h,k){
 const items=h?.spellItems,limit=h?.limits?.[k];
 if(!['hero','ally'].includes(k)||!s?.members?.[k]||!uint(limit)||!uint(h?.revision)||
    h.complete!==true||!Array.isArray(items))return null;
 const seen=new Set(),types=new Set(),routes=[];
 for(const i of items){
   if(!i||typeof i.instance!=='string'||!/^[a-z][a-z0-9-]{0,45}$/.test(i.instance)||
      seen.has(i.instance)||![null,'hero','ally'].includes(i.attunedTo)||
      i.attunementVerified!==(i.attunedTo!==null))return null;
   seen.add(i.instance);
   if(i.attunedTo!==k)continue;
   if(!i.group||typeof i.group!=='string'||types.has(i.group))return null;
   types.add(i.group);
   if(s.members[k].status!=='alive'||!usable(i,k))continue;
   try{routes.push(...W.offers(i,k))}catch{return null}
 }
 if(types.size>limit)return null;
 return {actor:k,revision:h.revision,used:types.size,slots:limit-types.size,routes};
}
function eligible(s,h,instance){
 const k=s.actor,p=h?.rulePreferences,items=h?.spellItems;
 if(h?.ruleEffects!==1||p?.v!==1||!uint(p.revision)||p.values?.quickAttune!==true||
    s.members?.[k]?.status!=='alive'||s.pending||s.ending||s.withdrawn||!uint(s.clock))return null;
 const ledger=account(s,h,k);
 if(!ledger)return null;
 const item=items.find(i=>i.instance===instance);
 if(!item||!usable(item,k))return null;
 const remove=item.attunedTo===k;
 if(remove?(item.voluntaryRelease!==true||s.fight):
    (item.attunedTo!==null||item.bondAllowed!==true||!ledger.slots||
     items.some(i=>i.attunedTo===k&&i.group===item.group)))return null;
 // Validate the pinned item record using the same parser as the caster.
 try{W.offers({...item,attunedTo:k,attunementVerified:true},k)}catch{return null}
 return {actor:k,instance,group:item.group,ruleRevision:p.revision,revision:h.revision,
   slots:ledger.slots,kind:remove?'release':'attune',seconds:remove?600:s.fight?0:6};
}
function offer(s,h,instance){
 if(h?.work)return null;
 const q=eligible(s,h,instance);
 if(!q)return null;
 const f=s.fight,k=q.actor;
 if(!f)return {...q,clock:s.clock};
 // Room turns only. Never trust a second action flag on the item ledger.
 const e=f.effects?.[k];
 if(f.board||f.reaction||f.strikeChoice||f.volley||f.used!==false||
    !e||e.surprised||e.frozen||!(s.sheets?.[k]?.hp>0)||
    !Array.isArray(f.party)||!f.party.includes(k)||!Array.isArray(f.order)||
    !uint(f.index)||f.order[f.index]!==k||!uint(f.round)||!f.round||
    typeof f.slot!=='string'||!f.slot||!uint(s.revision)||
    f.place!==s.members[k].place||!Array.isArray(f.hp)||!f.hp.some(n=>n>0))return null;
 return {...q,clock:s.clock,encounter:f.slot,round:f.round,index:f.index,sceneRevision:s.revision};
}
function set(item,k){item.attunedTo=k;item.attunementVerified=k!==null}
function commit(s,h,q){
 if(!q||!same(q,offer(s,h,q.instance)))throw Error('Unavailable bond');
 const next=structuredClone(h),state=structuredClone(s),rows=[];
 next.revision++;
 if(q.kind==='release'){
   if(!uint(q.clock+600))throw Error('Invalid deadline');
   next.work={...q,deadline:q.clock+600,revision:next.revision};
 }else{
   if(state.fight)state.fight.used=true;
   else require('./dm-house-events43.cjs').tick(state,q.seconds,rows);
   set(next.spellItems.find(i=>i.instance===q.instance),q.actor);
 }
 return {state,next,rows};
}
// Called by the trusted clock at event boundaries and the exact deadline.
// Cancellation keeps elapsed time. A missed deadline never backdates a grant.
function observe(s,h,revision,cancel=false){
 const w=h.work;
 if(!w||revision!==w.revision)return h;
 const q=eligible(s,h,w.instance);
 if(!cancel&&w.kind==='release'&&w.seconds===600&&uint(w.clock)&&q?.kind==='release'&&q.actor===w.actor&&q.group===w.group&&
    q.ruleRevision===w.ruleRevision&&q.revision===w.revision&&
    s.clock>=w.clock&&w.deadline===w.clock+600&&s.clock<=w.deadline){
   if(s.clock<w.deadline)return h;
 }else cancel=true;
 const next=structuredClone(h);
 if(!cancel)set(next.spellItems.find(i=>i.instance===w.instance),null);
 delete next.work;next.revision++;
 return next;
}
// This entry owns the clock for a single authorized uninterrupted interval.
// Call observe instead if another consumer already advanced the clock.
// Host must split at any new encounter, policy, custody or authority event.
function advance(s,h,revision,clock,seconds){
 const w=h?.work;
 if(!w||w.revision!==revision||s.clock!==clock||!uint(seconds)||seconds===0||
    !uint(w.deadline)||seconds>w.deadline-s.clock||observe(s,h,revision)!==h)
   throw Error('Unavailable release interval');
 const state=structuredClone(s),rows=[];
 require('./dm-house-events43.cjs').tick(state,seconds,rows);
 return {state,next:observe(state,h,revision),rows};
}
module.exports={offer,commit,observe,account,advance};
