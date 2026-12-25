'use strict';
const {test,mock,after}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const cp=require('node:child_process'),net=require('node:net');

// Install both fakes before any project imports. No service launch, keyring,
// inherited credentials, real network sockets or player files are needed.
const credential='synthetic-desktop-credential',model='fixture-model';
const packets=[];
let lookups=0,blocked=0,hold=null;
function forbidden(){blocked++;throw Error('Unexpected external I/O');}
mock.method(net.Socket.prototype,'connect',forbidden);
for(const name of ['exec','execSync','execFileSync','spawn','fork'])mock.method(cp,name,forbidden);
const spawnSync=cp.spawnSync;
mock.method(cp,'spawnSync',(program,args,options)=>{
  if(program!=='/usr/bin/flock'||Object.keys(options.env).length)return forbidden();
  return spawnSync(program,args,options);
});
mock.method(cp,'execFile',(program,args,options,done)=>{
  lookups++;
  assert.equal(program,'/usr/bin/secret-tool');
  assert.deepEqual(args,['lookup','application','ANDND','purpose','dm-api']);
  assert.equal(options.shell,false);
  queueMicrotask(()=>done(null,credential+'\n'));
});
mock.method(globalThis,'fetch',async(url,options)=>{
  assert.equal(url,'https://api.openai.com/v1/responses');
  assert.equal(options.headers.Authorization,'Bearer '+credential);
  const body=JSON.parse(options.body);
  assert.equal(body.model,model);
  const packet=JSON.parse(body.input[0].content);
  packets.push(packet);
  if(hold){
    hold.resolve(options.signal);
    return new Promise((_,reject)=>options.signal.addEventListener('abort',()=>reject(Error()),{once:true}));
  }
  return Response.json({object:'response',status:'completed',store:false,
    output:[{type:'message',role:'assistant',status:'completed',
      content:[{type:'output_text',text:JSON.stringify({token:packet.token,index:1})}]}],
    usage:{input_tokens:120,output_tokens:30,total_tokens:150}});
});
after(()=>{mock.restoreAll();assert.equal(blocked,0);});
const {DMLink:L}=require('../campaign/game-runtime.cjs');
const {configure}=require('../campaign/dm-host.cjs');
const {mailbox,serve}=require('../campaign/dm-desktop.cjs');
const {CAPS}=require('../campaign/dm-openai.cjs');

function fixture(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-desktop-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const folder=path.join(root,'pair');
  fs.mkdirSync(folder,{mode:0o700});
  return {root,folder,directory:path.join(root,'usage'),
    ask:path.join(folder,'ANDND-ask.txt'),reply:path.join(folder,'ANDND-reply.txt')};
}
function request(n){
  const session=L.digest(['synthetic']),turn=L.digest([n]),mode=n===1?'story':'tactical';
  const text=n===1?'Walk to the copper arch':'Protect the guide';
  const choices=(n===1?['Wait here','Approach the arch']:['Retreat','Defend the guide'])
    .map((label,index)=>({index,label}));
  return L.validate({version:1,session,turn,mode,text,choices,
    operation:L.digest([session,turn,mode,text.toLowerCase()])});
}

test('paired envelopes require current consent, meter once and cancel across host restarts',
  {timeout:5000},async t=>{
  const {folder,directory,ask,reply}=fixture(t);
  const box=mailbox(folder),key=await L.pairing('19'.repeat(16));
  const first=request(1),second=request(2);
  let time=1000,server,host,waiting;
  const calls=[];
  function restart(enabled){
    server?.close();
    host=enabled?configure({consent:true,keyring:true,openai:{directory,model}}):null;
    server=serve({key,now:()=>time,box:{read:box.read,write(text){box.write(text);waiting?.resolve(text);}},
      host:host&&{quote:host.quote,rank(...args){const outcome=host.rank(...args);calls.push(outcome);return outcome;}}});
  }
  t.after(()=>server?.close());
  async function send(message,pair=key){
    fs.writeFileSync(ask,await L.seal(pair,'ask',message),{mode:0o600});
    await server.poll();
  }
  async function receive(message){
    waiting=Promise.withResolvers();
    await send(message);
    const wire=await waiting.promise;
    waiting=null;
    assert.equal(fs.readFileSync(reply,'utf8'),wire);
    return L.open(key,'reply',wire);
  }
  async function offer(q){
    const id=L.token();
    const {mode,session,operation}=q,fingerprint=L.digest(q);
    const response=await receive({kind:'review',id,version:2,fingerprint,mode,session,operation});
    const {challenge,review,status}=response;
    assert.equal(response.id,id);assert.equal(response.kind,'reviewed');assert.equal(response.version,2);
    assert.ok(L.hex(challenge,40));
    if(status!=='ready')return {status};
    assert.deepEqual(review,host.quote({mode,session,operation}));
    return {kind:'commit',id,request:q,challenge,consent:'one-paid-request',proof:L.digest([id,challenge,fingerprint,review])};
  }
  async function result(commit,value){
    assert.deepEqual(await receive(commit),{kind:'result',id:commit.id,challenge:commit.challenge,value});
  }
  restart(false);
  const offline=await offer(first);
  assert.equal(offline.status,'offline');
  restart(true);
  await server.poll(); // Old authenticated commit is the first file after startup.
  const expired=await offer(first);
  time+=30001;
  await send(expired);
  const fresh=await offer(first);
  await send(fresh,await L.pairing('27'.repeat(16)));
  await send({...fresh,consent:'no'});
  await send({...fresh,challenge:expired.challenge});
  await send({...fresh,request:second});
  await send({...fresh,proof:'0'.repeat(64)});
  assert.deepEqual([calls.length,lookups,packets.length],[0,0,0]);
  await result(fresh,{status:'suggest',index:1});
  assert.deepEqual(packets[0],{text:first.text,choices:first.choices,token:packets[0].token});
  assert.ok(L.hex(packets[0].token,40));
  await send(fresh); // A freshly encrypted duplicate still cannot rerun a commit.
  assert.equal(calls.length,1);
  assert.equal((await offer(first)).status,'duplicate');
  const stale=await offer(second);
  restart(true);
  await server.poll(); // Re-read the offer under a different desktop challenge.
  const current=await L.open(key,'reply',fs.readFileSync(reply,'utf8'));
  assert.notEqual(stale.challenge,current.challenge);
  await send(stale);
  assert.equal(calls.length,1);
  assert.equal((await offer(first)).status,'duplicate');
  assert.deepEqual([lookups,packets.length],[1,1]);

  hold=Promise.withResolvers();
  const cancel=await offer(second),before=fs.readFileSync(reply,'utf8');
  await send(cancel);
  const signal=await hold.promise;
  assert.equal(host.summary(first.session).pending,true);
  await send({kind:'cancel',id:fresh.id});
  assert.equal(signal.aborted,false);
  await send({kind:'cancel',id:cancel.id});
  assert.deepEqual(await calls.at(-1),{status:'cancelled'});
  assert.equal(signal.aborted,true);
  assert.equal(fs.readFileSync(reply,'utf8'),before);
  hold=null;
  assert.equal((await offer(second)).status,'duplicate');
  assert.deepEqual([lookups,packets.length],[2,2]);
  assert.deepEqual(host.summary(first.session),{requests:2,totalRequests:2,pending:false,
    input:2*CAPS.inputTokens,output:2*CAPS.outputTokens,inputTokens:120,outputTokens:30});
  const hidden=[credential,...packets.flatMap(p=>[p.token,p.text,...p.choices.map(c=>c.label)]),
    first.session,first.operation,second.operation,fresh.challenge,cancel.challenge];
  for(const f of [ask,reply,...fs.readdirSync(directory).map(name=>path.join(directory,name))]){
    assert.equal(fs.statSync(f).mode&0o777,0o600);
    const raw=fs.readFileSync(f,'utf8');
    assert.ok(hidden.every(value=>!raw.includes(value)));
  }
  assert.equal(blocked,0);
  t.diagnostic('Live provider calls 0. Real credential lookups 0. Synthetic transports 2.');
});

