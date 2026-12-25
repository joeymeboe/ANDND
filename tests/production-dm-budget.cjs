// Synthetic-only desktop. Block external I/O before loading the real handler.
'use strict';
const assert=require('node:assert/strict');
const crypto=require('node:crypto'), fs=require('node:fs'), path=require('node:path'),os=require('node:os');
const {mock,test,after}=require('node:test');
const count={credential:0,transport:0};
let response='ok',interrupt;
mock.method(require('node:child_process'),'execFile',(file,args,opts,cb)=>{
  assert.equal(file,'/usr/bin/secret-tool');
  assert.deepEqual(args,['lookup','application','ANDND','purpose','dm-api']);
  assert.equal(opts.shell,false);assert(opts.timeout<=3000&&opts.maxBuffer<=4098);
  assert.ok(opts.signal instanceof AbortSignal);count.credential++;
  if(interrupt)interrupt.abort();
  cb(null,'fake-only-not-a-real-key');
});
mock.method(globalThis,'fetch',async(_url,{body})=>{
  count.transport++;
  const request=JSON.parse(body),packet=JSON.parse(request.input[0].content);
  assert.deepEqual(Object.keys(packet).sort(),['choices','text','token']);
  assert.equal(request.max_output_tokens,96);
  if(response==='lost')throw Error('test-only-body');
  const usage={input_tokens:response==='over'?8193:5,output_tokens:9};
  usage.total_tokens=usage.input_tokens+usage.output_tokens;
  return Response.json({object:'response',status:'completed',output:[
    {type:'message',role:'assistant',status:'completed',
      content:[{type:'output_text',text:JSON.stringify({token:packet.token,index:0})}]}],
    ...response==='unknown'?{}:{usage}});
});
const {configure}=require('../campaign/dm-host.cjs');
const {DMLink:L}=require('../campaign/game-runtime.cjs');
const {usage}=require('../campaign/dm-usage.cjs');
const {serve}=require('../campaign/dm-desktop.cjs');
const consent='one-paid-request';
function temporary(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-quote-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));return dir;
}
const host=(directory,model='offline-model')=>configure({consent:true,keyring:true,openai:{model,directory}});
function query(n,play=1){
  const session=L.digest(['play',play]),turn=L.digest([n]),mode=n%2?'story':'tactical',text='Walk to the overlook';
  return L.validate({session,turn,mode,text,version:1,operation:L.digest([session,turn,mode,text.toLowerCase()]),
    choices:['Take the path','Stand ready'].map((label,index)=>({label,index}))});
}
const meta=({session,operation,mode})=>({session,operation,mode});
const quote=(h,r)=>h.quote(meta(r));
const run=(h,r,review=quote(h,r),signal=new AbortController().signal)=>h.rank({request:r,review,consent},signal);
after(()=>mock.restoreAll());

