'use strict';
// Trusted numeric-campaign adapter. No client-supplied factor, threshold,
// recipient or reward. Death House continues to use dm-house-awards43.
const {journal,check,integer,fields,key,list}=require('./record.cjs');
const safe=Number.MAX_SAFE_INTEGER;
function open(input){
 const contract=structuredClone(input);
 fields(contract,['campaign','levels','members','events']);
 const {campaign,levels,members,events}=contract;
 check(key(campaign));
 list(levels,1,20);
 check(levels[0]===0&&levels.every((v,i)=>integer(v,0,safe)&&(!i||levels[i-1]<v)));
 const seats=Object.keys(members);
 check(seats.length&&seats.every(id=>['hero','ally'].includes(id)&&integer(members[id],0,safe)));
 const level=x=>levels.filter(min=>x>=min).length;
 list(events,0,512);
 const byId=new Map();
 for(const event of events){
   fields(event,['id','kind','shares']);
   check(key(event.id)&&!byId.has(event.id)&&event.kind==='xp');
   const recipients=Object.keys(event.shares);
   check(recipients.length&&recipients.every(k=>seats.includes(k)&&integer(event.shares[k],0,safe)));
   byId.set(event.id,event.shares);
 }
 // The source campaign allocates base shares and any remainder before
 // multiplication. Cumulative XP survives reaching the level ceiling.
 return journal({reader:'xp.1',contract},()=>({
   enabled:false,policy:0,balances:{...members},queue:Object.fromEntries(seats.map(k=>[k,[]]))
 }),(s,q)=>{
   fields(q,['request','revision','policy','kind'],['enabled','event']);
   check(q.policy===s.policy);
   if(q.kind==='setting'){
     check(!Object.hasOwn(q,'event')&&typeof q.enabled==='boolean'&&s.enabled!==q.enabled);
     s.enabled=q.enabled;s.policy++;
     return {policy:s.policy,factor:s.enabled?2:1};
   }
   check(q.kind==='award'&&!Object.hasOwn(q,'enabled')&&byId.has(q.event));
   check(!s.entries.some(e=>e.command.event===q.event));
   const factor=s.enabled?2:1;
   const credits=Object.entries(byId.get(q.event)).map(([actor,base])=>{
     const old=s.balances[actor],credit=base*factor,total=old+credit;
     check(integer(credit,0,safe)&&integer(total,0,safe));
     s.balances[actor]=total;
     for(let n=level(old)+1;n<=level(total);n++)s.queue[actor].push(n);
     return {actor,base,factor,credit,total};
   });
   return {event:q.event,policy:s.policy,credits};
 });
}
module.exports={open};
