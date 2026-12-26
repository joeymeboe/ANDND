'use strict';
// Exercise only #75's new status reader and the new start offset selection.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const hash=x=>require('node:crypto').createHash('sha256').update(x).digest('hex');
const base='evidence/production/background75/r2/3.4/upload.';
const patch=fs.readFileSync(base+'patch','utf8');
assert.equal(hash(patch),JSON.parse(fs.readFileSync(base+'json')).patch);
function added(start,last){
  const lines=patch.split('\n'),first=lines.findIndex(s=>s.startsWith('+'+start));
  const end=lines.indexOf('+'+last,first+1);
  assert(first>=0&&end>first);
  return lines.slice(first,end+1).map(s=>{assert.equal(s[0],'+');return s.slice(1)}).join('\n');
}
const code=[
  added('  function cursor(peer,q)','  }'),
  added(' async function locate(','     r.next<total&&r.next%size===0?r.next:null;'),'}',
  'async function count({key,mark,storage,run,sha,total},current){',
  added('   const start=await locate(','   for(let offset=start;offset<total;offset+=size){'),
  'scheduled.push(offset)} return true}'
].join('\n');

(async()=>{
  const dir=fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'bg75-cursor-'));
  const peer='f'.repeat(64),size=21*1024,bytes=Buffer.alloc(size*2+3,11),run='7'.repeat(32);
  const storage='andnd.expedition65', key=hash(JSON.stringify([peer,storage,run]));
  const file=dir+'/'+key+'.json',sha=hash(bytes),total=bytes.length,mark='p:'+sha;
  const item={key,mark,storage,run,sha,total};
  let mode=2,active=true,reads=0;
  const ctx={dir,max:16*1024*1024,size,fs,path:require('node:path'),hash,
    ownerOnly:name=>{assert([dir,file,file+'.previous'].includes(name));return fs.lstatSync(name,{bigint:true})},
    valid:assert,scheduled:[],unsent:new Map([[key,mark]]),held:new Map(),
    connected:()=>true,capability:()=>mode,
    send:async q=>{reads++;assert.equal(q.branch,'cursor');return ctx.cursor(peer,q)}};
  const chunks=async()=>{
    ctx.scheduled.length=0;
    await ctx.count(item,()=>active);
    return ctx.scheduled.slice();
  };
  try{
    vm.runInNewContext(code,ctx,{codeGeneration:{strings:false,wasm:false}});
    assert.deepEqual(await chunks(),[0,size,size*2]);assert.equal(reads,0);
    ctx.pending={key,sha,total,next:size*2};
    assert.deepEqual(await chunks(),[size*2]);
    ctx.pending=null;
    fs.writeFileSync(file,bytes,{mode:0o600});
    assert.deepEqual(await chunks(),[]);assert.equal(reads,2);
    mode=1;
    ctx.send=async q=>({...q,status:q.op,sha,total});
    assert.deepEqual(await chunks(),[]);
    ctx.send=async q=>{active=false;return {...q,status:q.op,sha,total}};
    assert.deepEqual(await chunks(),[]);
    assert.equal(hash(fs.readFileSync(file)),sha);
    console.log('PASS fresh 3 chunks, retained prefix 1 left, lost final 0 resent, prior reader 0, changed owner 0');
  }finally{
    if(fs.existsSync(file))fs.unlinkSync(file);
    fs.rmdirSync(dir);
  }
})().catch(error=>{console.error(error);process.exitCode=1});
