'use strict';
const {sha}=require('../compiler64/verify.cjs');
const {diagnose,unchecked}=require('./run.cjs');
const {begin,checkpoint,replay}=require('./model.cjs');
const {isDeepStrictEqual:equal}=require('node:util');

// The comparison includes the gameplay state key, including live timers, but
// allows removal of a walk that only moved the displayed elapsed clock.
function minimize(m,f,budget){
  let ids=f.ids.slice(),attempts=0;
  const {seed,party,code}=f;
  const match=candidate=>{
    attempts++;
    let s;
    try{s=unchecked(m,{seed,party,ids:candidate})}catch{return false}
    if(m.key(s)!==f.checkpoint.state)return false;
    return diagnose(m,s,budget)?.code===code;
  };
  if(!match(ids))throw Error('Failure did not reproduce');
  for(let width=ids.length;width>0;width--){
    for(let i=0;i+width<=ids.length;i++){
      const shorter=ids.slice(0,i).concat(ids.slice(i+width));
      if(match(shorter)){ids=shorter;width=ids.length+1;break}
    }
  }
  if(!match(ids))throw Error('Unstable reduction');
  let s=begin(m,seed,party);
  const checkpoints=[checkpoint(m,s)];
  for(const id of ids){s=m.reader.act(s,id);checkpoints.push(checkpoint(m,s))}
  const faultId=sha(JSON.stringify([m.p.revision,code,m.key(s)]));
  return {faultId,budget,seed,party,ids,code,checkpoint:checkpoints.at(-1),checkpoints,attempts,originalLength:f.ids.length};
}
// Only the regenerated, trusted path is executed. Find the first divergent
// checkpoint, then independently replay just that prefix. Session digests bind
// the full history, so deleting a step from that prefix changes its identity.
function checkpointFault(m,report,stale){
  const {pack,revision,budget,runs}=report;
  if(pack!==m.p.id||revision!==m.p.revision||stale?.pack!==pack||stale.revision!==revision||
    stale.budget!==budget)throw Error('Wrong coverage identity');
  const copy=structuredClone(stale);
  let fault;
  for(const [i,{witness:w}] of runs.entries()){
    const old=copy.runs?.[i]?.witness;
    if(!Array.isArray(old?.checkpoints))throw Error('Missing witness');
    for(const [step,expected] of w.checkpoints.entries()){
      const observed=old.checkpoints[step];
      if(equal(expected,observed))continue;
      // The approved repair is only for one stale displayed clock. Even a
      // second field on the same checkpoint needs an independent decision.
      if(fault||!Number.isSafeInteger(observed?.time)||observed.time<0||
        !equal({...observed,time:expected.time},expected))throw Error('Ambiguous checkpoint changes');
      old.checkpoints[step]=expected;
      fault={pack,revision,budget,seed:w.seed,party:w.party,ids:w.ids.slice(0,step),
        code:'coverage-checkpoint',originalLength:w.ids.length,expected,observedTime:observed.time};
    }
  }
  if(!fault||!equal(copy,report))throw Error('Unrelated report changes');
  if(!equal(replay(m,fault).checkpoints.at(-1),fault.expected))throw Error('Unstable checkpoint');
  return fault;
}
module.exports={minimize,checkpointFault};
