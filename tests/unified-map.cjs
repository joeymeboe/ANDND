'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {compile}=require('../campaign/mapmaking/v2/unified/index.cjs');
const {index}=require('../campaign/continuous-space.cjs');
const source={version:1,feet:5,entry:['bay',1,0],floors:[
  {id:'bay',height:1,layer:21,rows:['...##','....#','...#.'],marks:{post:[0,0]}},
  {id:'deck',height:2,layer:9,rows:['...','...'],rotation:90,marks:{post:[1,0]}}],
  stairs:['bay','deck'].map(id=>({id:'ladder',at:[id,1,1],direction:'both',feet:15,shotFeet:10})),
  sealed:[['bay',2,4]],doors:[{id:'gate',a:['bay',1,2],b:['bay',1,3],oneWay:true}],
  occupants:[{id:'guard',at:['bay',1,2]}],
  inventory:[{id:'box',kind:'chest',floor:'bay'},{id:'mat',kind:'rug',floor:'bay'}],
  actions:[{id:'open',prop:'box'},{id:'alarm',at:['deck',0,0],encounter:'patrol'},{id:'speak',named:true}]};
const cacheDir=fs.mkdtempSync(path.join(os.tmpdir(),'unified-'));
const changed=fn=>{const s=structuredClone(source);fn(s);return compile(s,{cacheDir})};
try{
  const cold=compile(source);assert(cold.ok,JSON.stringify(cold.report));
  const {geo:g}=cold,w=index(g);
  assert.deepEqual(w.offset([21,0,4],[9,0,1]),[0,0,2.5]);
  assert.equal(w.edge('ladder:forward').shotFeet,10);
  assert(!w.edge('gate:reverse'));
  assert(!w.cell(g.actions[0].at).walkable&&w.cell(g.actions[0].approach).walkable);
  assert(w.cell(g.placements.find(p=>p.kind==='rug').at).walkable);
  for(const e of g.edges)assert(w.cell(e.at).walkable&&w.cell(e.landing).walkable);
  assert(!compile(source,{cacheDir,afterStage(){throw Error('interrupted')}}).ok);
  const resume=compile(source,{cacheDir}),warm=compile(source,{cacheDir});
  assert(resume.report.reused===1&&warm.report.reused===4);
  assert.deepEqual(cold.geo,resume.geo);assert.deepEqual(cold.geo,warm.geo);
  const retag=changed(s=>s.floors[0].regions=[{id:'split',rect:[0,2,2,4]}]);
  assert.equal(retag.report.gameplay,cold.report.gameplay);
  const damaged=changed(s=>s.stairs.pop());
  assert(!damaged.ok&&damaged.report.errors[0].includes('ladder')&&damaged.report.placements.generated===2);
  const isolated=changed(s=>{s.stairs.pop();s.inventory.push({id:"seat",kind:"chair",floor:"deck"})});
  assert(!isolated.ok&&isolated.report.placements.generated===2&&isolated.report.blocked.some(x=>x.id==="seat"));
  assert.equal(isolated.report.errors.length,1);
  assert.equal(compile(source,{cacheDir}).report.digest,cold.report.digest);
  assert(!changed(s=>s.floors[0].rows[0]='?..##').ok);
  assert(!changed(s=>s.inventory[0].zone=[1,1,1,1]).ok);
  assert(!changed(s=>s.doors[0].b=['bay',2,4]).ok);
  assert(!changed(s=>s.sealed=[]).ok);
  const edited=changed(s=>s.floors[1].rows[0]='..#');
  assert(edited.ok&&edited.report.reused>=1&&edited.report.digest!==cold.report.digest);
  console.log(JSON.stringify({cold:cold.report,resumed:resume.report.reused,warm:warm.report.reused,edit:edited.report.reused}));
}finally{fs.rmSync(cacheDir,{recursive:true,force:true})}
