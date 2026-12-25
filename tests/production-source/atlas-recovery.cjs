'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {rehearsal}=require('../../campaign/production-source/atlas-recovery.cjs');
const {fixtureFactory}=require('./atlas-consequences.cjs');
const {digest}=require('../../campaign/rules-expansion/record.cjs');
async function run(){
  let input='';
  process.stdin.setEncoding('utf8');
  for await(const chunk of process.stdin)input+=chunk;
  const {files,raw,branchbook,cp,original,changed,expected}=JSON.parse(input);
  const {cases,make}=fixtureFactory(files,raw);
  const {setup,receipts,totals}=make(cases);
  const session=rehearsal(files,branchbook,raw,setup());
  const cmd=(state,verb)=>({request:'cmd'+state.revision,revision:state.revision,...state.plan,verb});
  if(process.argv.includes('--cold')){
    const read=session.resume(cp.text,cp.head);
    if(changed){
      assert.equal(read.phase,'resolved');
      const stage=read.witness('actor').length-1;
      assert.equal(read.witness('actor')[stage].total,totals[stage]);
      assert.deepEqual(read.witness('observer'),[]);
      assert.deepEqual(read.witness('other'),[]);
      const next=read.send(cmd(read,'continue'),cp.head);
      assert.equal(next.head,expected);
    }else{
      assert.equal(read.phase,'pending');
      const done=read.send(cmd(read,'confirm'),cp.head);
      assert.equal(done.head,expected);
    }
    console.log('PASS cold');
    return;
  }
  const stats={visits:0,cold:0,retries:0,refusals:0,completed:0};
  function deny(f){assert.throws(f);stats.refusals++;}
  const transport=Number(process.argv[2]);
  assert(Number.isSafeInteger(transport)&&transport>=3&&fs.fstatSync(transport).isFile());
  function cold(cp,changed,expected){
    // Separate the private child inputs from stdout and the published counts.
    fs.writeFileSync(transport,JSON.stringify({cp,changed,expected:expected.head})+'\n');
    stats.cold++;
  }
  deny(()=>rehearsal(files,branchbook,original,setup()));
  const other=rehearsal(files,branchbook,raw,setup({temporary:2}));
  const altered=make(cases,true).receipts;
  let current=session.start(receipts[0]);
  assert.notEqual(current.head,session.start(altered[0]).head);
  for(let i=0;i<cases.length;i++){
    const open=cp=>session.resume(cp.text,cp.head);
    const ready=open(current);
    assert.equal(ready.phase,'ready');
    deny(()=>ready.next(receipts[i+1],current.head));
    deny(()=>other.resume(current.text,current.head));
    const pending=ready.send(cmd(ready,'preview'),current.head);
    const review=open(pending);
    const confirm=cmd(review,'confirm');
    const cancelled=review.send(cmd(review,'cancel'),pending.head);
    assert.equal(open(cancelled).phase,'ready');
    deny(()=>open(cancelled).send(confirm,cancelled.head));
    deny(()=>review.send(confirm,current.head));
    deny(()=>review.next(receipts[i+1],pending.head));
    const done=review.send(confirm,pending.head);
    cold(pending,false,done);
    const resolved=open(done);
    assert.equal(resolved.phase,'resolved');
    deny(()=>resolved.next(receipts[i+1],done.head));
    assert.deepEqual(resolved.send(confirm,done.head),done);
    stats.retries++;
    deny(()=>session.resume(pending.text,done.head));
    const fake=JSON.parse(done.text);
    fake.decision='a'.repeat(64);
    const text=JSON.stringify(fake);
    deny(()=>session.resume(text,digest(text)));
    const completed=resolved.send(cmd(resolved,'continue'),done.head);
    cold(done,true,completed);
    const settled=open(completed);
    assert.equal(settled.phase,'settled');
    assert.equal(settled.witness('actor').length,i+1);
    deny(()=>settled.next(receipts[i],completed.head));
    deny(()=>settled.next(altered[i+1],completed.head));
    if(i+1<cases.length)current=settled.next(receipts[i+1],completed.head);
    else{
      assert.equal(settled.plan,null);
      stats.completed++;
    }
    stats.visits++;
  }
  console.log('PASS',JSON.stringify(stats));
}
run().catch(e=>{
  const ns=e.stack.split('\n').map(x=>x.match(/(?:atlas-\w+|record|regions-v2)\.cjs:(\d+):\d+/)?.[1]).filter(Boolean);
  console.error('STOP '+ns.join(','));process.exitCode=1;
});
