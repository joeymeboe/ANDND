'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const candidate=require('../../../campaign/offline/release/candidate.cjs');
const original=require('./fixture53.cjs').prior();
const cp=JSON.parse(original).data.local;
async function compare({tree,directory,receipt}){
 const load=id=>require(path.join(tree,'campaign',id+'.cjs'));
 const j=load('session-journal40').open(directory);
 try{j.create(cp.play,cp.snapshot)}finally{j.close()}
 const session=load('session-desktop40').openPlaytest(directory);
 const transport=load('offline/transport').open({directory});
 try{
  const wire=load('session-zero44').playReply;
  function resume(play){
   return JSON.parse(wire(session,'2'.repeat(32),{op:'resume',play,width:390,orbit:1,floor:1})).view;
  }
  const dm=load('dm-house43').open(),pack=load('offline/pack/index').compile();
  const engine=load('offline/sync/engine').bind(dm,pack.manifest.generation);
  const v=resume(cp.play);assert.equal(v.stamp,engine.inspect(cp).stamp);assert(v.frame?.floor);
  const play='f'.repeat(32),view=session.handle({play,op:'new',campaign:'mine',width:390,draft:cp.snapshot.draft});
  const next=resume(play);assert.equal(view.stamp,next.stamp);assert(next.frame?.floor);
  let manifest;for(let i=0;i<5&&!manifest;i++)manifest=await transport.hello();
  assert.deepEqual(manifest,pack.manifest);
  const get=await transport.handle({op:'house-read',v:2,generation:manifest.generation,offset:0});
  assert.equal(get.status,'house');
  for(const p of Object.keys(require.cache)){
   if(!p.startsWith(tree+path.sep))continue;
   for(const child of require.cache[p].children)assert(child.filename.startsWith(tree+path.sep),'nonlocal dependency');
  }
  return {...receipt,synthetic:{priorResume:true,mineResume:true,floor:true,transport:true}};
 }finally{await transport.close();session.close()}
}
candidate.isolated(compare).then(data=>{
 const out=path.resolve(__dirname,'../../../private/architecture-audit/5.4/inventory/candidate.json');
 fs.writeFileSync(out,JSON.stringify(data,null,2)+'\n',{mode:0o600});
 console.log(data.artifacts,Object.keys(data.inventory).length);
}).catch(e=>{console.error(e.name,e.code==='MODULE_NOT_FOUND'?e.message.split('\n')[0]:e.message.slice(0,100),e.stack.split('\n').slice(1,6));process.exitCode=1});