test('v1 cannot dispatch, wrong version rejected, no phrases sent for a quote, independent charges survive', async t=>{
  const dir=temporary(t),h=host(dir),key=await L.pairing('01'.repeat(16)),q=query(1);
  let incoming,outgoing;
  const server=serve({box:{read:()=>incoming,write:x=>outgoing=x},key,host:h});
  async function emit(msg){incoming=await L.seal(key,'ask',msg);await server.poll();return L.open(key,'reply',outgoing)}
  const fingerprint=L.digest(q);
  const legacy=await emit({id:L.token(),kind:'offer',fingerprint});assert.equal(legacy.live,false);
  const wrong=await emit({kind:'review',id:L.token(),version:3,fingerprint,...meta(q)});
  assert.equal(wrong.status,'incompatible');
  const req={kind:'review',id:L.token(),version:2,fingerprint,...meta(q)};
  const reply=await emit(req);
  assert.equal(reply.status,'ready');
  assert.deepEqual(reply.review.allowance,{play:3,total:12,input:8192,output:96});
  assert.ok(!JSON.stringify([req,reply]).includes(q.text));
  assert.deepEqual(fs.readdirSync(dir),[]);
  assert.throws(()=>h.quote({...meta(q),mode:'auto'}));
  assert.throws(()=>h.quote({...meta(q),text:'personal'}));
  for(const bad of [{...q,mode:'auto'},{...q,text:'Tell Mira the oath'},{...q,choices:[]}]){
    assert.equal((await run(h,bad,reply.review)).status,'unavailable');
  }
  assert.deepEqual(count,{credential:0,transport:0});
  server.close();
  const different=host(dir,'changed-config');
  assert.equal((await run(different,q,reply.review)).status,'unavailable');
  assert.equal((await run(h,query(2))).status,'suggest');
  assert.equal((await run(h,q,reply.review)).status,'changed');
  assert.deepEqual(count,{credential:1,transport:1});
  interrupt=new AbortController();
  assert.equal((await run(h,q,quote(h,q),interrupt.signal)).status,'cancelled');
  interrupt=null;
  assert.deepEqual(count,{credential:2,transport:1});
  response='lost';
  assert.equal((await run(h,query(3))).status,'unavailable');
  assert.throws(()=>quote(host(dir),query(4)),{code:'budget'});
  assert.throws(()=>quote(host(dir),query(3)),{code:'duplicate'});
  assert.deepEqual(host(dir).audit(),{version:1,attempts:3,reservedInput:24576,reservedOutput:288,
    knownInput:5,knownOutput:9,unmeasured:2,overruns:0,outcomes:{pending:0,ok:1,failed:0,cancelled:1,unknown:1}});
  for(const file of fs.readdirSync(dir)){
    const text=fs.readFileSync(path.join(dir,file),'utf8');
    for(const s of [q.text,q.session,q.operation,'test-only-body','fake-only-not-a-real-key','Take the path','offline-model'])
      assert.ok(!text.includes(s));
  }
});
test('missing usage stays unknown, overrun counted and later requests suspended across plays',async t=>{
  const dir=temporary(t),h=host(dir),q=query(7);
  response='unknown';assert.equal((await run(h,q)).status,'unavailable');
  response='over';assert.equal((await run(h,query(8))).status,'unavailable');
  assert.equal(h.audit().overruns,1);assert.equal(h.audit().unmeasured,1);
  assert.equal(h.audit().reservedInput,8192+8193);
  assert.throws(()=>quote(host(dir),query(9,2)),{code:'budget'});
});
test('read pre-upgrade rows unchanged and compare independent caps across 4 plays and 12 attempts',async t=>{
  const dir=temporary(t);response='ok';
  const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
  const old=query(0,1);
  for(const [file,value] of Object.entries({limits:{maxInput:24576,maxOutput:288,maxRequests:3,maxTotalRequests:12},
    usage:[{session:hash('session:'+old.session),operation:hash('operation:'+old.operation),
      input:8192,output:96,status:'pending',inputTokens:0,outputTokens:0}]})){
    const text=JSON.stringify(value);fs.writeFileSync(path.join(dir,file),hash(text)+'\n'+text+'\n',{mode:0o600});
  }
  assert.throws(()=>quote(host(dir),old),{code:'duplicate'});
  for(let n=1;n<12;n++){
    const h=host(dir,'model-'+n),play=1+Math.floor(n/3),q=query(n,play);
    const r=quote(h,q);assert.equal(r.allowance.play,3-n%3);assert.equal(r.allowance.total,12-n);
    assert.equal((await run(h,q,r)).status,'suggest');
    assert.throws(()=>quote(h,q),{code:'duplicate'});
    assert.equal(h.audit().attempts,n+1);
    if(n%3===2)assert.throws(()=>quote(h,query(99,play)),{code:'budget'});
  }
  const h=host(dir);assert.throws(()=>quote(h,query(13,8)),{code:'budget'});
  assert.equal(h.audit().outcomes.unknown,1);assert.equal(h.audit().outcomes.ok,11);
  assert.equal(h.audit().reservedOutput,1152);
});
test('reservation lock guards an exact remaining quote, an abandoned attempt cannot be reused',t=>{
  const dir=temporary(t),book=usage({directory:dir});
  const a={session:L.digest([1]),operation:L.digest([2]),input:100,output:10},b={...a,operation:L.digest([3])};
  const old=book.quote(a),ticket=book.reserve(b,old);
  assert.throws(()=>usage({directory:dir}).quote(a),{code:'busy'});
  book.finish(ticket,{status:'failed'});
  assert.throws(()=>book.reserve(a,old),{code:'changed'});
  assert.equal(book.audit().attempts,1);
});

test('byte and measured token ceilings are inclusive, with no network',async()=>{
  const {checkBody,createTransport,CAPS}=require('../campaign/dm-openai.cjs');
  const model='fixture',token='f'.repeat(40);
  const pack={token,text:'Climb the steps',choices:[{index:0,label:'Wait'},{index:1,label:'界'.repeat(1800)}]};
  const gap=CAPS.requestBytes-checkBody(model,pack);
  assert.ok(gap>0);
  pack.choices[1].label+='A'.repeat(gap);
  assert.equal(checkBody(model,pack),8192);
  pack.choices[1].label+='A';
  assert.throws(()=>checkBody(model,pack));
  pack.choices[1].label='Climb';
  let input=8192,output=96,extra=0,n=0;
  const transport=createTransport({model,request:async()=>{
    n++;
    const text=JSON.stringify({object:'response',status:'completed',output:[{type:'message',role:'assistant',
      status:'completed',content:[{type:'output_text',text:JSON.stringify({token,index:1})}]}],
      usage:{input_tokens:input,output_tokens:output,total_tokens:input+output}});
    return new Response(text.padEnd(32768+extra),{headers:{'content-type':'application/json'}});
  }});
  const call=()=>transport({packet:pack,credential:'synthetic-only'});
  assert.equal((await call()).outputTokens,96);
  output++;await assert.rejects(call());output--;
  input++;await assert.rejects(call());input--;
  extra++;await assert.rejects(call());
  assert.equal(n,4);
});

