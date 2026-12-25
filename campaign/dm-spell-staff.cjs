'use strict';
// One selected staff projection per actor. Rebuild from the trusted item
// instance each time, including at-will effects at zero charges.
const fs=require('node:fs'),{createHash}=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const A=require('./spell-access.cjs'),W=require('./dm-spell-wands.cjs');
const {dice}=require('./spell-engine/rolls.cjs');
const check=(b,t)=>{if(!b)throw Error('Staff: '+t)};
const bytes=fs.readFileSync(require.resolve('./dm-spell-staff.json'));
const digest=createHash('sha256').update(bytes).digest('hex');
check(digest==='e5ae3935fb8b09f77bf6f1be57691f2b846e81df88f8e11a5250aa50136aa728','revision');
const data=JSON.parse(bytes);
check(data.conditions===W.sha256,'conditions');
const groups=new Map(data.rows.map(r=>[r.id,r]));
function rule(item){
  const r=groups.get(item?.group);
  check(r&&typeof item.instance==='string'&&/^[a-z][a-z0-9-]{0,44}$/.test(item.instance)&&
    !item.destroyed&&!item.retired&&Number.isSafeInteger(item.remaining)&&
    item.remaining>=0&&item.remaining<=r.max,'instance');
  return r;
}
function offers(p,item){
  const r=rule(item),actor=p.actor;
  check(p.edition==='6d41e6897a3c92b87ca28814f474dbaa4b77927757e1885e8fa2b22e1dc73a8f'&&
    ['hero','ally'].includes(actor)&&p.level===p.characterLevel&&r.classes.includes(p.cls)&&
    Number.isSafeInteger(p.attack)&&p.dc===p.attack+8&&['int','wis','cha'].includes(p.ability),'caster');
  check(item.holder===actor&&item.held===true&&item.attunedTo===actor&&
    item.attunementVerified===true&&item.propertiesActive===true,'rights');
  const provider='item-'+item.instance;
  return r.bindings.filter(([,id,rank,cost])=>cost<=item.remaining).map(([index,id,rank,cost])=>{
    const base={id,rank,mode:'use',staffInstance:item.instance,staffRoute:r.id+'/'+index,
      dc:p.dc,attack:p.attack+(id==='ray-of-enfeeblement'&&r.id==='dmg-item-237'?2:0)};
    if(['awaken','conjure-elemental'].includes(id))base.activation='action';
    if(cost===0)return {...base,provider:'staff-'+item.instance,stat:p.ability,pool:null};
    return {...base,provider,pool:provider,stat:'item',charges:cost,itemInstance:item.instance};
  });
}
function project(p,item,id,specialActivations=false){
  const grants=offers(p,item).filter(g=>g.id===id),key='item-'+item.instance;
  check(grants.length&&!Object.hasOwn(p.pools,key)&&
    !p.grants.some(g=>g.staffInstance||g.itemInstance===item.instance),'projection');
  check(!grants.some(g=>g.activation)||specialActivations===true,'activation timing');
  const next=structuredClone(p);
  if(grants[0].pool)next.pools[key]={max:rule(item).max,remaining:item.remaining,reset:'never',
    spell:id,rank:grants[0].rank};
  next.grants.push(...grants);
  return next;
}
function exempt(s,actor,grant,debit){
  if(!grant.staffInstance)return false;
  const xs=s.spellItems?.filter(i=>i.instance===grant.staffInstance);
  check(xs?.length===1,'unique instance');
  const p=s.casters[actor],item=xs[0];
  check(p.actor===actor&&offers(p,item).some(g=>equal(g,grant))&&
    A.funding(p,grant.id).some(g=>equal(g,grant)),'grant changed');
  const n=grant.charges??0;
  check(debit.pool===grant.pool&&debit.units===n&&debit.before===(n?item.remaining:null)&&
    debit.after===(n?item.remaining-n:null),'stale payment');
  return true;
}
function drawBonus(draw,[count,sides,bonus]){return dice(draw,sides,count,bonus)}
function settle(items,before,after,q,draw){
  const actor=before.actor;
  const grant=A.funding(before,q.id).find(g=>g.provider===q.provider&&g.mode===q.mode&&g.rank===q.rank);
  check(grant?.staffInstance&&actor===q.actor&&actor===after.actor&&before.edition===after.edition,'choice');
  const pool=grant.pool,units=grant.charges??0;
  const debit={pool,units,before:pool?before.pools[pool].remaining:null,after:pool?after.pools[pool].remaining:null};
  exempt({casters:{[actor]:before},spellItems:items},actor,grant,debit);
  check(equal(A.spend(before,q),after),'mismatched caster');
  const output=structuredClone(items),item=output.find(r=>r.instance===grant.staffInstance),r=rule(item);
  const caster=structuredClone(after);
  if(pool)delete caster.pools[pool];
  caster.grants=caster.grants.filter(g=>g.staffInstance!==item.instance);
  let last=null,surge=null;
  if(units){
    item.remaining=debit.after;
    if(!item.remaining){
      last=dice(draw,20,1).sum;
      if(last===1&&r.empty!=='none'){
        item.retired=r.empty;
        if(['destroy','vanish'].includes(r.empty))item.destroyed=true;
      }else if(last===20&&r.surge){
        surge=drawBonus(draw,r.surge);item.remaining=Math.min(r.max,surge.sum);
      }
    }
  }
  return {items:output,caster,last,surge};
}
function dawn(item,e,draw){
  const r=rule(item);
  check(e?.kind==='dawn'&&e.verified===true&&item.instance===e.instance&&
    Number.isSafeInteger(e.day)&&e.day>=0&&e.day>(item.lastDawn??-1),'renewal');
  const roll=item.remaining===r.max?null:drawBonus(draw,r.recharge);
  return {item:{...item,remaining:Math.min(r.max,item.remaining+(roll?.sum??0)),lastDawn:e.day},roll};
}
module.exports=Object.freeze({digest,offers,project,exempt,settle,dawn});
