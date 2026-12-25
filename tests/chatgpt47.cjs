// Offline end-to-end contract. Never use a real credential or provider.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {setImmediate:next}=require('node:timers/promises');
const {fake}=require('./chatgpt-auth47.cjs');
const app=require('../campaign/chatgpt47.cjs');
const {prepare,infer}=require('../campaign/chatgpt-stream47.cjs');
const {create}=require('../campaign/ask-dm47.cjs');
const packet={question:'What can I see?',facts:['A door is within reach.','A passage is available.'],actions:['Open the door']};
const fact={kind:'facts',indices:[0,1]},choice={kind:'action',index:0},clarify={kind:'clarify'};
const event=data=>'event: '+data.type+'\r\ndata: '+JSON.stringify(data)+'\r\n\r\n';
function stream(result,override={},extra='',fragment){
  const answer=result===choice?{kind:'action',indices:[0]}:result===clarify?{kind:'clarify',indices:[]}:result;
  const text=JSON.stringify({answer});
  const response={id:'demo',status:'completed',output:[{type:'reasoning'},{type:'message',role:'assistant',
    status:'completed',content:[{type:'output_text',text}]}],...override};
  const bytes=Buffer.from(': keep alive\r\n\r\n'+extra+event({type:'response.output_text.delta',delta:fragment??text})+
    event({type:'response.completed',response})+'data: [DONE]\n\n');
  return new Response(new ReadableStream({start(ctrl){
    for(let i=0;i<bytes.length;i+=13)ctrl.enqueue(bytes.subarray(i,i+13));
    ctrl.close();
  }}),{headers:{'content-type':'text/event-stream; charset=utf-8'}});
}
const call=(response)=>infer({packet:prepare(packet),access:'fake',signal:new AbortController().signal,
  fetcher:async(url,options)=>{
    assert.equal(url,'https://api.openai.com/v1/responses');assert.equal(options.method,'POST');
    const body=JSON.parse(options.body);assert.deepEqual(Object.keys(body).sort(),['input','instructions','model','reasoning','store','stream','text']);
    assert.equal(body.model,'gpt-6-luna');assert.deepEqual(body.reasoning,{effort:'low'});
    const format=body.text.format;
    assert.equal(format.type,'json_schema');assert.equal(format.strict,true);
    const schema=format.schema.properties.answer;
    assert.deepEqual(schema.required,['kind','indices']);
    assert.deepEqual(schema.properties.kind.enum,['facts','action','clarify']);
    assert.equal(schema.properties.indices.items.maximum,1);
    assert.equal(body.stream,true);assert.equal(body.store,false);
    assert.deepEqual(JSON.parse(body.input[0].content),packet);
    return response;
  }});
