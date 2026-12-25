// Staged grants and action costs on distinct actors. Pipe --produce into
// --verify to reconstruct each prefix in a fresh offline process.
'use strict';
const {Characters:C}=require('../campaign/game-runtime.cjs'),assert=require('node:assert/strict');
const {createRules}=require('../campaign/production-rules.cjs');
const host=createRules(C),clone=structuredClone;
const heroes=[C.intro('wizard','leader'),C.intro('fighter','scout'),C.intro('wizard','ally')];
const approach={kind:'skill',ability:'wis',skill:'Perception',dc:14};
const aid={effects:{help:true},combat:true,helper:{actor:'ally',canAttempt:true,cooperative:true,action:'turn1'}};
const choice=(id,actor,request,grants=[])=>({id,actor,request,grants});
const source={version:host.version,id:'survey',actors:heroes,
  grants:[{id:'guide',actor:'leader',type:'guidance'},{id:'music',actor:'scout',type:'inspiration',sides:6}],
  decisions:[
    choice('look','leader',{...approach,...aid},['guide']),
    choice('assist','scout',approach,['music']),
    choice('notice','leader',approach,['guide']),
    choice('search','scout',{kind:'ability',ability:'str',dc:12},['music']),
    choice('other','leader',{...approach,...aid}),choice('last','scout',approach)
  ]};
const rounds=[
  {id:'party',kind:'group',decisions:['look','assist']},
  {id:'match',kind:'contest',decisions:['notice','search']},
  {id:'duplicate',kind:'group',decisions:['other','last']}
];
const collective=()=>host.collective(source,rounds);
const op=(revision,round,verb,...values)=>({revision,round,verb,request:'request'+revision,
  ...(values.length?{members:values.map((value,i)=>({actor:heroes[i].id,
    ...(verb==='roll'?{roll:{faces:value}}:{bonus:value})}))}:{})});
const tape=[
  op(0,'party','prepare'),op(1,'party','cancel'),
  op(2,'party','prepare'),op(3,'party','roll',[3,5],[5]),op(4,'party','confirm',{guidance:1},{inspiration:6}),
  op(5,'match','prepare'),op(6,'match','roll',[10],[11]),op(7,'match','confirm',{},{}),
];
function capture(){
  const g=collective();
  let state=g.start();
  const receipts=[g.checkpoint(state)];
  for(const c of tape){state=g.send(state,c);receipts.push(g.checkpoint(state))}
  return receipts;
}
let refusals=0;
const reject=fn=>{assert.throws(fn);refusals++};
function verify(records){
  const g=collective();
  assert.equal(records.length,9);
  const states=records.map(({head,text})=>g.restore(text,head));
  const final=states.at(-1);
  for(let i=0;i<states.length;i++){
    const current=states[i];
    assert.deepEqual(tape.slice(i).reduce(g.send,current),final);
    if(i)assert.deepEqual(g.send(current,tape[i-1]),current);
    reject(()=>g.restore(records[i].text,records[(i+1)%states.length].head));
  }
  assert.deepEqual(states[2].ledger,states[0].ledger);
  assert.equal(states[4].ledger.revision,0);
  assert.equal(states[4].entries.at(-1).result,null);
  assert.deepEqual(states[4].pending.rolls.map(x=>x.faces),[[3,5],[5]]);
  const group=states[5].entries.at(-1).result;
  assert.deepEqual(group.results.map(r=>r.total),[10,14]);
  assert.deepEqual(group.results.map(r=>r.success),[false,true]);
  assert.equal(group.passed,1);assert.equal(group.success,true);
  assert.equal(group.results[0].costs[0].actor,'ally');
  assert.deepEqual(final.ledger.spent,['guide','music']);
  assert.equal(final.ledger.revision,12);
  const match=final.entries.at(-1).result;
  assert.deepEqual(match.results.map(r=>r.total),[14,14]);
  assert.equal(match.winner,'tie');
  assert(!match.results.some(x=>Object.hasOwn(x,'success')));
  const rolled=states[4];
  for(const c of [op(4,'party','cancel'),op(4,'party','roll',[1,1],[1]),
    op(4,'party','confirm',{guidance:3},{inspiration:7}),
    op(4,'party','confirm',{inspiration:3},{guidance:1}),
    op(4,'party','confirm',{guidance:3}),op(4,'match','prepare')])
    reject(()=>g.send(rolled,c));
  for(const change of [m=>m.reverse(),m=>m[1].actor='ally',m=>m[1].bonus.faces=[20],
    m=>m[1].bonus.cost=0,m=>m[0].bonus.__unknown=true]){
    const altered=clone(tape[4]);change(altered.members);reject(()=>g.send(rolled,altered));
  }
  const bogus=clone(tape[3]);bogus.members[0].roll.actor='scout';
  reject(()=>g.send(states[3],bogus));
  reject(()=>g.send(states[7],op(7,'match','confirm',{guidance:2},{})));
  reject(()=>g.send(states[7],op(7,'match','confirm',{}, {inspiration:2})));
  reject(()=>g.send(final,op(8,'duplicate','prepare')));
  reject(()=>g.send(final,op(8,'match','prepare')));
  reject(()=>g.send(final,op(4,'party','confirm',{guidance:4},{})));
  assert.deepEqual(g.checkpoint(rolled),records[4]);
  const tampered=clone(final);tampered.ledger.spent.pop();
  reject(()=>g.checkpoint(tampered));
  const altered=clone(source);altered.grants[1].sides=8;
  reject(()=>host.collective(altered,rounds).restore(records[4].text,records[4].head));
  const changed=clone(rounds);changed[0].decisions.reverse();
  reject(()=>host.collective(source,changed).restore(records[4].text,records[4].head));
  for(const mutate of [(s,r)=>r.pop(),(s,r)=>r[2].id='party',(s,r)=>r[2].decisions[1]='look',
      s=>s.decisions[1].request={...approach,dc:10},s=>s.decisions[1].request={...approach,...aid},
      s=>s.decisions[5].actor='leader',s=>s.decisions[3].request.kind='passive',
      s=>s.decisions[0].request.helper.actor='leader',s=>s.decisions[1].grants=['guide']]){
    const s=clone(source),r=clone(rounds);mutate(s,r);
    reject(()=>host.collective(s,r));
  }
  console.log('PASS group settlement with separate grants, failed contribution still spent, one helper charge, half threshold, following contest tie, no partial settlement.');
  console.log('PASS',states.length,'prefix restores,',tape.length,'exact retransmissions and',refusals,'refusals. Roll cancellation, altered grants, repeated debit and changed authority rejected.');
}
if(process.argv[2]==='--produce')process.stdout.write(JSON.stringify(capture()));
else verify(process.argv[2]==='--verify'?JSON.parse(require('node:fs').readFileSync(0,'utf8')):capture());
