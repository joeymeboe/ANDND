'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {Area,AreaPlay,AreaStore:V,Square}=require('../campaign/game-runtime.cjs');
const {run,recover,sample}=require('./production-dm-history31.cjs');
const hash=x=>Area.hash(Area.canonical(x));
function invoke(type,index,parts=[],stop='normal'){
 const input=Buffer.concat(parts.flatMap(text=>{
   const bytes=Buffer.from(text),len=Buffer.alloc(4);len.writeUInt32BE(bytes.length);return [len,bytes];
 }));
 const result=spawnSync(process.argv[2],['-XX:-UseContainerSupport','-Dstop='+stop,'-cp','.','io.joey.briarwick.DiskTrial',type,String(index)],
   {input,timeout:10000,maxBuffer:3*1024*1024});
 assert.equal(result.status,stop==='before'?71:stop==='after'?72:0);
 assert.equal(result.stderr.length,0);
 return result.stdout.toString('utf8');
}
async function main(){
 assert(path.basename(process.cwd()).startsWith('andnd-dm-atomic-')&&fs.existsSync('DiskTrial.java'));
 let stop='normal',last;
 const db={read:i=>invoke('read',i),write(i,old,data){
   last=[i,[...old,data]];
   return invoke('write',...last,stop)==='ok';
 }};
 const v=V.open(db);assert(!v.revision);
 v.commit(V.add(v.data,V.fresh(require('./area-lib.cjs').area)));
 const evalWalk=(vault,mode,slot)=>run(Area,AreaPlay,V,Square,vault,mode,slot);
 const ref=evalWalk(v,'write',sample());
 const first=V.open(db),baseline=first.data;
 assert.deepEqual(await recover(Area,V,first),{restored:ref.walk,refused:3});
 stop='before';assert.throws(()=>evalWalk(first,'finish'),/Could not commit/);
 const second=V.open(db);
 assert.deepEqual(second.data,baseline);assert.deepEqual(evalWalk(second,'read'),ref);
 assert.throws(()=>evalWalk(first,'finish'),/Reopen/);
 stop='after';assert.throws(()=>evalWalk(second,'finish'),/Could not commit/);
 const saved=V.open(db);
 assert.equal(saved.revision,3);assert.equal(hash(saved.current),ref.neighbors[0]);
 assert.equal(hash(saved.data.slots.at(-1)),ref.finish);
 assert.equal(invoke('write',...last),'refuse');
 assert.throws(()=>evalWalk(second,'finish'),/Reopen/);
 assert.deepEqual(V.open(db).data,saved.data);
 console.log('PASS Android AreaDisk bytecode on JVM with injected AtomicFile boundary. Interrupt before publish kept generation 2. Interrupt after publish retained generation 3. Both stale writers and duplicate publication refused.');
 console.log('PASS',ref.history,'story receipts, encrypted restore, three incompatible inputs, unaffected neighbor. Pending and committed hashes',ref.walk,ref.finish);
 console.log('Desktop process evidence only. No Android framework, emulator, handset or user storage accessed.');
}
main().catch(e=>{console.error(e.stack?.split('\n').filter(s=>s.includes('production-dm-atomic31.cjs')).slice(0,4));process.exitCode=1});