async function parser(){
  for(const answer of [fact,choice,clarify])assert.deepEqual(await call(stream(answer)),answer);
  const item={type:'message',role:'assistant',status:'completed',
    content:[{type:'output_text',text:JSON.stringify({answer:fact})}]};
  const envelope={object:'response',status:'completed',output:[item]};
  const wire=async(body,mime)=>call(new Response(new ReadableStream({start(c){
    for(const byte of Buffer.from(body))c.enqueue(Uint8Array.of(byte));
    c.close();
  }}),{headers:mime?{'Content-Type':mime}:{}}));
  for(const mime of [undefined,'text/plain','application/json','application/octet-stream']){
    assert.deepEqual(await wire(event({type:'response.completed',response:envelope}),mime),fact);
    assert.deepEqual(await wire('\ufeff  '+JSON.stringify(envelope,null,2),mime),fact);
  }
  assert.deepEqual(await wire('data: '+JSON.stringify({type:'response.completed',response:envelope})+'\n\n','application/json'),fact);
  assert.deepEqual(await wire(JSON.stringify({type:'response.completed',response:envelope}),'application/json'),fact);
  const rejected=async(body,stage,mime)=>assert.rejects(wire(body,mime),e=>e.state==='stream-error'&&e.stage===stage);
  await rejected('','empty');
  await rejected('<html>Sign in</html>','html','text/plain');
  await rejected(JSON.stringify(envelope),'html','text/html');
  await rejected(JSON.stringify({answer:fact}),'json-envelope','application/json');
  await rejected(JSON.stringify({...envelope,status:'in_progress'}),'json-envelope','application/json');
  await rejected(JSON.stringify({...envelope,output:[item,item]}),'message','application/json');
  await rejected(JSON.stringify(envelope).slice(0,-1),'decode','application/json');
  await assert.rejects(wire('{"error":{"code":"subscription_sharing_usage_limit_exceeded"}}','application/json'),e=>e.state==='limit');
  console.log('PASS mislabeled stream, fragmented prefixes, validated JSON, HTML, partial bodies, error and ambiguous response rejection');
  const done=event({type:'response.output_item.done',item});
  assert.deepEqual(await call(stream(fact,{output:[]},event({type:'response.metadata'})+done)),fact);
  await assert.rejects(call(stream(choice,{},done)),e=>e.state==='stream-error');
  // A subscription stream can finish without repeating the full output.
  const meta=event({type:'codex.response.metadata',text:'never an answer'});
  assert.deepEqual(await call(stream(fact,{output:[],status:undefined},meta)),fact);
  assert.deepEqual(await call(stream(fact,{output:undefined},meta)),fact);
  await assert.rejects(call(stream(fact,{},event({type:'response.output_text.delta',delta:42}))),
    e=>e.state==='stream-error'&&e.stage==='message');
  const unfinished=event({type:'response.output_text.delta',delta:JSON.stringify({answer:fact})});
  await assert.rejects(call(new Response(unfinished,{headers:{'Content-Type':'text/event-stream'}})),e=>e.state==='incomplete');
  await assert.rejects(call(stream(fact,{},event({type:'response.incomplete'}))),e=>e.state==='incomplete');
  await assert.rejects(call(stream(fact,{},event({type:'response.refusal.done'}))),e=>e.state==='refused');
  for(const bad of [{kind:'action',indices:[1]},{kind:'action',indices:[0,1]},{kind:'clarify',indices:[0]},
    {...choice,index:2},{...choice,extra:1},{...fact,indices:[0,0]},{...fact,indices:[2]},
    {kind:'text',text:'forged'},null])await assert.rejects(call(stream(bad)));
  for(const raw of [stream(choice,{status:'incomplete'}),stream(choice,{output:[{type:'tool_call'}]}),
    stream(choice,{},event({type:'response.refusal.delta'})),stream(choice,{},'','mismatch'),
    new Response('data: {}\n\n',{headers:{'Content-Type':'text/event-stream'}}),
    new Response(event({type:'response.created'}),{headers:{'Content-Type':'text/event-stream'}}),
    new Response('x'.repeat(262145),{headers:{'Content-Type':'text/event-stream'}})])await assert.rejects(call(raw));
  for(const [code,state] of [[401,'sign-in-required'],[403,'rejected'],[429,'limit'],[503,'unavailable']])
    await assert.rejects(call(Response.json({detail:'diagnostic'},{status:code})),e=>e.state===state);
  for(const bad of [{...packet,question:'X\nY'},{...packet,role:'hero'},{...packet,actions:Array(25).fill('a')},
    {...packet,question:'   '}])assert.throws(()=>prepare(bad));
  assert.equal(prepare({...packet,facts:[],actions:[]}).facts,0);
  console.log('PASS bounded SSE, three result kinds, failures, refusal, truncation, references, unsupported data and limits');
}
async function scenario(run){
  const f=fake(),signed=f.start();
  const log=[],instances=[];
  const context={f,log,response:()=>stream(fact)};
  function host(){
    const a=app.open({root:f.root,vault:f.options.vault,now:f.options.now,fetcher:async(url,opts)=>{
      if(url!=='https://api.openai.com/v1/responses')return f.options.fetcher(url,opts);
      assert(opts.headers.Authorization.startsWith('Bearer access_fixture_'));
      log.push(JSON.parse(opts.body));
      return context.response(opts);
    }});
    instances.push(a);
    return a;
  }
  try{
    const h=host();
    assert.equal(h.status().state,'signed-out');
    await signed.finish(signed.params);
    const q={operation:'1'.repeat(32),actor:'hero',stamp:'a'.repeat(64),play:'b'.repeat(32),binding:h.status().binding,packet,current:()=>true};
    await run({...context,context,h,host,q});
    assert.doesNotMatch(fs.readFileSync(path.join(f.root,'chatgpt47','attempts'),'utf8'),/can I see|access_fixture|refresh_fixture|door|bbbbbbbbbbbb|aaaaaaa|hero/);
  }finally{instances.forEach(i=>i.close());f.cleanup()}
}
async function settle(h,q){
  let r;
  for(let k=0;k<100;k++){
    await next();r=h.read(q.operation);if(r.state!=='pending')return r;
  }
  throw Error('Fixture did not finish');
}
async function guard(){
  await scenario(async({h,q,log,host,f})=>{
    f.store.save({...f.store.config(),localLimits:true});
    assert.equal(h.send({...q,current:()=>false}).state,'invalid');
    assert.equal(h.send({...q,binding:'f'.repeat(48)}).state,'invalid');
    f.locked=true;
    assert.equal(h.send(q).state,'pending');
    assert.deepEqual(await settle(h,q),{state:'unavailable',used:false});
    assert.equal(f.store.attempts().rows.length,0);f.locked=false;
    q.operation='2'.repeat(32);
    assert.equal(h.send(q).state,'pending');assert.equal(h.cancel(q.operation).used,false);await next();
    assert.equal(f.store.attempts().rows.length,0);assert.equal(log.length,0);
    let still=true;
    q.operation='3'.repeat(32);h.send({...q,current:()=>still});await Promise.resolve();still=false;
    assert.equal((await settle(h,q)).used,false);assert.equal(log.length,0);
    q.operation='4'.repeat(32);
    assert.equal(h.send(q).state,'pending');assert.equal(h.send(q).state,'pending');
    assert.equal(h.send({...q,actor:'ally'}).state,'invalid');
    assert.equal(host().send(q).state,'unavailable');
    assert.equal((await settle(h,q)).state,'complete');
    assert.equal(h.send(q).state,'complete');
    assert.equal(host().send(q).state,'unknown');
    assert.equal(log.length,1);
    const ledger=f.store.attempts();ledger.rows[0].state='sent';f.store.saveAttempts(ledger);
    assert.equal(host().send(q).state,'unknown');
    for(let i=1;i<12;i++){
      const a={...q,play:Math.floor(i/3).toString(16).padStart(32,'b'),operation:i.toString(16).padStart(32,'0')};
      if(i<3)a.play=q.play;
      assert.equal(h.send(a).state,'pending');assert.equal((await settle(h,a)).state,'complete');
      if(i===2)assert.deepEqual(h.send({...q,operation:'c'.repeat(32)}),{state:'play-limit',used:false});
    }
    assert.equal(h.status().state,'limit');
    assert.equal(h.send({...q,operation:'d'.repeat(32),play:'d'.repeat(32)}).state,'limit');
    assert.equal(log.length,12);
    f.store.save({...f.store.config(),localLimits:false});
    const resumed=host(),more={...q,operation:'c'.repeat(32)};
    assert.equal(resumed.status().state,'ready');
    assert.equal(resumed.send(more).state,'pending');
    assert.equal((await settle(resumed,more)).state,'complete');
    assert.equal(host().send(q).state,'unknown');
    assert.equal(log.length,13);
    f.store.save({...f.store.config(),localLimits:true});
    assert.equal(resumed.status().state,'limit');
    f.store.save({...f.store.config(),localLimits:false});
    fs.writeFileSync(path.join(f.root,'chatgpt47','attempts'),'damaged');
    assert.equal(h.status().state,'unavailable');
    assert.equal(h.send({...q,operation:'e'.repeat(32)}).state,'unavailable');
    assert.equal(log.length,13);
  });
  await scenario(async({h,q,log,context,f})=>{
    context.response=opts=>new Promise((_,reject)=>opts.signal.addEventListener('abort',()=>reject(Error('aborted'))));
    h.send(q);await next();assert.equal(log.length,1);assert.equal(h.cancel(q.operation).used,true);await next();
    assert.equal(f.store.attempts().rows[0].state,'cancelled');
    assert.equal(h.send(q).state,'cancelled');
    q.operation='7'.repeat(32);
    context.response=()=>Response.json({error:{code:'subscription_sharing_usage_limit_exceeded'}},{status:429});
    h.send(q);assert.deepEqual(await settle(h,q),{state:'limit',used:true,attempt:2});
    assert.equal(f.store.attempts().rows[1].reason,'limit');
    assert.equal(log.length,2);
    q.operation='8'.repeat(32);
    context.response=()=>stream(choice,{},'','conflict');
    h.send(q);assert.deepEqual(await settle(h,q),{state:'stream-error',used:true,attempt:3});
    assert.equal(f.store.attempts().rows.at(-1).stage,'mismatch');
    q.operation='9'.repeat(32);
    context.response=()=>new Response('<html>PRIVATE</html>',{headers:{'content-type':'text/html; private=SECRET'}});
    h.send(q);assert.equal((await settle(h,q)).state,'stream-error');
    const failed=f.store.attempts().rows.at(-1);
    assert.equal(failed.stage,'html');assert.equal(failed.media,'html');
    assert.doesNotMatch(JSON.stringify(failed),/PRIVATE|SECRET/);
    assert.equal(log.length,4);
  });
  console.log('PASS consent, reservation, stale decision, duplicate, cancel, interrupted dispatch, restart, limits and storage failure');
}
async function joined(){
  await scenario(async({h,q,log,context})=>{
    const v={actor:q.actor,stamp:q.stamp,sheet:{creator:2},revision:1,together:false,
      facts:['private fixture'],text:'private fixture',actions:[{id:'local',verb:'inspect',label:'Open the door'},
        {id:'passage',verb:'go',label:'Go · Passage'}]};
    const before=structuredClone(v);
    const session={handle:input=>{assert.equal(input.op,'resume');return structuredClone(v)}};
    const dm=create(session,h),peer='pseudo-device';
    const ask=()=>dm.handle(peer,{op:'dm-review',play:q.play,actor:q.actor,stamp:q.stamp,question:packet.question});
    const review=ask();
    assert.equal(review.state,'reviewed');assert.equal(log.length,0);
    const r={play:q.play,actor:q.actor,stamp:q.stamp,operation:review.operation,review:review.review};
    const send=()=>dm.handle(peer,{...r,op:'dm-send'});
    assert.equal(send().state,'pending');assert.equal(send().state,'pending');
    await settle(h,r);
    const recovered=dm.handle(peer,{...r,op:'dm-status'});
    assert.deepEqual(recovered,{state:'complete',used:true,result:{kind:'facts',facts:review.packet.facts}});
    assert.deepEqual(send(),recovered);
    assert.equal(log.length,1);assert.deepEqual(JSON.parse(log[0].input[0].content),review.packet);
    assert.doesNotMatch(JSON.stringify(log[0]),/private fixture|pseudo-device|aaaaaa|bbbbbb|access_fixture_/);
    assert.deepEqual(v,before);
    const second=ask();r.operation=second.operation;r.review=second.review;
    let release;context.response=()=>new Promise(ok=>{release=ok});
    send();await next();v.actor='ally';release(stream(fact));await next();
    assert.equal(dm.handle(peer,{...r,op:'dm-status'}).state,'stale');
    assert.equal(log.length,2);assert.equal(v.revision,1);dm.close();
  });
  console.log('PASS actual coordinator → authorization → simulated stream → grounded answer, stale actor discarded, no gameplay writes or live calls');
}
(async()=>{await parser();await guard();await joined()})().catch(e=>{console.error(e);process.exitCode=1});
