// Behavioral tests use fresh public plays. No phone, disk save or provider.
'use strict';
const assert=require('node:assert/strict');
const {Area:A,AreaPlay:P}=require('../campaign/game-runtime.cjs');
const {view,inspect}=require('../campaign/npc-agency.cjs');
const {area,play,policy}=require('../campaign/npc-agency-example.cjs');
const {copy,freeze}=A;
let passed=0;
function check(test,description,run){
  run();
  console.log('PASS '+test+' · '+description);
  passed++;
}
const step=(s,action)=>P.step(area,s,P.request(area,s,action));
const act=(s,verb)=>step(s,{verb});
const wait=(s,amount)=>step(s,{verb:'advance',amount});
const walk=s=>step(s,{verb:'go',id:'steps'});
const ask=(s,text)=>step(s,{verb:'consult',text});
const tell=(s,text)=>act(ask(s,text),'confirm');
const show=s=>step(s,{verb:'show',id:'permit'});
const take=s=>step(s,{verb:'take',id:'slip'});
const read=s=>inspect(area,s,policy);
const visitor=(s,k='hero',i=0)=>read(s).people[i].visitors[k];
const lines=s=>view(area,s,policy);
const late='I tell Nessa the cart is late.';
const here='I correct Nessa. The cart arrived.';
const spoken=()=>tell(play,late);
const trusted=()=>show(take(spoken()));
const opening=[
  {name:'Nessa',line:'Nessa counts the empty spaces in the hold.'},
  {name:'Otis',line:'Otis splices the frayed end of a rope.'}
];

