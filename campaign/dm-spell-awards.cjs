'use strict';
// Only an already earned supernatural gift can be redeemed. DMG 2014,
// pp. 228 and 232. Award identity is stable across saves and level changes.
const {isDeepStrictEqual:equal}=require('node:util');
const L=require('./dm-spell-lists.cjs');
const check=(v,k)=>{if(!v)throw Error('Award: '+k)};
const rules=[
 [468,1,'short',[['misty-step',2,1]]],
 [469,null,'never',[['burning-hands',1,0,15]]],
 [470,null,'never',[['thunderwave',1,0,15]]],
 [473,3,'never',[['conjure-animals',3,1]]],
 [475,3,'never',[['darkvision',2,1]]],
 [481,6,'never',[['greater-restoration',5,4],['lesser-restoration',2,2]]]
];
const table=new Map(rules.map(([n,max,reset,entries])=>['dmg-reward-'+n,{max,reset,entries}]));
const token=v=>typeof v==='string'&&/^[a-z][a-z0-9-]{0,43}$/.test(v);
function issued(proof){
  const {group,actor,instance,revision,verified}=proof,r=table.get(group);
  check(r&&token(instance)&&['hero','ally'].includes(actor)&&revision===L.digest&&verified===true,'receipt');
  return {actor,instance,revision,group,remaining:r.max,serial:0,retired:false,lastRest:null};
}
function restore(proof,b){
  const init=issued(proof);
  for(const key of ['actor','instance','revision','group'])check(init[key]===b[key],'owner');
  check(Number.isSafeInteger(b.serial)&&b.serial>=0&&typeof b.retired==='boolean','serial');
  const r=table.get(b.group);
  check(r.max===null?b.remaining===null:Number.isSafeInteger(b.remaining)&&b.remaining>=0&&b.remaining<=r.max,
    'charges');
  check(b.retired===(r.reset==='never'&&b.remaining===0),'retirement');
  return r;
}
function offers(proof,b,actor){
  const r=restore(proof,b);
  check(actor===proof.actor,'recipient');
  if(b.retired)return [];
  return r.entries.filter(([,,n])=>n===0||n<=b.remaining).map(([id,rank,units,dc=null])=>({
    actor,instance:b.instance,serial:b.serial,group:b.group,id,rank,units,dc,
    components:false,time:'action',provider:'award-'+b.instance,mode:'use'}));
}
function match(proof,b,q){
  check(offers(proof,b,q.actor).some(x=>equal(x,q)),'changed request');
}
function pay(proof,b,q){
  const rule=restore(proof,b);
  match(proof,b,q);
  const next=structuredClone(b);
  if(q.units)next.remaining-=q.units;
  next.retired=rule.reset==='never'&&next.remaining===0;
  next.serial++;
  return next;
}
function recover(proof,b,e){
  check(restore(proof,b).reset==='short'&&e.kind==='short'&&e.verified===true&&e.actor===b.actor&&
    e.instance===b.instance&&e.complete===true&&Number.isSafeInteger(e.ordinal)&&e.ordinal>=0&&
    e.ordinal>(b.lastRest??-1)&&e.serial===b.serial,'rest receipt');
  return {...b,remaining:1,lastRest:e.ordinal,serial:b.serial+1};
}
// Only one genuine payment can be projected. Keep it separate from the
// character's permanent grants and the ordinary rest ledger. A preflight
// against the current host receipt prices the selected gift's actual units.
function project(p,proof,b,q,specialActivations=false){
  match(proof,b,q);
  check(p.actor===b.actor&&p.edition==='6d41e6897a3c92b87ca28814f474dbaa4b77927757e1885e8fa2b22e1dc73a8f'&&
    !p.grants.some(g=>g.award)&&!Object.hasOwn(p.pools,q.provider),'actor');
  check(q.id!=='misty-step'||specialActivations===true,'activation override');
  const out=structuredClone(p),pool=q.units?q.provider:null;
  if(pool)out.pools[pool]={max:1,remaining:1,spell:q.id,rank:q.rank,reset:'never'};
  out.grants.push({id:q.id,rank:q.rank,mode:'use',provider:q.provider,stat:'award',
    attack:null,dc:q.dc,pool,award:structuredClone(q),...(q.id==='misty-step'?{activation:'action'}:{})});
  return out;
}
function price(s,actor,grant,debit){
  const q=grant.award,rows=s.spellAwards?.filter(x=>x.state.instance===q.instance);
  check(rows?.length===1&&q.actor===actor,'authority');
  const {proof,state}=rows[0];match(proof,state,q);
  check(q.id==='misty-step'?grant.activation==='action':!Object.hasOwn(grant,'activation'),'award timing');
  const p=s.casters[actor];
  check(p?.actor===actor&&p.grants.some(g=>equal(g,grant))&&grant.id===q.id&&grant.rank===q.rank&&
    grant.dc===q.dc&&grant.provider===q.provider&&grant.pool===(q.units?q.provider:null)&&
    grant.mode==='use'&&grant.stat==='award'&&s.awardsActive===true,'suppressed or stale');
  check(debit.pool===grant.pool&&debit.units===Number(q.units>0)&&
    debit.before===(q.units?1:null)&&debit.after===(q.units?0:null),'redemption');
  return {instance:q.instance,units:q.units,before:state.remaining,after:pay(proof,state,q).remaining};
}
function settle(s,paid,choice){
  check(choice.revision===s.revision&&paid.revision===s.revision+1&&
    equal(paid.interrupt?.choice??paid.last?.choice,choice)&&!s.interrupt&&!s.pending&&!paid.pending,
    'stale payment');
  const actor=choice.actor,p=s.casters[actor],after=paid.casters[actor];
  const g=p.grants.find(x=>x.award&&x.provider===choice.provider&&x.id===choice.id&&x.rank===choice.rank);
  check(g&&g.mode===choice.mode&&equal(s.spellAwards,paid.spellAwards)&&
    equal(require('./spell-access.cjs').spend(p,choice),after),'changed payment');
  const pool=g.pool;
  const cost=price(s,actor,g,{pool,units:pool?1:0,before:pool?p.pools[pool].remaining:null,
    after:pool?after.pools[pool].remaining:null});
  const updated=structuredClone(paid),u=updated.casters[actor],award=updated.spellAwards.find(
    item=>item.state.instance===cost.instance);
  award.state=pay(award.proof,award.state,g.award);
  if(pool)delete u.pools[pool];
  u.grants=u.grants.filter(x=>!x.award);
  return {state:updated,cost};
}
module.exports=Object.freeze({issued,offers,pay,recover,project,price,settle});
