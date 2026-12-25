'use strict';
// In-memory WebView storage, public fixture definitions and simulated
// authenticated replies only. No TLS listener, provider or Android install.
const assert=require('node:assert/strict'),HouseReports=require('../game/house-reports.js');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const install=require('../game/content-packs/install.js'),{Area}=require('../campaign/game-runtime.cjs');
const {build}=require('./overnight-packs-compat-fixture.cjs');
const {resolve}=require('../campaign/content-packs/compat.cjs');
const play='a'.repeat(32),other='b'.repeat(32),orphan='c'.repeat(32);
const handle=n=>({actor:'hero',stamp:'f'.repeat(64),operation:n.repeat(32),review:'e'.repeat(64)});
const key=id=>'andnd.ask.47.'+id;
function fixture(){
  const state=new Map();
  const storage={getItem:k=>state.get(k)??null,setItem:(k,v)=>state.set(k,v),removeItem:k=>state.delete(k)};
  const calls=[];
  const f={storage,state,calls,live:true,enabled:true,allowed:new Set([play]),send:()=>{throw Error('interrupted')}};
  f.boot=()=>HouseReports({storage,area:Area,online:()=>f.live,packs:()=>f.enabled,canAsk:id=>f.allowed.has(id),
    async exchange(q){calls.push(q);return f.send(q)}});
  return f;
}
async function dm(){
  const f=fixture(),{storage,calls}=f;
  const put=(id,row)=>storage.setItem(key(id),JSON.stringify(row));
  storage.setItem('andnd.campaign.bookmarks.1',JSON.stringify([play,other]));
  const first=handle('1'),second=handle('2'),next=handle('3');
  put(play,first);put(other,second);put(orphan,handle('4'));
  const status={op:'dm-status',play,...first},cancel={...status,op:'dm-cancel'};
  const app=f.boot();
  app.before({op:'dm-review',play,question:'discard this draft'});
  app.before({...status,op:'dm-send'});
  app.after({...status,op:'dm-send'},{state:'pending',used:true});
  f.live=false;await app.kick();assert(!calls.length);
  f.live=true;
  // Even concurrent triggers produce one read, with no provider send.
  await Promise.all([app.kick(),app.kick()]);
  assert.deepEqual(calls,[status]);
  const result=state=>({status:'dm',dm:{state,used:true,result:{text:'discard this reply'}}});
  f.send=()=>result('pending');
  await f.boot().kick();
  assert.deepEqual(calls,[status,status]);
  // UI discarded the recovery handle before attempting a cancellation.
  storage.removeItem(key(play));f.live=false;
  app.before(cancel);app.before(cancel);
  app.after(status,result('complete').dm);
  await app.kick();assert.equal(calls.length,2);
  f.live=true;f.send=()=>{throw Error('lost cancellation receipt')};
  await f.boot().kick();assert.deepEqual(calls.at(-1),cancel);
  put(play,next);
  f.send=q=>result(q.op==='dm-cancel'?'cancelled':'complete');
  await f.boot().kick();
  const newer={op:'dm-status',play,...next};
  assert.deepEqual(calls.slice(3),[cancel,newer]);
  assert.deepEqual(JSON.parse(storage.getItem(key(play))),next);
  await f.boot().kick();assert.equal(calls.length,5);
  f.allowed.add(other);await f.boot().kick();assert.equal(calls.length,6);
  assert.deepEqual(calls.at(-1),{op:'dm-status',play:other,...second});
  assert(!JSON.stringify([...f.state]).includes('discard this'));
  assert(!calls.some(q=>q.play===orphan||!['dm-status','dm-cancel'].includes(q.op)));
  const newer2=handle('5');
  put(play,newer2);
  f.send=()=>{put(play,handle('6'));return result('complete')};
  await f.boot().kick();
  f.send=()=>result('complete');await f.boot().kick();
  assert.deepEqual(calls.slice(-2).map(q=>q.operation),[newer2.operation,handle('6').operation]);
  put(play,{...first,op:'dm-send'});await f.boot().kick();assert.equal(calls.length,8);
  return calls.length;
}
async function link(){
  const {storage,calls}=fixture();
  const ref=handle('1');
  storage.setItem('andnd.campaign.bookmarks.1',JSON.stringify([play]));
  storage.setItem(key(play),JSON.stringify(ref));
  let deny=false;
  const context=vm.createContext({localStorage:storage,document:{hidden:false,addEventListener(){}},
    window:{addEventListener(){}},setTimeout,clearTimeout,DMLink:{token:()=>play},bridge:{
      ready:()=>true,cancel(){},send(id,json){
        const q=JSON.parse(json);
        calls.push(q.op);
        const reply=q.op==='hello'?{status:deny?'denied':'ready',dm:48}:
          {status:'dm',dm:{used:true,state:q.op==='dm-status'?'pending':'cancelled'}};
        queueMicrotask(()=>context.window.andndZeroReply(id,JSON.stringify({id,...reply})));
        return true;
      }
    }});
  for(const module of ['house-reports','zero-link44'])
    vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../game/'+module+'.js'),'utf8'),context);
  const link=vm.runInContext('ZeroConnect44(bridge)',context);
  async function hello(){
    link.show({review(){}});await new Promise(resolve=>setImmediate(resolve));
  }
  try{
    await hello();assert.deepEqual(calls,['hello','dm-status']);
    link.disconnect();storage.removeItem(key(play));
    await assert.rejects(link.ask({op:'dm-cancel',play,...ref}));
    deny=true;await hello();assert.equal(link.phase,'denied');
    assert.deepEqual(calls,['hello','dm-status','hello']);
    deny=false;await hello();
    assert.deepEqual(calls.slice(3),['hello','dm-cancel']);
    link.disconnect();await hello();assert.deepEqual(calls.slice(5),['hello']);
  }finally{link.disconnect()}
}
async function content(cut){
  const f=fixture(),{storage,calls}=f;
  const {bundle,policy}=build(1,{revision:3});
  const {digest:set,index,indexDigest,publicObjects}=resolve(bundle,policy);
  let received=false,receipts=0,interrupted=false;
  function initial(q){
    if(q.op==='content-index')return {state:'offer',ticket:{set,indexDigest,campaign:'pilot'},index:Area.canonical(index)};
    if(q.op==='content-read'){
      if(cut==='partial')throw Error();
      return {...q,state:'chunk',data:Buffer.from(publicObjects[q.digest]).subarray(q.offset).toString('base64')};
    }
    if(q.op==='content-receipt'){
      receipts++;
      if(cut==='ack')received=true;
    }
    if(!interrupted&&q.op===(cut==='status'?'content-status':'content-receipt')){
      interrupted=true;throw Error();
    }
    if(q.op==='content-receipt')received=true;
    return {set,indexDigest,state:received?'installed':'pending'};
  }
  const client=install(Area,{storage,exchange:initial});
  const offer=await client.check();
  await assert.rejects(client.install(offer),{code:'offline'});
  assert.equal(client.read(),null);
  f.enabled=false;await f.boot().kick();assert.equal(calls.length,0);
  f.enabled=true;
  if(cut==='status'){
    f.send=()=>({status:'content',content:{state:'installed',set,indexDigest:'0'.repeat(64)}});
    await f.boot().kick();assert.equal(client.read(),null);
    assert.equal(calls.length,1);calls.length=0;
  }
  f.send=q=>({status:'content',content:initial(q)});
  await f.boot().kick();
  const expected=cut==='partial'?[]:cut==='ack'?['content-status']:['content-status','content-receipt'];
  assert.deepEqual(calls,expected.map(op=>({op,set,indexDigest})));
  await f.boot().kick();assert.equal(calls.length,expected.length);
  if(cut==='partial')assert.equal(client.read(),null);
  else assert.equal(client.read().digest,set);
  if(cut==='ack')assert.equal(receipts,1);
}
(async()=>{
  const reads=await dm();
  await link();
  for(const cut of ['partial','status','receipt','ack'])await content(cut);
  console.log(JSON.stringify({dmRecoveryRequests:reads,dmSends:0,contentCuts:4,providerCalls:0}));
})().catch(e=>{console.error(e.name,e.code,e.stack?.match(/house42-reports.cjs:\d+/g));process.exitCode=1});
