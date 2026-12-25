'use strict';
// Synthetic local site, offline only. No private geography or game cells.
const assert=require('node:assert/strict');
const {compile,digest}=require('./compile.cjs');
const {audit}=require('./audit.cjs');
const {fitRoad}=require('./fitting.cjs');
module.exports=function hillside(spec,env){
 const s=structuredClone(spec);
 s.registration={...s.registration,action:'test-action',exit:'test-exit',area:'test-ground',east:199,layer:301};
 const survey=structuredClone(env);
 survey.anchors['test-action']=survey.anchors.e7;
 survey.anchors['test-exit']=survey.anchors['leg-1'];
 delete survey.anchors.e7;
 delete survey.anchors['leg-1'];
 s.parcels={bounds:[-5,96,-3,97],supportLimit:.3,approachGrade:.11};
 s.lots=[{id:'hill',w:2,h:2,side:1,axis:0,preferred:[-6,97]}];
 s.terrain.slope={bounds:[-5,96,-2,98],origin:[-5,96,1],dx:-.1,dy:0};
 s.reserved=[[-11,98]];
 const branch=s.road.branch={
  start:[-10,93,0],end:[-6,96,1],bounds:[-11,93,-6,105],halfWidth:0,
  grade:.125,maxFill:1,maxCut:0,
  candidates:[[[-10,96]],[[-11,93],[-11,103],[-6,103]],[[-10,103],[-6,103]],[[-10,103],[-6,103]]]
 };
 const before=digest(s);
 const world=compile(s,{env:survey});
 assert.deepEqual(audit(world,s),[]);
 assert.deepEqual(compile(s,{env:survey,reverse:true}),world);
 assert.deepEqual(world.branch.reports,['grade','protected','feasible']);
 assert.equal(world.branch.stats.peak,.125);
 assert.equal(world.tiles['-11,98'].material,'meadow');
 const lot=world.lots[0];
 assert.equal(lot.supports.length,9);
 assert.equal(new Set(lot.supports.map(p=>p[2])).size,3);
 assert.deepEqual(lot.door,[-5,97]);
 assert.deepEqual(lot.front,[-4,97.5,-1,0]);
 const broken=structuredClone(world);
 broken.lots[0].supports[0][2]-=.01;
 assert(audit(broken,s).some(i=>i.code==='foundation'));
 const steep=structuredClone(s);
 steep.road.branch.candidates=branch.candidates.slice(0,2);
 assert.throws(()=>compile(steep,{env:survey}),/Withheld road grade,protected/);
 const weak=structuredClone(s);
 weak.parcels.supportLimit=.1;
 assert.throws(()=>compile(weak,{env:survey}),/no supported frontage/);
 const fill=structuredClone(s);
 fill.road.branch.maxFill=.4;
 assert.throws(()=>compile(fill,{env:survey}),/earthwork/);
 // A protected shoulder must block a wide road even when its center clears.
 const wide={...branch,halfWidth:1,bounds:[-12,92,-4,106],candidates:[branch.candidates[2]]};
 assert.throws(()=>fitRoad(wide,()=>0,new Set(['-11,98'])),/protected/);
 const auto=structuredClone(s);
 delete auto.road.branch.candidates;
 // Block the shortest otherwise acceptable turning row. Generated poses
 // must preserve this extra reservation and still meet the same grade.
 auto.reserved.push([-8,98]);
 const generated=compile(auto,{env:survey});
 assert.deepEqual(audit(generated,auto),[]);
 assert.deepEqual(compile(auto,{env:survey,reverse:true}),generated);
 const {path,stats,reports}=generated.branch;
 assert(reports.includes('grade')&&reports.includes('protected')&&reports.includes('feasible'));
 assert(path[1][1]>branch.end[1]&&path[2][1]===path[1][1]);
 assert(stats.peak<=branch.grade);
 for(const p of auto.reserved)assert(!generated.road.includes(String(p)));
 const noRoom=structuredClone(auto);
 noRoom.road.branch.bounds=[-10,93,-6,97];
 assert.throws(()=>compile(noRoom,{env:survey}),/Withheld road.*grade/);
 assert.equal(digest(s),before);
 return {automatic:{path,stats,reports},reports:world.branch.reports,stats:world.branch.stats,door:lot.door,piers:lot.supports.length};
};
