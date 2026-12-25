'use strict';
// Disposable native bridge and in-memory socket. Exercise the real hello,
// authenticated dispatch, outbox, scheduler and desktop writer without TLS
// traffic, an installation identity, a provider or any player state.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm');
const assert=require('node:assert/strict'),{EventEmitter}=require('node:events');
const {createRequire}=require('node:module'),{webcrypto}=require('node:crypto');
const Area=require('../game/area.js'),backup=require('../campaign/party73-sync.cjs');
const pack=require('../campaign/adventures/pool-road-preview/pack.json');
// Archive transport handles opaque commands only. A concordant digest does not grant play.
const base={version:1,seed:1,party:[{id:'hero'},{id:'ally'}],commands:[],expected:'synthetic'};
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'expedition-fixture-')),root=path.join(dir,'backup');
const code=file=>fs.readFileSync(path.join(__dirname,'../'+file),'utf8');
const items=new Map(),calls=[];
const aid='a'.repeat(32),storage='andnd.adventure.1.'+pack.id;
const key=(s=storage,id=aid)=>s+'.run.1.'+id;
const mark=(s=storage,id=aid)=>items.get('andnd.backup.73.'+s+'.'+id)?.slice(0,2);
function save(world,looks={hero:{pick:'fixture'}}){
 return JSON.stringify({world,looks,digest:Area.hash(JSON.stringify({world,looks}))});
}
function desktop(){
 let accept;
 const load=createRequire(require.resolve('../campaign/session-zero44.cjs')),module={exports:{}};
 const tls={createServer(opts,handler){accept=handler;return new EventEmitter()}};
 vm.runInNewContext(code('campaign/session-zero44.cjs'),{module,Buffer,TextDecoder,
   require:id=>id==='node:tls'?tls:load(id)});
 const address='mock-host',peer='mock-phone';
 module.exports.serve({dir,address,peer},{},()=>true,null,null,null,backup.open(root));
 return (id,request,token='1'.repeat(64))=>new Promise((resolve,reject)=>{
   const socket=Object.assign(new EventEmitter(),{remoteAddress:peer,localAddress:address,
      destroy(){reject(Error('invalid frame'))},setTimeout(){},end(raw){resolve(JSON.parse(raw))}});
   accept(socket);
   const line=Buffer.from(JSON.stringify({id,request,token})+'\n');
   assert(line.length<=65536);
   socket.emit('data',line);
 });
}
let wire=desktop(),down=true,drop=false,badReceipt=false;
function phone(){
 const timers=new Map(),window=new EventTarget(),document=new EventTarget();
 let now=0,n=0;
 const localStorage={get length(){return items.size},key:i=>[...items.keys()][i],removeItem:k=>items.delete(k),
   getItem:k=>items.get(k)??null,setItem:(k,v)=>items.set(k,v)};
 const env={Area,window,document,localStorage,TextEncoder,TextDecoder,atob,btoa,crypto:webcrypto,
   DMLink:{token:()=>String(++n).padStart(32,'0')},
   setTimeout(fn,delay){timers.set(++n,{fn,t:now+delay});return n},clearTimeout:i=>timers.delete(i)};
 const {connect,sync}=vm.runInNewContext(code('game/legacy-recovery.js')+'\n'+code('game/party73-sync.js')+'\n'+code('game/zero-link44.js')+
   '\n;({connect:ZeroConnect44,sync:Party73Sync})',env);
 const link=connect({ready:()=>true,cancel(){},send(id,data){
   const q=JSON.parse(data);
   calls.push(q);
   if(down)return false;
   wire(id,q).then(reply=>{
     if(drop&&reply.state==='stored'){drop=false;window.andndZeroReply(id,'');return}
     if(badReceipt&&reply.state==='stored'){badReceipt=false;reply.sha='0'.repeat(64)}
     window.andndZeroReply(id,JSON.stringify(reply));
   });
   return true;
 }});
 function commit(raw,s=storage,id=aid){
   items.set(key(s,id),raw);sync.observe({storage:s,id,raw});
 }
 async function tick(ms){
   const until=now+ms;
   // Yield to WebCrypto between virtual timer firings.
   for(let n=0;n<100;n++){
     await new Promise(done=>setTimeout(done,4));
     const next=[...timers].sort((a,b)=>a[1].t-b[1].t)[0];
     if(!next||next[1].t>until){now=until;return}
     const [id,{fn,t}]=next;
     timers.delete(id);now=t;fn();
   }
   assert.fail('unexpected retries');
 }
 return {link,commit,tick,online(){window.dispatchEvent(new Event('online'))}};
}
async function main(){
 const initial={...base,pack:pack.id,revision:pack.revision},second={...initial,commands:['arrival']};
 const look={hero:{pick:'Météore 🐉'.repeat(4000)}};
 const first=save(initial,look),next=save(second,look);
 const old=phone();old.link.refresh();old.commit(first);
 await old.tick(100);
 assert.equal(mark(),'p:');assert.equal(items.size,2);
 assert(!calls.some(q=>q.op==='expedition-backup'));
 // Restart offline, then reconnect. Drop a reply after the durable write.
 const p=phone();down=false;drop=true;p.online();await p.tick(1300);
 assert.equal(mark(),'p:');
 const file=path.join(root,fs.readdirSync(root)[0]);
 assert.equal(fs.readFileSync(file,'utf8'),first);
 const stamp=fs.statSync(file,{bigint:true}).mtimeNs;
 wire=desktop();
 await p.tick(5000);
 assert.equal(mark(),'s:');assert.equal(fs.statSync(file,{bigint:true}).mtimeNs,stamp);
 assert.equal(fs.readdirSync(root).length,1);
 const pages=calls.filter(q=>q.op==='expedition-backup');
 assert(pages.length>=4&&pages.some(q=>q.offset>0));
 assert.equal((await wire(aid,pages[0],'2'.repeat(64))).status,'denied');
 assert.equal((await wire(aid,{...pages[0],offset:1})).status,'unavailable');
 for(const page of pages.slice(0,pages.findIndex(q=>q.offset>0)+1))assert(page.run===aid);
 const one=save(initial);
 const invalid={...pages[0],total:Buffer.byteLength(one),chunk:Buffer.from(one).toString('base64')};
 assert.equal((await wire(aid,invalid)).status,'unavailable');
 const wrong=one.replace('"seed":1','"seed":2');
 assert.notEqual(wrong,one);
 assert.equal((await wire(aid,{...invalid,sha:Area.hash(wrong),chunk:Buffer.from(wrong).toString('base64')})).status,'unavailable');
 assert.equal(fs.readFileSync(file,'utf8'),first);
 const count=calls.length;
 p.commit(first);await p.tick(500);assert.equal(calls.length,count);
 badReceipt=true;p.commit(next);await p.tick(800);
 assert.equal(mark(),'p:');assert.equal(fs.readFileSync(file,'utf8'),next);
 assert.equal(fs.readFileSync(file+'.previous','utf8'),first);
 await p.tick(17000);assert.equal(mark(),'s:');
 const branch=save({...initial,commands:['enter']},look);
 p.commit(branch);await p.tick(900);assert.equal(mark(),'c:');
 assert.equal(items.get(key()),branch);assert.equal(fs.readFileSync(file,'utf8'),next);
 assert.equal(fs.readdirSync(root).length,2);
 const mineStorage='andnd.expedition65',mid='b'.repeat(32),m=save({...base,revision:'mine-2014-v1'});
 p.commit(m,mineStorage,mid);await p.tick(900);
 assert.equal(mark(mineStorage,mid),'s:');
 assert.equal(items.size,4);
 assert(fs.readdirSync(root).some(n=>fs.readFileSync(path.join(root,n),'utf8')===m));
 assert(calls.every(q=>['hello','expedition-backup'].includes(q.op)));
 const current=await p.link.readBackup(key(),'current'),previous=await p.link.readBackup(key(),'previous');
 assert.equal(current.raw,next);assert.equal(previous.raw,first);assert.equal(items.get(key()),branch);
 assert.equal((await wire(aid,calls.at(-1),'2'.repeat(64))).status,'denied');
 const report={readback:true,offlineRestart:true,verifiedBytes:Buffer.byteLength(next),lostAckIdempotent:true,
   rejected:['wrong installation','offset','outer hash','inner hash','receipt mismatch','conflicting branch'],
   preservedPrevious:true,mine:true,outboxMarkers:2};
 console.log(report);
}
main().catch(e=>{console.error(e.stack.slice(0,900));process.exitCode=1})
 .finally(()=>fs.rmSync(dir,{recursive:true,force:true}));
