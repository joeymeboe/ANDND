'use strict';
const {sha}=require('../compiler64/verify.cjs');
const {diagnose,unchecked}=require('./run.cjs');
const {begin,checkpoint}=require('./model.cjs');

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
  return {faultId,seed,party,ids,code,checkpoint:checkpoints.at(-1),checkpoints,attempts,originalLength:f.ids.length};
}
module.exports={minimize};
