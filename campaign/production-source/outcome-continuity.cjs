// Internal second pass. Only outcome_continuity.py replays and authenticates
// the original route tape. The payload contains no playable instructions.
'use strict';
const {review}=require('./outcome-chain.cjs');
const {check,fields,plain,fingerprint}=require('../rules-expansion/record.cjs');
const {Area:A}=require('../game-runtime.cjs');
function join(engine,row){
  plain(row);fields(row,['play','source','pending','milestones','reports','frames']);
  const grants=row.frames.filter(x=>x.stage==='preview').map(x=>x.permit);
  if(!grants.length){
    check(row.milestones.length===0&&!row.pending&&!row.reports.length);
    return {source:row.source,head:fingerprint(row),direct:0,reports:0,pending:false,
      effects:0,completed:false,permissions:[]};
  }
  const log=engine.open({play:row.play,permits:grants});
  let s=log.start(),last=-1,waiting=null;
  const direct=new Map();
  for(const step of row.frames){
    check(step.revision>last);last=step.revision;
    const verb=step.stage==='preview'?'propose':step.stage;
    check(['propose','confirm','cancel'].includes(verb));
    if(verb==='propose'){
      check(!waiting);
      waiting=step.permit;
    }else{
      check(waiting&&A.canonical(step.permit)===A.canonical(waiting));
      waiting=null;
    }
    const cmd={request:'c'+step.revision,revision:s.revision,verb,permit:step.permit.id};
    s=log.send(s,cmd);
    if(verb==='confirm'){
      const id=step.permit.event;
      check(id===row.milestones[direct.size]&&!direct.has(id));
      const observed=log.witness(s,step.permit.actor).at(-1);
      direct.set(id,{observed,actor:step.permit.actor,revision:step.revision+1});
    }
  }
  check(s.pending===row.pending&&direct.size===row.milestones.length);
  const delivered=new Set(),messages=[];
  for(const message of row.reports){
    const origin=direct.get(message.event);
    check(origin&&origin.actor===message.sender&&message.recipient!==message.sender);
    check(message.revision>origin.revision&&!delivered.has(message.event));
    check(!log.witness(s,message.recipient).includes(origin.observed));
    delivered.add(message.event);
    messages.push(fingerprint([origin.observed,message]));
  }
  const mark=log.checkpoint(s);
  const reopened=engine.open({play:row.play,permits:grants}).restore(mark.text,mark.head);
  const state=log.summary(reopened);
  const head=fingerprint([row.source,mark.head,row.frames,messages]);
  return {source:row.source,head,direct:direct.size,reports:messages.length,pending:!!s.pending,
    effects:state.claims,completed:state.completed,permissions:state.permissions};
}
function compare({program,actors,rows}){
  const engine=review(program,actors);
  return rows.map(row=>join(engine,row));
}
if(require.main===module){
  try{
    const input=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
    process.stdout.write(JSON.stringify(compare(input)));
  }catch{process.exitCode=1}
}
module.exports={compare};
