'use strict';
const assert=require('node:assert/strict');
const {Area:A,AreaStore:S,AreaPlay:P,area:ferry}=require('./area-lib.cjs');
const {digest,...body}=A.copy(ferry);
body.facts.push({id:'other',text:'A different result.',knows:[]});
body.events.push({id:'study',at:body.entry,label:'Test',on:'check',skill:'Insight',dc:20,fact:'fact.signal'});
for(let i=0;i<2;i++){
 const facts=['left'+i,'right'+i];
 for(const id of facts)body.facts.push({id,text:id,knows:[]});
 body.events.push({id:'coin'+i,at:body.entry,on:'draw',label:'Choose '+i,results:facts});
}
const a=A.read(A.pack(body));
const base=S.fresh(a);
assert.equal(base.play.rng,2);
function apply(s,id){
 for(const x of [{verb:id==='study'?'check':'draw',id},{verb:'confirm'}])s=P.step(a,s,P.request(a,s,x));
 return s;
}
const outcomes=new Set(),faces=new Set();
for(let seed=1;seed<=1000;seed++){
 const start=P.create(a,{play:base.play.play,seed,rng:2});
 const roll=apply(start,'study');
 faces.add(roll.rolls[0].value);
 if(seed<=100){
   const branch=apply(apply(start,'coin0'),'coin1');
   outcomes.add(branch.rolls.map(x=>x.value).join(''));
   S.inspect({...base,play:branch},true);
 }
}
assert.equal(outcomes.size,4);assert.equal(faces.size,20);
for(const seed of [1,20,9701,0x7fffffff,0xfffffffe,0xffffffff]){
 const old=apply(P.create(a,{play:base.play.play,seed}),'study');
 assert.equal(old.rolls[0].value,1+((Math.imul(1664525,seed)+1013904223)>>>0)%20);
 S.inspect({...base,play:old},true);
}
console.log('PASS all 20 faces over 1000 consecutive new-play seeds. All four binary pairs over 100 histories. Replayed 6 legacy seeds including full-width boundaries.');
