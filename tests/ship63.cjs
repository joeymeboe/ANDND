'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {run,undo}=require('../campaign/forge63/index.cjs');
const {catalog,root}=require('../campaign/catalog66/index.cjs');
const spec=require('../campaign/forge63/compile/example.json');
const {id,sources,requirements}=spec;
const plan={mode:'author',id,sources,requirements,summary:'Explore the river tower.',credits:'Original fixture.',
  budget:0,paths:[{order:['ask','token','enter','return','enter','guard','ring','goal'],restore:'final'}]};
async function test(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ship63-'));
  const install=path.join(dir,'disposable');
  fs.cpSync(root,install,{recursive:true});
  const before=catalog(install);
  const linked=path.join(dir,'link');
  fs.symlinkSync(install,linked);
  assert.match((await run(plan,{dir,install:linked})).holds[0].reason,/linked/);
  const broken=await run(plan,{dir:path.join(dir,'invalid'),worker:({ticket})=>({ticket,results:[
    {id:'author',value:{...spec,requirements:requirements.slice(1)}}]})});
  assert.equal(broken.holds[0].reason,'escalated');
  const passage={mode:'resolve',input:'Room pier: Pier',options:{all:true}};
  const resolveDir=path.join(dir,'reading');
  const resolved=await run(passage,{dir:resolveDir,worker:({ticket,jobs})=>({ticket,results:jobs.map(({id,payload})=>({
    id,value:{id,revision:payload.revision,claims:payload.children.map(c=>({
      child:c.id,kind:'area',value:{key:'pier',title:'Pier'},citations:c.ranges
    }))}
  }))})});
  assert.deepEqual(resolved.holds,[]);
  assert.equal(resolved.claims,1);
  assert.equal((await run(passage,{dir:resolveDir})).metrics.dispatches,0);
  let r=await run(plan,{dir});
  assert.equal(r.pending.length,1);
  const ticket=r.pending[0].ticket;
  fs.writeFileSync(path.join(dir,'queue','inbox',ticket+'.json'),JSON.stringify({ticket,results:[{id:'author',value:spec}]}));
  r=await run(plan,{dir});
  if(r.holds[0]?.code==='unregistered-draft'){
    assert(r.authoring.revision&&!r.pin&&!r.stage);
    const stale={pin:r.authoring.revision,reviewed:true,permission:'install',holds:[]};
    for(const changes of [{},{credits:'Changed'},{paths:[],budget:64},{paths:[{ids:['goal']}]}]){
      const held=await run({...plan,...changes},{dir,approval:stale,install});
      assert.equal(held.holds[0].code,'unregistered-draft');
      assert.equal(held.metrics.dispatches,0);
      assert(!held.stage&&!held.pin);
    }
    assert.match((await run({...plan,holds:['unresolved']},{dir,install})).holds[0].reason,/source holds/);
    assert.deepEqual(catalog(install),before);
    assert(!fs.readdirSync(dir).some(f=>f.startsWith('catalog-')));
    console.log('PASS author queue, resolution, source holds and unchanged catalog. HELD registration and installation.');
    fs.rmSync(dir,{recursive:true,force:true});
    return;
  }
  // The historical installation path still requires all independent reviews.
  assert.match(r.holds[0].reason,/approval/);
  const approval={pin:r.pin,reviewed:true,permission:'install',holds:[]};
  const attempt=(changes={},auth=approval)=>run({...plan,...changes},{dir,approval:auth,install});
  for(const [changes,auth,reason] of [
    [{credits:sources[0].text.split('\n')[0]},approval,/protected/],
    [{credits:'Changed'},approval,/stale/],[{},{...approval,permission:'stage'},/permission/],
    [{holds:['unresolved']},approval,/source holds/],[{paths:[],budget:64},approval,/mandatory/],
    [{paths:[{ids:['goal']}]},approval,/unreplayable/]
  ])assert.match((await attempt(changes,auth)).holds[0].reason,reason);
  assert.deepEqual(catalog(install),before);
  r=await attempt();
  assert.deepEqual(r.holds,[]);
  assert(r.stage.app.complete&&r.stage.installation.created);
  assert.equal(r.metrics.dispatches,0);
  assert.deepEqual(fs.readdirSync(path.join(install,id)).sort(),['manifest.json','pack.json']);
  assert(!fs.readFileSync(path.join(install,id,'pack.json'),'utf8').includes(sources[0].text.split('\n')[0]));
  assert.equal(catalog(install).find(x=>x.id===id).credits,plan.credits);
  const repeat=await attempt();
  assert.equal(repeat.stage.installation.created,false);
  const file=path.join(install,id,'manifest.json');
  const original=fs.readFileSync(file);
  fs.appendFileSync(file,' ');
  assert.match((await attempt()).holds[0].reason,/differs/);
  assert.throws(()=>undo(install,r.stage.installation),/changed/);
  fs.writeFileSync(file,original);
  undo(install,r.stage.installation);
  assert.deepEqual(catalog(install),before);
  console.log('PASS',r.stage.app,dir);
}
test().catch(e=>{console.error(e);process.exitCode=1});
