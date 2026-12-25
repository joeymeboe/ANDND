'use strict';
// Desktop authoring only. The coordinator supplies an independently held tour
// head and all faces. Never spend a player resource or infer a terminal state.
const {check,fields,plain,list,digest,integer,journal}=require('../rules-expansion/record.cjs');
const {load}=require('./regions-v2.cjs');
const ORIGINAL='bb863ec52d5550b8a7d60a0e827e8939758f7fe97e0cdea4edd8f9ab530e4919';

// Revision two keeps every original form byte-for-byte. Its two additional
// rows have separately pinned optical evidence. Histories cannot change basis.
const OPTICAL='739cf598ab872ef2b9eee82c7e47c2565159c274a01eff2b4a5f264d18889424';
function inspect(files,raw){
  check(typeof raw==='string'&&raw.length<=500000);
  const pin=digest(raw);
  check(pin===ORIGINAL||pin===OPTICAL);
  const source=JSON.parse(raw);
  const world=load(files);
  check(source.regional===digest(files.regional)&&source.authority==='rehearsal-only'&&!source.permissions.length);
  const rows=new Map(source.cases.map(e=>[e.decision,e]));
  function prepare(scope,history,head){
    plain(scope);
    const reader=world.tour(scope);
    const witness=reader.restore(history,head);
    check(!witness.closed&&!witness.pending&&witness.boundary&&witness.current===witness.boundary);
    const visit=scope.visits.find(r=>r.id===witness.current);
    const result=witness.results.at(-1);
    const row=rows.get(visit.decision);
    check(row&&visit.participants.length===1&&visit.variant===0&&result.source===visit.id&&
      result.record===row.record&&!result.terminal&&!result.effectsApplied&&typeof result.success==='boolean');
    const target=visit.participants[0].actor;
    const spec=row.payload;
    const api=journal(['effect-trial.1',pin,head,target],()=>({outcome:null}),(s,c)=>{
      fields(c,['request','revision','verb','target','faces']);
      check(!s.outcome&&c.target===target&&c.verb==='compare');
      list(c.faces,spec.number,spec.number);
      let total=0;
      for(const n of c.faces){
        check(integer(n,1,spec.sides));
        total+=n;
      }
      const divisor=result.success?spec.passDivisor:spec.failDivisor;
      s.outcome={amount:Math.floor(total/divisor),target,applied:false};
      return {calculated:true};
    });
    return Object.freeze({...api,plan:Object.freeze({target,count:spec.number,sides:spec.sides})});
  }
  return Object.freeze({prepare});
}
module.exports={inspect};