test('only the foreground observer gets a fixed diagnosis after the reservation closes',async t=>{
  const directory=temporary(t),notices=[],q=query(23);
  const marker='canary-private-provider-text';
  const request=t.mock.method(globalThis,'fetch',async()=>Response.json(
    {error:{code:'project_spend_limit_exceeded',message:marker}},{status:429}));
  const h=configure({consent:true,keyring:true,openai:{directory,model:'fixture-model'},onFailure:reason=>{
    notices.push([reason,h.audit().outcomes.unknown]);
    throw Error('unavailable terminal');
  }});
  const review=quote(h,q);
  assert.equal(request.mock.callCount(),0);
  assert.deepEqual(await run(h,q,review),{status:'unavailable'});
  assert.deepEqual(notices,[['HTTP 429 - project spending limit.',1]]);
  assert.throws(()=>quote(h,q),{code:'duplicate'});
  assert.equal(request.mock.callCount(),1);
  assert.equal(h.audit().unmeasured,1);
  const saved=fs.readFileSync(path.join(directory,'usage'),'utf8');
  for(const text of [marker,'project spending limit',q.text,'fake-only-not-a-real-key'])assert(!saved.includes(text));
});

test('no unmetered desktop lookup, mock parser errors and reports omit all synthetic markers',async t=>{
  const directory=temporary(t),start={...count};
  const q=query(21),disabled=()=>{throw Error('Unexpected injected transport')};
  for(const settings of [{},{consent:true,keyring:true,transport:disabled},{keyring:true,openai:{model:'fixture',directory}},
    {consent:true,keyring:true,transport:disabled,openai:{model:'fixture',directory}},
    {consent:true,keyring:true,fixtureLookup:disabled,openai:{model:'fixture',directory}}]){
    const h=configure(settings);
    assert.equal((await h.suggest(disabled,q.text)).status,'offline');
  }
  const marker='canary-body-for-redaction';
  const msgs=[];
  const warn=t.mock.method(console,'warn',(...x)=>msgs.push(x));
  const error=t.mock.method(console,'error',(...x)=>msgs.push(x));
  const print=t.mock.method(console,'log',(...x)=>msgs.push(x));
  const reject=t.mock.method(globalThis,'fetch',async()=>new Response('{"response":"'+marker+'",',
    {headers:{'content-type':'application/json'}}));
  const h=host(directory);
  const review=quote(h,q);
  assert.deepEqual(start,count);
  const failed=await run(h,q,review);
  assert.equal(failed.status,'unavailable');assert.equal(h.audit().unmeasured,1);
  assert.equal(reject.mock.callCount(),1);assert.equal(count.credential-start.credential,1);
  assert.throws(()=>quote(h,q),{code:'duplicate'});
  [warn,error,print,reject].forEach(f=>f.mock.restore());
  const traces=JSON.stringify([msgs,failed,h.audit(),h.summary(q.session),...fs.readdirSync(directory)
    .map(file=>fs.readFileSync(path.join(directory,file),'utf8'))]);
  for(const value of [q.text,...q.choices.map(c=>c.label),marker,'fake-only-not-a-real-key',q.operation,q.session])
    assert(!traces.includes(value));
  assert.deepEqual(msgs,[]);
  const game=name=>fs.readFileSync(path.resolve(__dirname,'../game/'+name+'.js'),'utf8');
  for(const module of ['dm-link','dm-link-ui','dm-narrator','dm-tactics','area-dm']){
    assert.doesNotMatch(game(module),/secret-tool|ANDND_DM_API_KEY|api\.openai\.com|\bfetch\s*\(|\.dm-usage|private\/campaigns/);
  }
  // The enrolled app uses a pinned desktop transport. Provider access
  // remains desktop-only even though Android needs network permission.
  const manifest=fs.readFileSync(path.resolve(__dirname,'../android/AndroidManifest.xml'),'utf8');
  assert.deepEqual([...manifest.matchAll(/<uses-permission android:name="([^"]+)"/g)].map(m=>m[1]),
    ['android.permission.REQUEST_INSTALL_PACKAGES','android.permission.INTERNET']);
  assert(manifest.includes('android:usesCleartextTraffic="false"'));
  const dir=path.resolve(__dirname,'../android/src/io/joey/briarwick');
  for(const name of fs.readdirSync(dir).filter(n=>n.endsWith('.java')))
    assert.doesNotMatch(fs.readFileSync(path.join(dir,name),'utf8'),/secret-tool|ANDND_DM_API_KEY|api\.openai\.com|\.dm-usage/);
});