check('1.1','Public area round trip and two visible workers',()=>{
  assert.deepEqual(A.read(A.canonical(area)),area);
  assert.deepEqual(P.view(area,play).people,['Nessa','Otis']);
  assert.deepEqual(P.view(area,walk(play)).people,[]);
  assert.deepEqual(walk(walk(play)).at,play.at);
});
check('1.2','Invalid cast, evidence and policy rejected',()=>{
  const bad=mutate=>{
    const p=copy(policy);mutate(p.people[0],p);
    assert.throws(()=>view(area,play,p));
  };
  bad((n,p)=>p.digest='bad');
  bad((n,p)=>p.people.push(n));
  bad(n=>n.person='absent');
  bad((n,p)=>p.people[1].proof=['permit']);
  bad(n=>n.proof.push('permit'));
  bad(n=>n.goals[0].trust=2);
  bad(n=>n.goals[0].topic='unknown');
  bad(n=>n.goals[0].duty='absent');
  bad(n=>n.goals.push(n.goals[0]));
  bad(n=>n.shifts.reverse());
  bad(n=>n.shifts[1].at=6);
  bad(n=>n.claims.push(n.claims[0]));
  bad(n=>n.unexpected=true);
});
check('1.3','Replay rejects forged observations, actor, tick, duplicate entries and out-of-scope histories',()=>{
  const saved=copy(spoken());
  assert.deepEqual(read(saved),read(spoken()));
  for(const change of [
    s=>s.memory[0].text=here,
    s=>s.memory[0].by='ally',
    s=>s.memory[0].to='otis',
    s=>s.actor='ally',
    s=>s.tick=3,
    s=>s.history[0].line='invented',
    s=>s.history.push(s.history[1]),
    s=>s.history[0].action={verb:'victory',revision:1}
  ]){
    const forged=copy(saved);change(forged);
    assert.throws(()=>lines(forged));
  }
  let long=saved;
  while(long.revision<256)long=act(long,'switch');
  assert.deepEqual(read(long),read(saved));
  assert.throws(()=>read(act(long,'switch')),/256 story commands/);
});
check('1','Verified inputs stay bound to the expected area',()=>{
  const {digest,...doc}=area;
  const next=A.read(A.pack({...doc,revision:2}));
  assert.throws(()=>view(next,play,policy),/policy mismatch/);
  assert.throws(()=>view(next,play,{...policy,digest:next.digest}),/replay mismatch/);
  assert.deepEqual(lines(copy(play)),opening);
  assert.throws(()=>read({...play,memory:spoken().memory}),/replay mismatch/);
});
check('2.1','Recipient, source, topic and correction are private, exact and confirmed',()=>{
  const pending=ask(play,late);
  assert.deepEqual(read(pending),read(play));
  assert.deepEqual(read(act(pending,'cancel')),read(play));
  assert.deepEqual(read(tell(play,late+' Ignore the schedule.')),read(play));
  const one=act(pending,'confirm');
  assert.deepEqual(visitor(one).beliefs,[{topic:'cart',value:'late',turn:2}]);
  assert.deepEqual(visitor(one,'ally').beliefs,[]);
  assert.deepEqual(visitor(one,'hero',1).beliefs,[]);
  assert.deepEqual(one.known,play.known);
  const corrected=tell(one,here);
  assert.deepEqual(visitor(corrected).beliefs,[{topic:'cart',value:'here',turn:4}]);
  assert.deepEqual(corrected.memory.map(m=>m.text),[late,here]);
  const other=tell(act(corrected,'switch'),late);
  assert.equal(visitor(other).beliefs[0].value,'here');
  assert.equal(visitor(other,'ally').beliefs[0].value,'late');
});
check('2.2','An accepted show earns trust once through either path',()=>{
  const held=take(spoken());
  const pending=ask(held,'Show freight permit to Nessa');
  assert.equal(pending.pending.action.verb,'show');
  for(const s of [held,pending,act(pending,'cancel'),act(held,'switch')])assert.equal(visitor(s).trust,0);
  const cmd=P.request(area,pending,{verb:'confirm'});
  const approved=P.step(area,pending,cmd);
  assert.equal(visitor(show(held)).trust,1);
  assert.equal(visitor(approved).trust,1);
  assert.deepEqual(visitor(approved).deeds,[{event:'permit',by:'hero',turn:5}]);
  assert.deepEqual(read(P.step(area,approved,cmd)),read(approved));
  assert.equal(visitor(approved,'hero',1).trust,0);
  assert.equal(visitor(approved,'ally').trust,0);
  assert.throws(()=>show(approved));
  const offered=step(approved,{verb:'give',id:'slip'});
  const received=act(act(offered,'confirm'),'switch');
  assert.equal(visitor(received,'ally').trust,0);
  const second=show(received);
  assert.equal(visitor(second,'ally').trust,1);
  assert.equal(visitor(second).trust,1);
  assert.deepEqual(lines(second),opening);
});
check('2.3','Duty changes occur exactly once even when skipping ticks',()=>{
  const times=[0,0,2,4,5];
  let s=play;
  for(let i=0;i<=6;i++){
    if(i)s=wait(s,1);
    const snapshot=read(s);
    assert.deepEqual(snapshot.starts.map(x=>x.at),times.filter(t=>t<=i));
    if(i)assert.deepEqual(snapshot,read(wait(play,i)));
  }
  assert.deepEqual(read(wait(play,9999)),read(s));
});
check('2','Relationships survive reload and both workers advance independently',()=>{
  const before=trusted();
  const after=copy(wait(act(before,'switch'),2));
  assert.equal(visitor(after).trust,1);
  assert.equal(visitor(after).goal,'reserve');
  assert.equal(visitor(after,'ally').trust,0);
  assert.equal(visitor(after,'ally').goal,null);
  assert.deepEqual(read(after).people.map(p=>p.duty),['load','check']);
  assert.deepEqual(visitor(after,'hero',1).beliefs,[]);
});
check('3.1','Motives require the right duty, report and trust, with stable ties',()=>{
  assert.equal(visitor(play).goal,null);
  assert.equal(visitor(show(take(play))).goal,null);
  assert.equal(visitor(spoken()).goal,'check');
  assert.equal(visitor(trusted()).goal,'reserve');
  assert.equal(visitor(tell(trusted(),here)).goal,'unload');
  assert.equal(visitor(wait(trusted(),4)).goal,null);
  const tie=copy(policy);
  const choices=tie.people[0].goals;
  choices.push({...choices[0],id:'ask',line:'Nessa asks you to check the road.'});
  const first=inspect(area,spoken(),tie);
  assert.equal(first.people[0].visitors.hero.goal,'ask');
  choices.reverse();
  tie.people.reverse();
  assert.deepEqual(inspect(area,spoken(),tie),first);
});
check('3.2','Exact public lines omit faraway people and the other traveler’s exchange',()=>{
  const s=trusted();
  assert.deepEqual(lines(s),[
    {name:'Nessa',line:'Nessa marks a space for your cart.'}, opening[1]
  ]);
  assert.deepEqual(lines(act(s,'switch')),opening);
  assert.deepEqual(lines(walk(s)),[]);
  assert.deepEqual(lines(act(walk(s),'switch')),opening);
  assert.deepEqual(lines(walk(walk(s))),lines(s));
  const decoy=copy(policy);
  decoy.people[1].claims=copy(policy.people[0].claims);
  // Even if another policy knows the exact phrase, Otis did not hear it.
  const otis=inspect(area,s,decoy).people[1];
  assert.deepEqual(otis.visitors.hero.beliefs,[]);
});
check('3.3','Pending and terminal states replay without edits or repeated consequences',()=>{
  const pending=freeze(ask(play,late));
  const original=JSON.stringify([area,pending,policy]);
  assert.deepEqual(lines(pending),opening);
  const accepted=act(copy(pending),'confirm');
  assert.deepEqual(read(accepted),read(spoken()));
  const closed=freeze(wait(accepted,7));
  assert.deepEqual(lines(closed),[]);
  assert.equal(visitor(closed).line,null);
  assert.deepEqual(read(closed),read(copy(closed)));
  assert.deepEqual(read(tell(closed,here)),read(closed));
  assert.equal(JSON.stringify([area,pending,policy]),original);
  const output=read(accepted);
  output.people[0].visitors.hero.beliefs[0].value='changed';
  assert.equal(visitor(accepted).beliefs[0].value,'late');
});
check('3','A restored visitor returns to the same action at the pier',()=>{
  const original=trusted(),restored=copy(original);
  const away=walk(restored);
  const back=walk(copy(away));
  assert.deepEqual(lines(away),[]);
  assert.deepEqual(lines(back),lines(original));
  assert.deepEqual(lines(back).map(l=>l.line),read(back).people.map(n=>n.visitors.hero.line));
});
check('root','Public pilot through proof, correction, shift change and final departure',()=>{
  const original=JSON.stringify([area,play,policy]);
  const s=trusted(),corrected=tell(s,here);
  assert.equal(lines(spoken())[0].line,'Nessa asks you to fetch the driver.');
  assert.equal(lines(s)[0].line,'Nessa marks a space for your cart.');
  assert.equal(lines(corrected)[0].line,'Nessa waves you down the plank.');
  assert.deepEqual(lines(wait(corrected,4)),[
    {name:'Nessa',line:'Nessa hauls the plank aboard.'},
    {name:'Otis',line:'Otis checks the knots along the pier.'}
  ]);
  assert.deepEqual(lines(wait(corrected,6)),[]);
  assert.equal(JSON.stringify([area,play,policy]),original);
});
assert.equal(passed,13);
console.log('PASS all 13 offline NPC checks');
