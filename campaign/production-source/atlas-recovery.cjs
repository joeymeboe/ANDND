'use strict';
// A coordinator-owned checkpoint for the desktop rehearsal only. The host
// retains the expected head independently and serializes publication.
const {check,fields,plain,list,wire,digest,fingerprint,parse}=require('../rules-expansion/record.cjs');
const {bind}=require('./atlas-consequences.cjs');
const {open}=require('./atlas-branchbook.cjs');

function rehearsal(files,branchbook,formulas,config){
  plain(config);
  const setup=structuredClone(config);
  const editor=open(files,branchbook);
  check(JSON.parse(branchbook).inputs[4]===digest(formulas));
  const ledger=bind(files,formulas,setup);
  const basis=fingerprint(['recovery.1',digest(branchbook),digest(formulas),setup]);

  function inspect(receipts,checkpoint){
    list(receipts,1,setup.scope.visits.length);
    const api=ledger.open(receipts);
    const i=receipts.length-1;
    const decision=editor.review(setup.scope,receipts[i].regional,setup.scope.visits[i].id);
    check(decision.health==='requires-confirmation'&&decision.permissions.length===0);
    const state=checkpoint?api.restore(checkpoint.text,checkpoint.head):api.start();
    // One outstanding receipt at a time. No preloading, dropping or
    // advancing past a declined, pending or unresolved event.
    check(state.index===i||state.index===i+1);
    return {api,state,decision};
  }
  function pack(receipts,api,state,decision){
    const text=wire({basis,receipts,decision:decision.review,health:api.checkpoint(state)});
    check(text.length<=4*1024*1024);
    return Object.freeze({text,head:digest(text)});
  }
  function start(first){
    const receipts=[first];
    const {api,state,decision}=inspect(receipts,null);
    return pack(receipts,api,state,decision);
  }
  function resume(text,expected){
    check(typeof text==='string'&&text.length<=4*1024*1024&&digest(text)===expected);
    const saved=parse(text);
    fields(saved,['basis','receipts','decision','health']);
    fields(saved.health,['text','head']);
    check(saved.basis===basis);
    const {receipts}=saved;
    const {api,state,decision}=inspect(receipts,saved.health);
    check(pack(receipts,api,state,decision).text===text);
    const eligible=state.index===receipts.length&&!state.closed;
    const phase=eligible?'settled':state.closed?'closed':state.pending?'pending':
      state.active?'resolved':'ready';
    function send(cmd,head){
      check(head===expected);
      return pack(receipts,api,api.send(state,cmd),decision);
    }
    function next(receipt,head){
      check(head===expected&&eligible&&receipts.length<setup.scope.visits.length);
      const all=[...receipts,receipt];
      const future=inspect(all,saved.health);
      return pack(all,future.api,future.state,future.decision);
    }
    return Object.freeze({phase,revision:state.revision,plan:api.plan(state),send,next,
      witness:id=>api.witness(state,id)});
  }
  return Object.freeze({start,resume});
}
module.exports={rehearsal};
