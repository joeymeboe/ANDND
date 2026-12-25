// No actual keyring, account, network, device or game files. Install the fake
// before importing the desktop adapter. The only "key" is this test marker.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const processAPI=require('node:child_process');
const {setImmediate:tick}=require('node:timers/promises');
const {area,AreaPlay:P,AreaStore:S,disk}=require('./area-lib.cjs');
test('explicit keyring opt-in, expiry, cancellation, malformed secret and redaction',async t=>{
  const marker='sample-only-not-a-real-credential';
  const calls=[];
  let reply=callback=>callback(null,marker+'\n');
  t.mock.method(processAPI,'execFile',(file,args,opts,callback)=>{
    calls.push({file,args,opts});
    reply(callback);
  });
  const {configure}=require('../campaign/dm-host.cjs');
  const storage=disk(),v=S.open(storage);
  v.commit(S.add(v.data,S.fresh(area)));
  const read=()=>v.current;
  const suggest=h=>h.suggest(read,'I climb');
  const delivered=[];
  const transport=({packet,credential})=>{
    assert.equal(credential,marker);
    delivered.push(packet);
    return JSON.stringify({token:packet.token,index:packet.choices.find(c=>c.label==='Climb the ladder').index});
  };
  const legacy={transport,consent:true,keyring:true};
  assert.equal((await suggest(configure(legacy))).status,'offline');
  assert.equal(calls.length,0);
  // The old injected transport has no access to the desktop lookup. Rehearse
  // its cancellation and stale writer behavior with a pure fixture instead.
  const options={...legacy,fixtureLookup:signal=>new Promise(resolve=>
    reply((err,out)=>resolve(err||signal.aborted?null:out.replace(/\r?\n$/,''))))};
  for(const cfg of [{keyring:true,transport},{keyring:true,consent:true},{...options,consent:1},{...options,keyring:'yes'}])
    assert.equal((await suggest(configure(cfg))).status,'offline');
  const adapter=configure(options);
  assert.equal((await adapter.suggest(read,'I promise Tess I will return.')).status,'local');
  assert.equal(calls.length,0);
  const before=storage.rows.slice();
  const result=await suggest(adapter);
  assert.equal(result.status,'confirm');
  assert.equal(delivered.length,1);
  assert.deepEqual(storage.rows,before);
  assert.equal(calls.length,0);
  assert(!JSON.stringify([delivered,storage.rows,result,adapter]).includes(marker));
  for(const text of ['','short','invalid token with spaces',marker+'\nother','a'.repeat(4097)]){
    reply=callback=>callback(null,text);
    assert.deepEqual(await suggest(adapter),{status:'unavailable'});
  }
  reply=callback=>callback(Error(marker),marker);
  const noFallback=configure({...options,env:{ANDND_DM_API_KEY:marker}});
  assert.deepEqual(await suggest(noFallback),{status:'unavailable'});
  let resume;
  reply=callback=>{resume=callback};
  const interrupted=suggest(adapter);await tick();adapter.cancel();
  assert.equal(calls.length,0);
  resume(null,marker);assert.equal((await interrupted).status,'cancelled');
  const expired=suggest(adapter);await tick();
  v.send(P.request(area,read().play,{verb:'switch'}));
  resume(null,marker);assert.equal((await expired).status,'expired');
  const stalled=suggest(configure({...options,timeout:15}));
  assert.equal((await stalled).status,'timeout');
  resume(null,marker);await tick();
  assert.equal(delivered.length,1);
  reply=callback=>callback(null,marker);
  const error=await suggest(configure({...options,transport(){throw Error(marker)}}));
  assert.deepEqual(error,{status:'unavailable'});
  assert(!JSON.stringify([error,storage.rows]).includes(marker));
  const {floodgate,session,engage}=require('../campaign/autoplay-linked.cjs');
  const run=session(floodgate(),7);
  run.begin();assert.equal(engage(run),'victory');
  run.send({kind:'passage',id:'enter'});
  const count=calls.length;
  for(const kind of ['approach','away','waiting']){
    if(kind==='away')run.send({kind:'finish'});
    if(kind==='waiting')run.send({kind:'wait'});
    assert.equal((await adapter.suggest(()=>run.slot,'Talk to Ivo')).status,'local');
  }
  assert.equal(calls.length,count);
  console.log('PASS isolated fixture lookup, opt-in, no private speech, no fallback, stale or interrupted prompts, locked rooms and redaction');
});
