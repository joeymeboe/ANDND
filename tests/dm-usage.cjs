'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {usage}=require('../campaign/dm-usage.cjs');
const id=n=>n.toString(16).padStart(64,'0');
const attempt=(n,session=1)=>({session:id(session),operation:id(n),input:10,output:6});
function local(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-guard-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  return path.join(root,'usage');
}
function child(directory,script){
  // No inherited credentials, provider, live input, timers or network.
  const result=spawnSync(process.execPath,['-e',`
    const assert=require('node:assert/strict');
    const {usage}=require(${JSON.stringify(require.resolve('../campaign/dm-usage.cjs'))});
    const u=usage({directory:process.argv[1]});
    const id=${id},attempt=${attempt};
    ${script}`,directory],{env:{},stdio:'inherit',timeout:5000});
  assert.equal(result.status,0);
}

test('conservative budget, exact limits, duplicate operations and total cap survive reopening',t=>{
  const directory=local(t),u=usage({directory,maxRequests:3,maxInput:20,maxOutput:12,maxTotalRequests:3});
  const ticket=u.reserve(attempt(1));
  assert.deepEqual(u.summary(id(1)),{requests:1,input:10,output:6,inputTokens:0,outputTokens:0,
    pending:true,totalRequests:1});
  assert.throws(()=>u.finish({}, {status:'cancelled'}),{code:'unavailable'});
  u.finish(ticket,{status:'ok',inputTokens:2,outputTokens:1});
  assert.throws(()=>u.finish(ticket,{status:'ok'}),{code:'unavailable'});
  const reopened=usage({directory});
  assert.throws(()=>reopened.reserve(attempt(1,2)),{code:'duplicate'});
  assert.throws(()=>reopened.reserve({...attempt(2),input:11}),{code:'budget'});
  assert.throws(()=>reopened.reserve({...attempt(2),output:7}),{code:'budget'});
  reopened.finish(reopened.reserve(attempt(2)),{status:'cancelled'});
  assert.throws(()=>u.reserve(attempt(3)),{code:'budget'});
  assert.deepEqual(u.summary(id(1)),{requests:2,input:20,output:12,inputTokens:2,outputTokens:1,
    pending:false,totalRequests:2});
  u.finish(u.reserve(attempt(3,2)),{status:'failed'});
  assert.throws(()=>reopened.reserve(attempt(4,3)),{code:'budget'});
});

test('one live process at a time, abandoned operations remain charged and cannot be retried',t=>{
  const directory=local(t),u=usage({directory,maxRequests:2});
  const ticket=u.reserve(attempt(1));
  child(directory,`
    assert.throws(()=>u.reserve(attempt(1)),{code:'duplicate'});
    assert.throws(()=>u.reserve(attempt(2,2)),{code:'busy'});
  `);
  u.finish(ticket,{status:'unknown'});
  child(directory,'u.reserve(attempt(2));'); // Exit before finish.
  fs.writeFileSync(path.join(directory,'.writing'),'partial',{mode:0o600}); // Interrupted write.
  assert.equal(u.summary(id(1)).pending,true);
  assert.throws(()=>u.reserve(attempt(2,2)),{code:'duplicate'});
  assert.throws(()=>u.reserve(attempt(3)),{code:'budget'});
  u.finish(u.reserve(attempt(3,2)),{status:'ok',inputTokens:15,outputTokens:0});
  assert.equal(u.summary(id(2)).input,15);
  assert.equal(u.summary(id(1)).pending,false);
  assert.equal(u.summary(id(1)).input,20);
  assert.throws(()=>u.reserve(attempt(2)),{code:'duplicate'});
});

test('redacted data, owner-only files, malformed inputs and damaged storage fail closed',t=>{
  const directory=local(t),u=usage({directory});
  const denied=fn=>assert.throws(fn,e=>e.code==='unavailable'&&!e.message.includes(directory));
  denied(()=>u.reserve({...attempt(1),operation:'not-opaque'}));
  denied(()=>u.reserve({...attempt(1),text:'extra-field'}));
  denied(()=>u.reserve({...attempt(1),input:1.5}));
  const ticket=u.reserve(attempt(1));
  denied(()=>u.finish(ticket,{status:'extra-field'}));
  assert.equal(u.summary(id(1)).requests,1);
  assert.equal(fs.statSync(directory).mode&0o777,0o700);
  for(const name of fs.readdirSync(directory)){
    const file=path.join(directory,name);
    assert.equal(fs.statSync(file).mode&0o777,0o600);
    const bytes=fs.readFileSync(file,'utf8');
    assert.ok(!bytes.includes(id(1))&&!bytes.includes('extra-field'));
  }
  const file=path.join(directory,'usage'),snapshot=fs.readFileSync(file,'utf8');
  fs.chmodSync(file,0o644);
  denied(()=>u.summary(id(1)));
  fs.chmodSync(file,0o600);
  fs.writeFileSync(file,snapshot.replace('"input":10','"input":1'));
  denied(()=>u.reserve(attempt(2)));
  fs.unlinkSync(file);
  denied(()=>u.reserve(attempt(2)));
  fs.symlinkSync('limits',file);
  denied(()=>u.summary(id(1)));
});
