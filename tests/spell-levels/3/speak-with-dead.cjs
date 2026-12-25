'use strict';
const assert=require('node:assert/strict');
const {setup,cold,view}=require('../../spell-world/knowledge.cjs');
const {one}=require('../../spell-levels.cjs');
const {id,apply,ask}=require('../../../campaign/spell-levels/3/speak-with-dead.cjs');
let count=0;
for(const actor of ['hero','ally'])for(const rank of one(id).scope.castRanks){
  const {s,event,other}=setup(actor);
  const room={stamp:'room',actor,target:'guardian',clear:true,feet:10,canAsk:true,hearers:[actor,other]};
  const e=event(id,rank,['guardian']);
  assert.throws(()=>apply(s,e,room));
  Object.assign(s.units.guardian,{dead:true,diedAt:90,languages:['common'],hasMouth:true});
  s.units[other].languages=['elvish'];
  const record={questions:{},memories:{},hostile:false,enemies:[]};
  for(const [k,v] of [['left','A red scarf.'],['right','A blue hat.'],['later','private']]){
    record.questions[k]={answer:k,language:'common'};
    record.memories[k]={words:v,observedAt:k==='later'?101:89,inLife:true,language:'common'};
  }
  const book={life:{guardian:record}};
  for(const change of [{feet:11},{clear:false}])assert.throws(()=>apply(s,e,{...room,...change}));
  for(const change of [{hasMouth:false},{type:'undead'}]){
    const bad=cold(s);Object.assign(bad.units.guardian,change);assert.throws(()=>apply(bad,e,room));
  }
  let next=apply(s,e,room);
  const q=option=>({actor,option,stamp:'room',instance:e.instance,revision:next.revision});
  assert.throws(()=>ask(next,q('later'),book,room));
  assert.throws(()=>ask({...next,clock:700},q('left'),book,room));
  assert.throws(()=>ask(next,{...q('left'),actor:other},book,room));
  record.hostile=true;
  const quiet=ask(next,q('left'),book,room);
  assert.deepEqual(view(quiet,actor).memories,[]);assert.equal(quiet.conversations[e.instance].remaining,4);
  record.hostile=false;
  for(const key of ['left','right','left','left','right'])next=ask(cold(next),q(key),book,room);
  assert.throws(()=>ask(next,q('right'),book,room));
  assert.deepEqual(view(next,actor).memories,['A red scarf.','A blue hat.']);
  assert.deepEqual(view(next,other).memories,[]);
  const recast={...e,revision:next.revision,instance:'again'};
  assert.deepEqual(apply({...next,clock:864099},recast,room).conversations,{});
  assert.equal(apply({...next,clock:864100},recast,room).conversations.again.remaining,5);
  count++;
}
console.log(JSON.stringify({id,count,questions:5,windowSeconds:600,lockout:864000}));
