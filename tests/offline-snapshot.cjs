'use strict';
// One disposable campaign. Exercise the signed worker's actual encoder,
// durable job keys and desktop SQLite handler with lost replies and a restart.
const A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const S=n=>require('../campaign/offline/sync/'+n+'.cjs');
const {digest,hash,requestSize}=S('common'),{DatabaseSync}=require('node:sqlite');
const generation=hash('backup'),id=i=>i.toString(16).padStart(32,'0'),play=id(1);
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'proof-'));
const open=()=>require('../campaign/dm-house43.cjs').open(),dm=open();
const engine=S('engine').bind(dm,generation);
const K=require('../campaign/game-runtime.cjs').Characters.house43.creator;
let raw=null,n=2,host,parts=0;
const disk=new Map(),key=k=>JSON.stringify(k);
const get=k=>structuredClone(disk.get(key(k)));
const tx=(_,cb)=>new Promise(done=>{
  const read=result=>{const r={result};queueMicrotask(()=>r.onsuccess?.());return r};
  cb({get:k=>read(get(k)),getKey:k=>read(disk.has(key(k))?k:undefined),
    put:(v,k)=>disk.set(key(k),structuredClone(v)),delete:k=>disk.delete(key(k))},done);
});
const outbox=new Function(fs.readFileSync(require.resolve('../campaign/offline/sync/snapshot-worker.js'),'utf8')+';return SnapshotOutbox')();
const restart=()=>{
  host?.close();host=S('desktop').open({directory,generation,dm:open()});
  return outbox(tx,{generation,revision:dm.revision,rules:dm.rules});
};
let backup=restart();
const store={read:()=>raw,write:(p,old,text)=>{A.equal(old,raw);raw=text}};
const phone=S('phone').open({dm,generation,store});
const request=()=>backup.request(play,raw);
function send(q){
  A(requestSize(q)<=65536);parts++;
  const r=host.handle(q);
  if(r.state==='held')throw Error(r.reason+' '+r.index);
  return r;
}
async function receive(q,r){
  const result=await backup.receive(q,r,raw);
  if(result.after)raw=result.after;
}
async function finish(){
  for(let i=0;i<256;i++){
    const q=await request();if(!q)return;
    await receive(q,send(q));
  }
  throw Error('Did not finish');
}
function action(settings=false){
  const cp=phone.checkpoint(play),{view,stamp}=engine.inspect(cp);
  phone.commit({play,operation:id(n++),stamp,width:390,...(settings?
    {op:'rules',revision:cp.prefs.revision,values:{fastRun:true}}:
    {op:'choose',choice:view.actions.find(a=>a.verb==='switch').id})});
}
async function test(){
  const first=phone.commit({op:'new',play,seed:17,width:390,operation:id(n++),
    draft:K.party(K.defaults('fighter'),K.defaults('wizard'))});
  const q0=phone.request(play);phone.receive(q0,host.handle(q0));
  // Different survey versions from older releases, followed by a lost v2 reply.
  let cp=first;
  const data=JSON.parse(raw).data;
  function add(d,version,count){
    if(d.surveyVersion>version)return d.withPreviousSurvey(prev=>add(prev,version,count));
    const reader=S('engine').bind(d,generation);
    for(let i=0;i<count;i++){
      const {stamp,view}=reader.inspect(cp);
      const input={op:'choose',play,width:390,operation:id(n++),stamp,choice:view.actions.find(a=>a.verb==='switch').id};
      const next=reader.entry(cp,input);cp=next.next;
      data.queue.push(next.row);data.seen.push({operation:input.operation,key:digest(input)});
    }
  }
  for(const [v,count] of [[2,247],[3,61],[4,60],[5,292]])add(dm,v,count);
  data.local=cp;data.synced=false;raw=JSON.stringify({data,seal:digest(data)});
  const original=raw;
  A.equal(host.handle(phone.request(play,true)).state,'batch');
  disk.set(key(play),raw);disk.set(key([play,1]),raw);disk.set(key([play,2]),'older');disk.set(key([play,'before-144']),'oldest');
  await backup.preserve(play);
  const rescue=await request();A.equal(rescue.kind,'rescue');
  A.equal(host.handle({...rescue,partHash:'0'.repeat(64)}).state,'held');
  let r=send(rescue);A.equal(r.state,'more');
  await receive(rescue,r);backup=restart();
  A.equal((await request()).offset,r.offset);
  while((await request()).kind==='rescue'){const q=await request();await receive(q,send(q))}
  A(raw===original);
  const saved=new DatabaseSync(path.join(directory,'snapshots.sqlite3'),{readOnly:true});
  const copy=saved.prepare('select body,codec from rescues').get();
  A(S('snapshots').unpack(copy.body,copy.codec).records[0]===original);
  action(true);
  let last;
  do{
    last=await request();r=send(last);
    if(r.state==='more')await receive(last,r);
  }while(r.state==='more');
  A.equal(r.state,'backed');A.equal(r.count,660);
  backup=restart();A.deepEqual(send(last),r);
  await A.rejects(receive(last,{...r,after:'0'.repeat(64)}));
  A.equal(phone.status(play).pending,661);
  await receive(last,r);A.equal(phone.status(play).pending,1);
  const suffix=await request();
  A.equal(S('snapshots').unpack(suffix.data,suffix.codec).skip,0);
  await finish();action();
  const delta=await request();
  A.equal(S('snapshots').unpack(delta.data,delta.codec).skip,660);
  await finish();backup=restart();
  A.equal(phone.status(play).pending,0);
  const final=phone.checkpoint(play);
  A.equal(host.handle(phone.request(play)).digest,final.digest);
  A.equal(saved.prepare('SELECT count(*) n FROM backups').get().n,2);
  A(saved.prepare('SELECT body FROM rescues').get().body===copy.body);
  saved.close();
  console.log({initial:660,pending:0,parts,exact:true,prior:true,restarted:true});
}
test().catch(e=>{console.error(e.stack?.slice(0,700));process.exitCode=1})
.finally(()=>{host?.close();fs.rmSync(directory,{recursive:true,force:true})});
