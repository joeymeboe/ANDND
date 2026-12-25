'use strict';
const assert=require('node:assert/strict');
const {setup}=require('../code/stance54.cjs'),{f,pick}=setup(),dm=f.dm;
const {generation}=require('../../../campaign/offline/pack/read.cjs');
const {bind}=require('../../../campaign/offline/sync/engine.cjs');
const e=bind(dm,generation),{play,seed,partyBuild:draft}=f.input;
let n=0;const query=data=>({play,width:390,operation:(++n).toString(16).padStart(32,'0'),...data});
let cp=e.entry(null,query({op:'new',campaign:'mine',seed,draft})).next;
for(const [i,choice]of f.commands.entries()){
 const {advance}=f.state.play.history[i];
 cp=e.entry(cp,query({op:'choose',choice,stamp:e.inspect(cp).stamp,routine:0,...advance?{advance}:{}})).next;
}
assert.equal(cp.snapshot.head,dm.head(f.state));
let q=query({op:'choose',choice:pick('end').id,stamp:e.inspect(cp).stamp,routine:0});
const review=e.entry(cp,q).next;
if(review.snapshot.state.play.pending){cp=review;q=query({op:"choose",choice:dm.scene(cp.snapshot.state).actions.find(x=>x.op==="confirm").id,stamp:e.inspect(cp).stamp,routine:0})}
const old=dm.withPriorStance(d=>bind(d,generation).entry(cp,q)).next;
const current=e.entry(cp,q).next;
assert.notEqual(current.digest,old.digest);
assert.equal(current.snapshot.state.play.history.at(-1).stance,1);
assert.equal(old.snapshot.state.play.history.at(-1).stance,undefined);
assert.deepEqual(e.entry(cp,q,old.digest).next,old);
assert.deepEqual(e.entry(cp,q,current.digest).next,current);
assert.throws(()=>e.entry(cp,{...q,stance:1}));
for(const value of [current,old])bind(require('../../../campaign/dm-house43.cjs').open(),generation).inspect(structuredClone(value));
console.log('PASS exact queued old choice, current choice, cold resume both and client-supplied marker refusal');
