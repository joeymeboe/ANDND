'use strict';
const assert=require('node:assert/strict');
const P=require('../game/spell-progression.js');
// Independent rows by slot rank. Entries specify character levels gaining a use.
const full=[[1,1,2,3],[3,3,4],[5,5,6],[7,8,9],[9,10,18],[11,19],[13,20]];
const half=[[2,2,3,5],[5,5,7],[9,9,11],[13,15,17],[17,19]];
const third=[[3,3,4,7],[7,7,10],[13,13,16],[19]];
let checks=0;
for(let level=1;level<=20;level++){
 for(const cls of ['bard','cleric','druid','sorcerer','wizard','paladin','ranger','artificer','fighter','rogue','monk','barbarian']){
  const path=cls==='fighter'?'eldritch-knight':cls==='rogue'?'arcane-trickster':null;
  const expected=path?third:cls==='artificer'?[[1,1,3,5],...half.slice(1)]:
    ['paladin','ranger'].includes(cls)?half:['barbarian','monk'].includes(cls)?[]:full;
  const slots=Array.from({length:7},(_,i)=>(expected[i]||[]).filter(at=>at<=level).length);
  const got=P.progression(cls,level,path);
  assert.deepEqual(got.slots,slots,cls+' '+level);
  assert.equal(got.maxLearnedRank,slots.filter(Boolean).length);
  if(path)assert.equal(P.progression(cls,level).maxLearnedRank,0);
  checks++;
 }
 const p=P.progression('warlock',level);
 assert.deepEqual(p.slots,[0,0,0,0,0,0,0]);
 assert.equal(p.pactRank,Number('11223344555555555555'[level-1]));
 assert.equal(p.pactCount,[1,2,11,17].filter(l=>l<=level).length);
 assert.deepEqual(p.arcanum,level<11?[]:level<13?[6]:[6,7]);checks++;
}
const base={actor:'hero',edition:'test',level:13,cls:'warlock',mods:{cha:3},
  arcanum:{6:'circle-of-death',7:'forcecage'},features:[{id:'gift',spell:'light',rank:0,max:1,reset:'long'}]};
let p=P.profile(base);
assert.equal(p.dc,16);
for(const [key,id,rank] of [['arcanum-6','circle-of-death',6],['arcanum-7','forcecage',7],['feature-gift','light',0]]){
 assert.throws(()=>P.debit(p,key,'wrong',rank));
 p=P.debit(p,key,id,rank);
 assert.throws(()=>P.debit(p,key,id,rank));
}
assert.throws(()=>P.debit(p,'pact','forcecage',7));
for(let i=0;i<3;i++)p=P.debit(p,'pact','hex',5);
assert.throws(()=>P.debit(p,'pact','hex',5));
assert.deepEqual(P.balances(p,'short'),{pact:0,'arcanum-6':1,'arcanum-7':1,'feature-gift':1});
assert.deepEqual(P.profile(base,P.balances(p,'long')),P.profile(base));
assert.deepEqual(P.profile(base,P.balances(p)),p);
const low={...base,level:2,arcanum:{},features:[]};
const spent=P.balances(P.debit(P.profile(low),'pact','hex',1));
assert.deepEqual(P.profile({...low,level:3},spent).pools.pact,{max:2,rank:2,remaining:1,reset:'short',spell:null});
assert.throws(()=>P.profile({...base,level:10}));
assert.throws(()=>P.profile(low,{pact:3}));
assert.throws(()=>P.profile(low,{'slot-1':1}));
for(const level of [0,1.5,21])assert.throws(()=>P.progression('wizard',level));
console.log('PASS',checks,'progression rows through spell rank 7, pact rank transfer, arcanum, feature, spent, rest and refusal checks');
if(process.argv[2]==='--balances')console.log(JSON.stringify({
  afterSpending:P.balances(p),afterShort:P.balances(p,'short'),afterLong:P.balances(p,'long'),
  afterAdvancing:P.profile({...low,level:3},spent).pools.pact
},null,2));
