// Only the selected item or award is projected into the caster. A preview
// holds no physical debit. Settlement and the paid cast share a journal entry.
'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const {settleItem}=require('./dm-spell-rights.cjs');
const {funding}=require('./spell-access.cjs');
const Staff=require('./dm-spell-staff.cjs');
const Wands=require('./dm-spell-wands.cjs');
const Awards=require('./dm-spell-awards.cjs');
const staffs=new Set(require('./dm-spell-staff.json').rows.map(row=>row.id));
function check(ok){if(!ok)throw Error('This item is no longer ready.')}
const source=q=>q.mode==='use'&&/^(?:item|staff|award)-/.test(q.provider);
function matches(g,q){
  return g.id===q.id&&g.provider===q.provider&&g.rank===q.rank&&g.mode===q.mode;
}
function offers(s,id){
  const p=s.casters[s.turn.active],rows=[];
  for(const item of s.spellItems??[]){
    if(item.holder!==p.actor||!item.held||item.destroyed||item.retired||item.propertiesActive===false)continue;
    if(p.grants.some(g=>g.itemInstance===item.instance||g.staffInstance===item.instance))continue;
    // An ordinary item, an unverified attunement or an ineligible class
    // supplies no extra route. Other class and item choices stay independent.
    try{
      const grants=staffs.has(item.group)?Staff.offers(p,item):Wands.offers(item,p.actor);
      rows.push(...grants.filter(g=>g.id===id));
    }catch{continue}
  }
  if(s.awardsActive===true&&!p.grants.some(g=>g.award)){
    for(const {proof,state} of s.spellAwards??[]){
      if(state.actor!==p.actor)continue;
      try{rows.push(...Awards.offers(proof,state,p.actor).filter(g=>g.id===id))}
      catch{continue}
    }
  }
  return rows;
}
function project(s,q){
  if(!source(q))return s;
  const actor=q.actor,p=s.casters[actor];
  if(funding(p,q.id).some(g=>matches(g,q)))return s;
  const list=offers(s,q.id).filter(g=>matches(g,q));
  check(list.length===1);
  const [g]=list;
  let profile;
  if(g.provider.startsWith('award-')){
    const {proof,state}=s.spellAwards.find(r=>r.state.instance===g.instance);
    profile=Awards.project(p,proof,state,g);
  }else{
    const item=s.spellItems.find(i=>i.instance===(g.staffInstance??g.itemInstance));
    profile=(g.staffInstance?Staff:Wands).project(p,item,q.id);
  }
  return {...s,casters:{...s.casters,[actor]:profile}};
}
function checkPlan(s,q,debit){
  const grant=funding(s.casters[q.actor],q.id).find(g=>matches(g,q));
  check(grant&&grant.pool===debit.pool&&debit.when==='confirmation');
  if(grant.award)check(equal(Awards.price(s,q.actor,grant,debit),debit.award));
  else check((grant.staffInstance?Staff:Wands).exempt(s,q.actor,grant,debit));
}
function pay(s,next,q,draw,base=s){
  const actor=q.actor,before=s.casters[actor],after=next.casters[actor];
  const grant=funding(before,q.id).find(g=>matches(g,q));
  check(grant&&next.revision===s.revision+1&&!next.pending&&
    equal(next.interrupt?.choice??next.last?.choice,q));
  if(grant.award)return Awards.settle(s,next,q).state;
  check(equal(s.spellItems,next.spellItems));
  // Keep the persisted detection wand projection on earlier reader snapshots.
  if(s===base&&!grant.staffInstance&&q.id==='detect-magic'){
    const receipt=settleItem(s.spellItems,before,after,q);
    check(receipt.items.some(i=>i.instance===grant.itemInstance&&i.group==='dmg-item-281'));
    return {...next,spellItems:receipt.items};
  }
  const {items,caster}=(grant.staffInstance?Staff:Wands).settle(s.spellItems,before,after,q,draw);
  if(s!==base)check(equal(caster,base.casters[actor]));
  return {...next,spellItems:items,casters:{...next.casters,[actor]:caster}};
}
module.exports={offers,source,project,checkPlan,pay};
