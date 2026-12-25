'use strict';
// Replay a disposable prior-version queue against the released rules. A
// version marker is derived by the reader only after the older prefix.
const A=require('node:assert/strict');
const pack=require('../campaign/offline/pack/index.cjs');
const K=require('../campaign/game-runtime.cjs').Characters.house43.creator;
const current=require('../campaign/dm-house43.cjs'),bind=require('../campaign/offline/sync/engine.cjs').bind;
const engine=()=>bind(current.open(),pack.generation);
const play='7'.repeat(32),width=390;
let op=0;
const query=fields=>({play,width,operation:(++op).toString(16).padStart(32,'0'),...fields});
const action=(e,cp,prefix)=>{
  const {view,stamp}=e.inspect(cp),choice=view.actions.find(c=>c.label.startsWith(prefix));
  A(choice,prefix);return query({op:'choose',choice:choice.id,stamp,routine:1});
};
const original=require('../campaign/dm-house-crossings43.cjs').withSurvey(4,()=>{
  A(!process.env.PRIOR_RULES&&!process.env.STAGED_RULES,'Only the current prior reader is permitted');
  const e=engine();
  const draft=K.party(K.defaults('mystic'),{...K.defaults('pugilist'),name:'Vale'});
  const base=e.entry(null,query({op:'new',draft,seed:42})).next;
  const first=e.entry(base,action(e,base,'Rest · Short'));
  const last=e.entry(first.next,action(e,first.next,'Rest recovery'));
  return {base,first,last};
});
const cp=structuredClone(original.last.next);
A.deepEqual(cp.snapshot.state.play.history.flatMap(c=>c.survey??[]),[4]);
const e=engine();
const a=e.entry(original.base,original.first.row.q,original.first.row.after);
A.equal(a.next.digest,original.first.next.digest);
const b=e.entry(a.next,original.last.row.q,original.last.row.after);
A.equal(b.next.digest,cp.digest);
const cold=engine();
const choice=action(cold,cp,'Rest recovery'),next=cold.entry(cp,choice).next;
A.equal(next.snapshot.state.play.history.at(-1).survey,5);
A.equal(engine().inspect(structuredClone(next)).state.play.clock,3600);
const changed=structuredClone(next.snapshot.state);
changed.play.history.at(-1).survey=2;
A.throws(()=>current.open().restore(changed,next.snapshot.head));
if(process.env.PHONE_READER){
  const {bytes,manifest}=pack.compile();
  require('node:vm').runInThisContext(require('../campaign/offline/runtime/bundle.cjs').build());
  const phone=HouseRuntime.install(bytes,manifest),mobile=bind(phone.dm,pack.generation);
  A.equal(mobile.entry(cp,choice).next.digest,next.digest);
  const view=phone.resume(structuredClone(next),390,{graphics:true,orbit:2});
  A(view.actions.some(c=>c.label.startsWith('Rest · Long')));
  require('./continuous-journey.cjs')(phone);
}
console.log('PASS prior queue, cold upgrade, marker validation'+(process.env.PHONE_READER?', signed reader source and resume':''));
