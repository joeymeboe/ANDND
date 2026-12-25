'use strict';
// A selected physical item projects one spell at a time. All its ranks
// debit the same item. Rebuild the projection whenever the host state changes.
const fs=require('node:fs'),crypto=require('node:crypto');
const L=require('./dm-spell-lists.cjs');
const {dice}=require('./spell-engine/rolls.cjs');
const check=(b,m)=>{if(!b)throw Error('Wand: '+m)};
const path=require.resolve('./dm-spell-conditions.json'),buffer=fs.readFileSync(path);
const sha256=crypto.createHash('sha256').update(buffer).digest('hex');
check(sha256==='44a63958c542dcc6da7ec30124ea43a614632d514344488f7acf0d0abae2297c','conditions');
const data=JSON.parse(buffer),index=require('./dm-spell-grants.json');
check(data.grantSha256===L.digest,'grant revision');
const rules=new Map();
for(const r of data.rows.filter(r=>r.disposition==='conditional')){
  check(r.authority==='held-attuned-wand'&&r.attune==='spellcaster'&&r.action==='action','origin');
  const g=index.groups.find(g=>g.id===r.id);
  check(g?.source==='dmg'&&g.attune==='restricted','source');
  const spells={};
  for(const t of g.routes){
    check(t.usage[0]==='charges'&&t.spells.length===1,'cost');
    const id=t.spells[0];
    spells[id]=Number(t.usage[1]);
  }
  rules.set(g.id,{...r,spells});
}
// Base ranks of the eight spells in the pinned wand rules below. This
// shared authority import must not pull the authoring book into reader 9.
const levels=new Map([['detect-magic',1],['magic-missile',1],['hold-person',2],['hold-monster',5],
  ['fireball',3],['lightning-bolt',3],['polymorph',4],['web',2]]);
for(const [group,die,bonus,last] of [['dmg-item-281',3,0,false],['dmg-item-282',6,1,true]]){
  const t=L.get(group).routes[0];
  rules.set(group,{max:t.maxCharges,dc:null,extraPerRank:t.perAdditionalRank||0,
    renewal:['dawn',die,bonus],lastCharge:last?[20,1]:null,spells:{[t.spells[0]]:t.firstCharge}});
}
for(const r of rules.values())for(const id of Object.keys(r.spells))check(levels.has(id),'unknown rank');
function lookup(item){
  const r=rules.get(item?.group);
  check(r&&typeof item.instance==='string'&&/^[a-z][a-z0-9-]{0,45}$/.test(item.instance)&&
    Number.isSafeInteger(item.remaining)&&item.remaining>=0&&item.remaining<=r.max&&!item.destroyed,'item');
  return r;
}
function rights(item,actor){
  const r=lookup(item);
  check(['hero','ally'].includes(actor)&&item.holder===actor&&item.held===true,'holder');
  if(r.attune)check(item.attunedTo===actor&&item.attunementVerified===true&&item.spellcasterVerified===true,'attunement');
  return r;
}
function offers(item,actor){
  const r=rights(item,actor),pool='item-'+item.instance;
  const choices=[];
  for(const [id,cost] of Object.entries(r.spells)){
    const base=levels.get(id);
    for(let rank=base;rank<=(r.extraPerRank?7:base);rank++){
      const charges=cost+(rank-base)*r.extraPerRank;
      if(charges>item.remaining)break;
      choices.push({id,mode:'use',pool,provider:pool,rank,charges,stat:'item',dc:r.dc,
        attack:null,itemInstance:item.instance});
    }
  }
  return choices;
}
function project(p,item,id){
  const r=rights(item,p.actor),key='item-'+item.instance;
  const grants=offers(item,p.actor).filter(g=>g.id===id);
  check(p.edition==='6d41e6897a3c92b87ca28814f474dbaa4b77927757e1885e8fa2b22e1dc73a8f'&&
    grants.length&&!Object.hasOwn(p.pools,key)&&!p.grants.some(g=>g.itemInstance===item.instance),'projection');
  const out=structuredClone(p);
  out.pools[key]={max:r.max,remaining:item.remaining,spell:id,rank:levels.get(id),reset:'never'};
  out.grants.push(...grants);
  return out;
}
function exempt(s,actor,grant,debit){
  if(!grant.itemInstance)return false;
  const group=s.spellItems?.filter(i=>i.instance===grant.itemInstance);
  check(group?.length===1,'unique instance');
  const item=group[0],g=offers(item,actor).find(x=>x.id===grant.id&&x.rank===grant.rank);
  check(g&&Object.keys(g).every(k=>grant[k]===g[k])&&item.remaining===debit.before&&
    debit.pool===g.pool&&debit.units===g.charges&&debit.after===debit.before-g.charges,'changed payment');
  return true;
}
// The caller supplies adjacent trusted profiles as part of ONE transaction.
// Clear the selected projection and rebuild the next menu from the returned item.
function settle(items,before,after,q,draw){
  const grant=before.grants.find(g=>g.id===q.id&&g.provider===q.provider&&g.rank===q.rank&&g.mode===q.mode);
  check(grant?.itemInstance&&before.actor===q.actor&&after.actor===q.actor&&before.edition===after.edition,'payment');
  const key=grant.pool;
  const debit={pool:key,before:before.pools[key].remaining,after:after.pools[key].remaining,units:grant.charges};
  exempt({spellItems:items},q.actor,grant,debit);
  const next=structuredClone(items),item=next.find(i=>i.instance===grant.itemInstance),r=lookup(item);
  item.remaining=debit.after;
  let last=null;
  if(!item.remaining&&r.lastCharge){
    last=dice(draw,r.lastCharge[0],1).sum;
    if(last===r.lastCharge[1])item.destroyed=true;
  }
  const caster=structuredClone(after);
  delete caster.pools[key];caster.grants=caster.grants.filter(g=>g.pool!==key);
  return {items:next,caster,last};
}
// Dawn is an authorized world boundary. A rest, transfer or resume never
// implies it. The same ordinal cannot yield another recharge.
function recharge(item,event,draw){
  const r=lookup(item);
  check(event.kind==='dawn'&&event.verified===true&&event.instance===item.instance&&
    Number.isSafeInteger(event.day)&&event.day>=0&&event.day>(item.lastDawn??-1),'dawn');
  const next=structuredClone(item);next.lastDawn=event.day;
  const roll=item.remaining===r.max?null:dice(draw,r.renewal[1],1,r.renewal[2]);
  if(roll)next.remaining=Math.min(r.max,next.remaining+roll.sum);
  return {item:next,roll};
}
module.exports=Object.freeze({sha256,offers,project,exempt,settle,recharge});
