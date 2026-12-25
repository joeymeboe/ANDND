'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {compile}=require('../campaign/mapmaking/v2/unified/index.cjs');
const S=require('../campaign/mapmaking/autonomous63/stage.cjs');
if(process.argv[2]==='interrupt'){
  const {dir,input}=JSON.parse(fs.readFileSync(process.argv[3],'utf8'));
  S.stage(dir,input,{afterFirst(){process.exit(41)}});
  throw Error('first write not exercised');
}
function compileFloor(name){
  const result=compile({version:1,feet:5,entry:[name,1,0],
    floors:[{id:name,height:1,layer:21,rows:['...','...','...']}]});
  assert.ok(result.ok);
  return result.geo;
}
const parent=fs.mkdtempSync('/tmp/dual-unified-');
try{
  const dir=path.join(parent,'stage');
  const original=compileFloor('first'),geo=compileFloor('second');
  const {heads}=S.init(dir,{other:original});
  assert.throws(()=>S.init(dir),/EEXIST/);
  const id='fixture',evidence={verified:true,holds:[],check:'generated'};
  const approval={decision:'test-only',reviewer:'simulated',id,heads,bundle:S.hash(geo),evidence:S.hash(evidence)};
  const input={id,geo,approval,evidence};
  assert.throws(()=>S.stage(dir,{...input,approval:null}),/approval/);
  assert.throws(()=>S.stage(dir,{...input,evidence:{...evidence,check:'another'}}),/approval/);
  assert.throws(()=>S.stage(dir,{...input,geo:original}),/approval/);
  assert.throws(()=>S.stage(dir,{...input,approval:{...approval,heads:['wrong',heads[1]]}}),/stale/);
  assert.deepEqual(S.inspect(dir).heads,heads);
  const data=path.join(parent,'input.json');
  fs.writeFileSync(data,JSON.stringify({dir,input}));
  const run=spawnSync(process.execPath,[__filename,'interrupt',data],{timeout:5000});
  assert.equal(run.status,41,run.stderr.toString());
  const interrupted=S.inspect(dir);
  assert.notEqual(interrupted.heads[0],heads[0]);
  assert.equal(interrupted.heads[1],heads[1]);
  assert.throws(()=>S.stage(dir,{...input,approval:{...approval,reviewer:'different'}}),/pending/);
  const receipt=S.stage(dir,input);
  assert.ok(receipt.recovered&&!receipt.published);
  assert.deepEqual(receipt.heads,[interrupted.heads[0],interrupted.heads[0]]);
  for(const rooms of receipt.rooms)assert.deepEqual(rooms,{other:S.hash(original),fixture:S.hash(geo)});
  assert.deepEqual(S.stage(dir,input).heads,receipt.heads);
  assert.throws(()=>S.stage(dir,{...input,approval:{...approval,reviewer:'different'}}),/stale/);
  const update={...input,id:'extra',approval:{...approval,id:'extra',heads:receipt.heads}};
  S.stage(dir,update,{afterFirst(){assert.throws(()=>S.stage(dir,input),/locked/)}});
  // A conflicting writer bypassing the advisory lock must never be undone.
  const conflict=path.join(parent,'conflict');
  S.init(conflict,{other:original});
  const file=path.join(conflict,'right.json');
  const foreign={head:S.hash({}),rooms:{}};
  assert.throws(()=>S.stage(conflict,input,{afterFirst(){fs.writeFileSync(file,JSON.stringify(foreign))}}),/concurrent/);
  assert.throws(()=>S.stage(conflict,input),/concurrent/);
  assert.deepEqual(JSON.parse(fs.readFileSync(file)),foreign);
  console.log(JSON.stringify({heads,interrupted:interrupted.heads,receipt}));
}finally{fs.rmSync(parent,{recursive:true,force:true})}
