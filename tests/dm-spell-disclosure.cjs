'use strict';
// Independent additional negatives for the world owner's trusted interface.
const assert=require('node:assert/strict');
const Send=require('../campaign/spell-levels/3/sending.cjs');
const Dead=require('../campaign/spell-levels/3/speak-with-dead.cjs');
const {setup,cold,view}=require('./spell-world/knowledge.cjs');
const no=()=>assert.fail('no roll authorized');
const memories=(s,k)=>view(s,k).memories;
for(const actor of ['hero','ally']){
  const {s,other,event}=setup(actor),target='guardian';
  s.units[actor].familiar=[target];
  const contact={authorized:true,crossPlane:false,recognition:'Sender.',messages:{open:'Here.'},
    replies:{open:{yes:'Yes.',extra:'word '.repeat(25)+'no'}}};
  const book={contacts:{[actor]:{[target]:contact}}};
  const e=event(Send.id,3,[target],'open'),s0=cold(s);
  const sent=Send.apply(s,e,book,no);
  const reply={actor:target,option:'yes',revision:sent.revision,stamp:e.stamp,instance:e.instance};
  const sent0=cold(sent);
  assert.throws(()=>Send.reply(sent,{...reply,option:'extra'},book));
  assert.throws(()=>Send.reply(sent,{...reply,stamp:'other'},book));
  contact.authorized=false;
  assert.throws(()=>Send.reply(sent,reply,book));
  contact.authorized=true;
  const answer=Send.reply({...sent,clock:105},reply,book);
  assert.deepEqual(memories(answer,other),[]);
  assert.deepEqual(memories(answer,actor),['Here.','Yes.']);
  assert.deepEqual(s,s0);assert.deepEqual(sent,sent0);
  const low=cold(s);low.units[target].intelligence=0;
  const lost=Send.apply(low,e,book,no);
  assert.deepEqual(memories(lost,target),[]);
  assert.equal(lost.conversations?.[e.instance],undefined);
  const corpse=cold(s);
  Object.assign(corpse.units[target],{dead:true,diedAt:97,hasMouth:true,languages:['common']});
  const cast=event(Dead.id,3,[target]),room={stamp:e.stamp,actor,target,clear:true,feet:10,canAsk:true,hearers:[actor]};
  const record={hostile:false,enemies:[actor],questions:{first:{language:'common',answer:'true',evasive:'false'}},
    memories:{true:{inLife:true,observedAt:94,language:'common',words:'A.'},
      false:{inLife:true,observedAt:95,language:'common',words:'B.'}}};
  const ledger={life:{[target]:record}},open=Dead.apply(corpse,cast,room);
  const q={actor,option:'first',stamp:e.stamp,instance:cast.instance,revision:open.revision};
  const first=cold(open);
  for(const patch of [{canAsk:false},{actor:other},{target:other}])
    assert.throws(()=>Dead.ask(open,q,ledger,{...room,...patch}));
  assert.throws(()=>Dead.ask(open,{...q,option:'unknown'},ledger,room));
  assert.deepEqual(first,open);
  const heard=Dead.ask({...open,clock:699},q,ledger,room);
  assert.deepEqual(memories(heard,actor),['B.']);assert.deepEqual(memories(heard,other),[]);
  assert.equal(heard.conversations[q.instance].remaining,4);
  assert.throws(()=>Dead.ask(heard,q,ledger,room));
  const next=Dead.apply({...heard,clock:800},{...cast,revision:heard.revision,instance:'attempt'},room);
  assert.equal(next.conversations?.attempt,undefined);
  assert.equal(next.corpseAttempts[target],800);
}
console.log('PASS world disclosure review · both seats, revoked and oversized replies, zero intelligence, time, hostile answer, hearing and recast');
