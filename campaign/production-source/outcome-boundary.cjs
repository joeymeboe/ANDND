'use strict';
// Reopen an independently pinned outcome from the source owner's save
// comparison, branch book and consequences. No new die or effect authority.
const {Area:A}=require('../game-runtime.cjs');
const {check,plain,fields,fingerprint,integer,key}=require('../rules-expansion/record.cjs');
const {rehearsal}=require('./atlas-recovery.cjs');
const {open}=require('./atlas-branchbook.cjs');

function boundary(files,branchbook,formulas,input){
  plain(input);
  const config=structuredClone(input);
  const ledger=rehearsal(files,branchbook,formulas,config),source=open(files,branchbook);
  function read(text,head){
    const live=ledger.resume(text,head);
    // Only inspect an authenticated canonical checkpoint after the full
    // replay, including the independent calculation and receipt sequence.
    const saved=JSON.parse(text),health=JSON.parse(saved.health.text);
    const visit=config.scope.visits[saved.receipts.length-1],actor=visit.participants[0].actor;
    const verdict=source.review(config.scope,saved.receipts.at(-1).regional,visit.id);
    check(saved.decision===verdict.review&&verdict.health==='requires-confirmation'&&!verdict.permissions.length);
    const sheet=config.sheets.find(row=>row.id===actor),body=health.members.find(row=>row.id===actor);
    const grants=config.restoration.filter(row=>row.target===actor&&row.visit===visit.id&&!health.used.includes(row.grant));
    const permitted=[];
    let phase=live.phase;
    if(phase==='pending')permitted.push('cancel','confirm');
    if(phase==='ready')permitted.push('preview');
    if(phase==='resolved'){
      phase=body.status;
      if(phase==='awake')permitted.push('continue');
      if(phase==='dying')permitted.push('deathSave');
      if(phase!=='dead'&&grants.length&&body.current<sheet.maximum)permitted.push('aid');
    }
    const canNext=phase==='settled'&&saved.receipts.length<config.scope.visits.length;
    const proof=fingerprint([head,verdict.review,phase,permitted,canNext]);
    function view(who){
      const observations=live.witness(who);
      for(const row of observations){
        check(row.owner===who);
        const origin=config.scope.visits.find(v=>v.id===row.visit);
        if(origin.participants[0].actor!==who){
          fields(row,['owner','visit','fallen']);
          check(row.fallen===true&&origin.witnesses.includes(who));
        }
      }
      // Only the affected actor receives the current status and operations.
      return A.freeze(who===actor?{observations,phase,permitted,canNext}:{observations});
    }
    function send(id,request,current){
      plain(request);
      check(id===actor&&head===current&&request.proof===proof&&permitted.includes(request.verb));
      const verb=request.verb;
      const required=['proof','request','verb'];
      const command={verb,request:request.request,revision:live.revision,...live.plan};
      check(key(request.request));
      if(verb==='aid'){
        required.push('grant');check(grants.some(g=>g.grant===request.grant));command.grant=request.grant;
      }else if(verb==='deathSave'){
        required.push('face');check(integer(request.face,1,20));command.face=request.face;
      }
      fields(request,required);
      return live.send(command,head);
    }
    function next(receipt,current){
      check(canNext&&current===head);
      return live.next(receipt,current);
    }
    return Object.freeze({view,proof,send,next,campaignEnded:false});
  }
  return Object.freeze({start:ledger.start,read});
}
module.exports={boundary};
