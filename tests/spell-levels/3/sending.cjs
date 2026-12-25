'use strict';
const assert=require('node:assert/strict');
const {setup,cold,view}=require('../../spell-world/knowledge.cjs');
const {one}=require('../../spell-levels.cjs');
const {id,apply,reply}=require('../../../campaign/spell-levels/3/sending.cjs');
const never=()=>assert.fail('unexpected roll');
let count=0;
for(const actor of ['hero','ally'])for(const rank of one(id).scope.castRanks){
  const {s,event,other}=setup(actor);
  const contact={authorized:true,crossPlane:false,recognition:'A familiar voice.',messages:{
    first:'Where?',second:Array(25).fill('now').join(' '),long:Array(26).fill('now').join(' ')},
    replies:{first:{west:'West.',east:'East.'}}};
  const book={contacts:{[actor]:{guardian:contact}}};
  const e=event(id,rank,['guardian'],'first');
  assert.throws(()=>apply(s,e,book,never));s.units[actor].familiar=['guardian'];
  for(const option of ['third','long','constructor'])assert.throws(()=>apply(s,{...e,option},book,never));
  assert.throws(()=>apply(s,{...e,kind:'countered'},book,never));
  const sent=apply(s,e,book,never);
  assert.deepEqual(view(sent,'guardian').memories,['Where?']);
  assert.deepEqual(view(sent,other).memories,[]);
  for(const option of ['west','east']){
    const q={actor:'guardian',option,stamp:'room',instance:e.instance,revision:sent.revision};
    assert.throws(()=>reply(sent,{...q,actor:other},book));
    const got=reply(cold(sent),q,book);
    assert.equal(view(got,actor).memories.at(-1),contact.replies.first[option]);
    assert.throws(()=>reply(got,{...q,revision:got.revision},book));
    assert.throws(()=>reply({...sent,clock:106},q,book));
  }
  s.units.guardian.familiar=[actor];
  assert.equal(view(apply(s,{...e,option:'second'},book,never),'guardian').memories.at(-1),contact.recognition);
  contact.crossPlane=true;
  const lost=apply(s,e,book,n=>{assert.equal(n,100);return 5});
  assert.deepEqual(view(lost,actor),view(sent,actor));assert.deepEqual(view(lost,'guardian').memories,[]);
  assert.equal(view(apply(s,e,book,()=>6),'guardian').memories.length,2);
  count++;
}
console.log(JSON.stringify({id,count,words:25,replyWindowSeconds:6,failureThreshold:5}));
