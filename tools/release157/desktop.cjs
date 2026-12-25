'use strict';
// Default is diagnostic only. No service activation, journal access or enrollment.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..');
const {Worker}=require('node:worker_threads');
const {hash,digest}=require('../../campaign/offline/sync/common.cjs');
const {liveName,release}=require('../../campaign/mapmaking/v2/release/manage.cjs');
const candidate=require('../../campaign/offline/release/candidate.cjs');
const gate=require('../architecture_audit/guidance/gate.cjs');
const selection={from:'release156a',to:'release157a'};
const target=release(selection.to),repo=path.dirname(target);
const priorPin='923d2f9e2b891e33fbf11cc23048c0bc5c4698a5f98bb9c4f63f7d5fb64d2292';
const out='private/release157/desktop/';
function verify(tree,receipt,pin){
 const {inventory,artifacts}=receipt;
 assert.equal(digest(inventory),pin);
 assert.equal(artifacts.desktop,pin);
 const dirs=new Set(['']);
 for(const name of Object.keys(inventory)){
  assert(/^(campaign|game)\/[a-zA-Z0-9_./-]+$/.test(name)&&!name.includes('..'));
  for(let d=path.dirname(name);d!=='.';d=path.dirname(d))dirs.add(d);
 }
 const found=new Set();
 function walk(dir){
  const folder=path.join(tree,dir);
  assert.equal(fs.realpathSync(folder),folder);
  const st=fs.lstatSync(folder);
  assert(dirs.has(dir)&&st.isDirectory()&&st.uid===process.getuid()&&!(st.mode&0o077));
  for(const name of fs.readdirSync(folder)){
   const id=path.join(dir,name),file=path.join(tree,id),m=fs.lstatSync(file);
   if(m.isDirectory()){walk(id);continue}
   assert(m.isFile()&&m.nlink===1&&m.uid===process.getuid()&&!(m.mode&0o077));
   assert.equal(hash(fs.readFileSync(file)),inventory[id],id);
   found.add(id);
  }
 }
 walk('');
 assert.equal(found.size,Object.keys(inventory).length);
}
async function diagnostic({tree,directory,receipt}){
 verify(tree,receipt,receipt.artifacts.desktop);
 const priorCatalog=require('../../private/architecture-audit/5.4/inventory/pending/candidate.json');
 verify(release(selection.from),priorCatalog,priorPin);
 const movement=await new Promise((resolve,reject)=>{
  const w=new Worker(path.join(root,'tests/movement-ownership.cjs'),{argv:['--desktop',tree],stdout:true});
  let out='';w.stdout.on('data',chunk=>out+=chunk);w.on('error',reject);
  w.on('exit',code=>{try{assert.equal(code,0);resolve(JSON.parse(out))}catch(e){reject(e)}});
 });
 assert.equal(movement.desktopCompared,20);
 const load=id=>require(path.join(tree,'campaign',id+'.cjs'));
 const {bytes,manifest}=load('offline/pack/index').compile();
 const previous=require(path.join(release('release153a'),'campaign/offline/pack/read.cjs'));
 const old={...manifest,generation:previous.generation,size:previous.size,files:manifest.files.slice(0,69)};
 const prefix=bytes.subarray(0,previous.size);
 previous.open(prefix,old);
 load('offline/pack/read').open(prefix,old,true);
 const last=require(path.join(release(selection.from),'campaign/offline/pack/index.cjs')).compile();
 assert.deepEqual(last.manifest,manifest);
 assert(last.bytes.equals(bytes));
 const binding=load('offline/sync/engine').bind(load('dm-house43').open(),manifest.generation);
 const {prior,makeSave}=require('../architecture_audit/journey/fixture53.cjs');
 const existing=JSON.parse(prior()).data.local;
 binding.inspect(existing);
 const transport=load('offline/transport').open({directory});
 try{
  assert.deepEqual(await transport.hello(),manifest);
  let raw=makeSave();
  const {play,local}=JSON.parse(raw).data;
  const phone=()=>require('../../campaign/offline/sync/phone.cjs').open({
   dm:require('../../campaign/dm-house43.cjs').open(),generation:manifest.generation,
   store:{read:()=>raw,write:(_,expected,text)=>{assert.equal(expected,raw);raw=text}}
  });
  const send=async q=>{
   const r=await transport.handle(q);assert.equal(r?.status,'sync');return r.sync;
  };
  assert(phone().status(play).pending);
  await phone().sync(play,send,true);
  assert.equal(phone().status(play).state,'synced');
  await phone().sync(play,send,true);
  assert.equal(phone().status(play).state,'synced');
  assert.deepEqual(JSON.parse(raw).data.local,local);
  const priorDM=require(path.join(release(selection.from),'campaign/dm-house43.cjs')).open();
  const priorEngine=require(path.join(release(selection.from),'campaign/offline/sync/engine.cjs')).bind(priorDM,manifest.generation);
  assert.equal(priorEngine.inspect(local).stamp,binding.inspect(local).stamp);
  const {journey}=require('../../tests/open-world-journey.cjs');
  const lastPhone=journey({dm:priorDM,stop:'house'});
  const pending=JSON.parse(lastPhone.raw).data;
  assert(pending.queue.length>0);
  raw=lastPhone.raw;
  assert.equal((await phone().sync(lastPhone.play,send,true)).state,'synced');
  assert.deepEqual(JSON.parse(raw).data.local,pending.local);
  fs.writeFileSync(out+'candidate.json',JSON.stringify(receipt)+'\n');
  return {retained:selection.from,retainedFiles:last.manifest.files.length,retainedQueue:pending.queue.length,desktopCompared:movement.desktopCompared,priorFiles:old.files.length,currentFiles:manifest.files.length,
   priorJournal:old.generation,queuedToSynced:true,coldSynced:true,priorReaderInitialStamp:true,
   priorSyntheticRevision:existing.revision,artifacts:receipt.artifacts,files:Object.keys(receipt.inventory).length};
 }finally{await transport.close()}
}
function main(mode,...extra){
 assert(!extra.length&&[undefined,'--check','--stage'].includes(mode));
 if(!mode)return candidate.isolated(diagnostic).then(result=>{
  fs.writeFileSync(out+'check.json',JSON.stringify(result,null,2)+'\n');return result;
 });
 const pin=JSON.parse(fs.readFileSync(out+'check.json')).artifacts.desktop;
 assert.notEqual(process.env.ANDND_AUDIT_53,'1');
 if(mode==='--stage'){
  assert.equal(liveName(),selection.from);
  gate.requireGate('stage',selection);
 }
 const {desktop,receipt}=candidate.assemble();
 assert.equal(digest(receipt.inventory),pin);
 assert.equal(fs.realpathSync(repo),repo);
 const parent=fs.lstatSync(repo);
 assert(parent.isDirectory()&&parent.uid===process.getuid()&&!(parent.mode&0o077));
 if(mode==='--stage'){
  const absent=()=>assert.equal(fs.lstatSync(target,{throwIfNoEntry:false}),undefined);
  absent();
  const work=fs.mkdtempSync(path.join(repo,'.desktop157-'));
  let moved=false;
  try{
   for(const [name,body] of desktop){
    const file=path.join(work,name);
    assert(file.startsWith(work+path.sep)&&Object.hasOwn(receipt.inventory,name));
    fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});
    fs.writeFileSync(file,body,{flag:'wx',mode:0o600,flush:true});
   }
   verify(work,receipt,pin);
   assert.equal(liveName(),selection.from);
   gate.requireGate('stage',selection);
   absent();fs.renameSync(work,target);moved=true;
  }finally{if(!moved)fs.rmSync(work,{recursive:true,force:true})}
 }
 verify(target,receipt,pin);
 return {mode,...selection,desktop:pin,files:desktop.size};
}
process.umask(0o077);
Promise.resolve().then(()=>main(...process.argv.slice(2))).then(result=>console.log(JSON.stringify(result,null,2)))
 .catch(e=>{console.error(e.name,e.code,e.message.slice(0,180),e.stack.split('\n').filter(s=>s.includes(' at ')).slice(0,5));process.exitCode=1});
