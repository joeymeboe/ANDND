'use strict';
const A=require('node:assert/strict'),{open}=require('../campaign/rules-expansion/xp.cjs');
const spec={campaign:'field',levels:[0,4,9,15],members:{hero:0,ally:2},events:[
  {id:'first',kind:'xp',shares:{hero:1,ally:0}},
  {id:'shared',kind:'xp',shares:{hero:5,ally:4}},
  {id:'later',kind:'xp',shares:{hero:6}},
  {id:'overflow',kind:'xp',shares:{hero:Number.MAX_SAFE_INTEGER}}
]};
const L=open(spec);
let s=L.start();
const award=id=>({revision:s.revision,policy:s.policy,request:id,kind:'award',event:id});
const toggle=(enabled,request)=>s=L.send(s,{revision:s.revision,policy:s.policy,request,kind:'setting',enabled});
s=L.send(s,award('first'));
const stale=award('shared');
toggle(true,'enabled');
A.throws(()=>L.send(s,{...stale,revision:s.revision}));
const q=award('shared');
s=L.send(s,q);
A.deepEqual(s.balances,{hero:11,ally:10});
A.deepEqual(s.queue,{hero:[2,3],ally:[2,3]});
A.throws(()=>L.send(s,{...award('shared'),request:'again'}));
A.throws(()=>L.send(s,award('overflow')));
const {text,head}=L.checkpoint(s);
s=open(spec).restore(text,head);
A.deepEqual(L.send(s,q),s);
toggle(false,'disabled');
s=L.send(s,award('later'));
A.deepEqual(s.queue,{hero:[2,3,4],ally:[2,3]});
A.deepEqual(s.balances,{hero:17,ally:10});
A.deepEqual(s.entries[2].result.credits.map(c=>c.credit),[10,8]);
A.throws(()=>L.send(s,{...award('forged'),shares:{hero:99}}));
for(const kind of ['milestone','mixed','unknown'])A.throws(()=>open({...spec,events:[{id:'no',kind,shares:{hero:1}}]}));
A.throws(()=>open({...spec,events:[spec.events[0],spec.events[0]]}));
A.throws(()=>open({...spec,levels:[0,4,4]}));
console.log('PASS numeric adapter, committed factor, split, threshold queue, cap, exact retry, stale and unknown refusals.');