test('mailbox refuses unrelated contents, file aliases, oversized asks and directory replacement',t=>{
  const {folder,root,ask,reply}=fixture(t);
  const target=path.join(root,'keep'),wire='z'.repeat(60);
  fs.writeFileSync(target,wire);
  fs.writeFileSync(path.join(folder,'unrelated'),'keep');
  assert.throws(()=>mailbox(folder));
  fs.unlinkSync(path.join(folder,'unrelated'));
  const box=mailbox(folder);
  fs.symlinkSync(target,ask);
  assert.throws(box.read);
  fs.unlinkSync(ask);
  fs.writeFileSync(ask,'a'.repeat(16385));
  assert.throws(box.read);
  fs.linkSync(target,reply);
  assert.throws(()=>box.write('b'.repeat(60)));
  fs.unlinkSync(reply);
  fs.symlinkSync(target,reply);
  assert.throws(()=>box.write('c'.repeat(60)));
  assert.equal(fs.readFileSync(target,'utf8'),wire);
  fs.renameSync(folder,path.join(root,'old'));
  fs.mkdirSync(folder);
  assert.throws(box.read);
  assert.throws(()=>box.write(wire));
  assert.deepEqual(fs.readdirSync(folder),[]);
});

test('check a folder with no draft, no quote and no dispatch, reject reflected and partial messages',async()=>{
  const key=await L.pairing('da'.repeat(16)),other=await L.pairing('ab'.repeat(16));
  let input='',output='',writes=0,attempts=0;
  const box={read:()=>input,write:value=>{output=value;writes++}};
  const empty=()=>{attempts++;throw Error()};
  const host={quote:empty,rank:empty};
  const send=async(server,body)=>{input=body;await server.poll()};
  let server=serve({key,host,box});
  const first={kind:'pair',version:2,id:L.token()},wire=await L.seal(key,'ask',first);
  for(const bad of [wire.slice(0,-1),await L.seal(other,'ask',first),await L.seal(key,'reply',first),
      await L.seal(key,'ask',{...first,mode:'auto'}),await L.seal(key,'ask',{...first,kind:'unknown'})])
    await send(server,bad);
  assert.equal(writes,0);
  await send(server,wire);
  const paired=await L.open(key,'reply',output);
  assert.deepEqual(paired,{...first,kind:'paired',status:'ready',challenge:paired.challenge,modes:['story','tactical']});
  assert.ok(L.hex(paired.challenge,40));
  await send(server,await L.seal(key,'ask',first));
  await send(server,await L.seal(key,'ask',{kind:'commit',id:first.id,challenge:paired.challenge}));
  assert.equal(writes,1);server.close();
  server=serve({key:other,box,host:null});await send(server,wire);
  assert.equal(writes,1);
  for(const version of [2,3]){
    await send(server,await L.seal(other,'ask',{...first,id:L.token(),version}));
    const reply=await L.open(other,'reply',output);
    assert.equal(reply.status,version===2?'offline':'incompatible');assert.deepEqual(reply.modes,[]);
    assert.notEqual(reply.challenge,paired.challenge);
  }
  assert.equal(writes,3);assert.equal(attempts,0);server.close();
});
