'use strict';
const assert=require('node:assert/strict');
const {parse,compare}=require('../campaign/mapmaking/autonomous63/brief.cjs');
const {fit,library}=require('../campaign/mapmaking/autonomous63/stock.cjs');
const {overlaps}=require('../campaign/room-build/placement/clearance/index.cjs');
const brief=parse([{doc:'s1',page:1,lines:['Floor 1',
  'Room A: A table. Two cups on the table. A chest. Open the chest. A portrait.',
  'Room B: Intentionally empty.'].map(text=>({text}))}]);
const [a,b]=brief.regions;
assert.deepEqual(brief.holds,[]);
const id=kind=>brief.objects.find(o=>o.kind===kind).id;
const options={width:4,depth:3,reserved:[[0,0],[3,2]],cutouts:[[3,0]],neighbors:[{id:'fixed',rect:[0,20,5,5]}],
  specs:{[id('chest')]:{state:'open',max:[6,4,7]},[id('portrait')]:{wall:'west'}}};
const report=fit(brief,a,options);
assert.deepEqual(report.holds,[]);
assert.deepEqual(compare(brief,report.placements),{missing:[],extra:[]});
assert.equal(report.digest,fit(brief,a,options).digest);
assert.equal(report.neighborPins.before,report.neighborPins.after);
assert(report.routes.before.reachable&&report.routes.after.reachable);
assert.equal(report.routes.after.points.length,3);
for(const p of report.placements){
  assert.equal(p.revision,library().get(p.model).revision);
  for(const r of [[0,0,10,10],[30,20,10,10],[30,0,10,10],[0,20,5,5]])assert(!overlaps(p.rect,r));
  if(p.kind==='cup')assert(p.parent===id('table')&&p.mount.z===p.at[2]);
  if(p.kind==='portrait')assert(p.wall==='west'&&p.rect[0]===0);
  if(p.kind==='chest')assert(p.model.includes('-open-')&&p.height===7);
}
const empty=fit(brief,b,{width:2,depth:2});
assert.deepEqual([empty.holds,empty.placements],[[],[]]);
// An explicit measured object can also come from a structured source.
const measured={...brief,objects:[{...a,id:'case',kind:'cabinet'}],approaches:[],obligations:[]};
const run=spec=>fit(measured,a,{width:2,depth:1,reserved:[[1,0]],specs:{case:{wall:'north',...spec}}});
const tight=run({max:[9,4,16]});
assert.equal(tight.placements[0].model,'cabinet-tall-shallow');
assert(tight.attempts.some(x=>x.model==='cabinet-tall'&&x.reason==='measurement'));
assert.deepEqual(tight.holds,[]);
const blocked=fit(measured,a,{width:1,depth:1,neighbors:[{rect:[0,4,10,6]}],
  specs:{case:{wall:'north'}}});
assert.deepEqual(blocked.placements[0].size,[6,3,7]);
assert(blocked.routes.after.reachable);
assert(blocked.attempts.some(x=>x.model==='cabinet-tall'&&x.reasons.includes('neighbor')));
assert.equal(blocked.neighborPins.before,blocked.neighborPins.after);
const impossible=run({max:[4,2,6]});
assert.match(impossible.holds[0],/case.*measurement/);
assert.deepEqual(impossible.omissions,['case']);
assert.match(run({shape:'curved'}).holds[0],/unsupported shape/);
console.log('PASS measured cabinet repair, open chest, wall mount, two cups, routes, pins, empty, refusals',report.digest);
