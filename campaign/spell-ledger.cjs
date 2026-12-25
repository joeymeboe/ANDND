// Opt-in funding for the pinned reader. Records and balances are supplied
// together by the host. Never initialize fresh balances during a replay.
'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const Access=require('./dm-spell-funding.cjs');
const Rights=require('./dm-spell-rights.cjs');
const {spend}=require('./spell-access.cjs');
const Inventory=require('./spell-inventory.cjs');
function check(ok){if(!ok)throw Error('Casting history changed.')}
function host(s){
  const {revision,spellItems,spellAwards,awardsActive}=s;
  const {records,balances}=s.spellLedger;
  return {revision,records,balances,spellItems,spellAwards,awardsActive};
}
function attach(library,s,{records,balances}){
  check(!s.spellLedger&&records&&balances);
  const next={...s,spellLedger:structuredClone({records,balances})};
  for(const actor of ['hero','ally']){
    const {components,...profile}=next.casters[actor];
    check(components&&equal(profile,Access.restore(library,host(next),actor)));
  }
  return next;
}
function ledger(library){
  function routes(s,id){
    const who=s.turn.active;
    return Access.query(library,host(s),who,id).routes;
  }
  function route(s,q){
    check(q.actor===s.turn.active&&q.revision===s.revision);
    const choice=routes(s,q.id).find(r=>r.provider===q.provider&&r.rank===q.rank&&r.mode===q.mode);
    check(choice);
    return choice;
  }
  function project(s,q){
    const choice=route(s,q);
    const h=host(s),{components,...profile}=s.casters[q.actor];
    check(equal(profile,Access.restore(library,h,q.actor)));
    if(choice.kind==='personal')return s;
    check(!q.ready);
    const projected=Access.project(library,h,choice);
    return {...s,casters:{...s.casters,[q.actor]:{...projected,components}}};
  }
  function pay(staged,paid,q,draw,base){
    const result=Access.settle(library,host(base),route(base,q),staged,paid,draw);
    return {...result.state,spellLedger:{records:result.host.records,balances:result.host.balances}};
  }
  // A reaction spends its own slot while the first payment is already
  // settled. A long cast can stop before any payment. A readied cast pays
  // at preparation. Keep these changes in the same private journal entry.
  function record(s,next,cmd){
    const q=cmd.kind==='counter'?cmd.approval:cmd.kind==='elapsed'?s.pending.choice:
      cmd.kind==='cast'?s.review.choice:null;
    const balances={...next.spellLedger.balances};
    for(const actor of ['hero','ally']){
      const before=s.casters[actor],after=next.casters[actor];
      const old=s.spellLedger.balances[actor];
      if(!equal(old,balances[actor])){
        check(cmd.kind==='cast'&&q.actor===actor&&balances[actor].serial===old.serial+1);
        continue;
      }
      if(equal(before.pools,after.pools))continue;
      check(q?.actor===actor&&next.revision===s.revision+1);
      let expected=spend(before,q);
      if(q.id==='contingency'){
        // One completed, linked reservation pays both slots in this event.
        // The validated engine receipt supplies the linked rank.
        const link=next.contingencies?.[actor];
        check(cmd.kind==='elapsed'&&s.pending.pair&&!cmd.interrupt&&!next.pending&&
          cmd.seconds===s.pending.remaining&&link?.instance==='cast-'+next.revision&&
          link.started===next.clock&&require('./spell-engine/contingency.cjs').eligible(link.spell,link.rank));
        expected=spend(expected,{id:link.spell,actor,provider:'class',mode:'slot',rank:link.rank});
      }
      check(equal(expected.pools,after.pools));
      balances[actor]=Rights.record(old,after,old.serial);
    }
    return {...next,spellLedger:{records:next.spellLedger.records,balances}};
  }
  return {routes,project,checkPlan:Inventory.checkPlan,source:Inventory.source,pay,record};
}
module.exports={attach,ledger};
