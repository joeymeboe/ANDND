'use strict';
// Integration only. After the independent build, offer that exact data to
// the deployed combat geometry consumer in this disposable process.
const A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {compile}=require('../campaign/mapmaking/v2/unified/index.cjs');
const source=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../private/unified-dungeon/r2/inputs/unseen.json')));
const original=compile(source).geo;
for(const sheet of source.floors)delete sheet.regions;
const variant=compile(source).geo;
const C=require('../campaign/combat-space.cjs'),S=require('../campaign/creature-sight.cjs');
const {Square}=require('../campaign/game-runtime.cjs'),{index}=require('../campaign/continuous-space.cjs');
function targets(geo){
  const inputs=C.read(),prior=inputs.geo;
  try{
    inputs.geo=geo;
    const atlas=index(geo),keys=Object.keys(geo.endpoints),code=C.codec(geo,true);
    const field={unified:true,places:Object.keys(geo.places),links:keys,physical:keys,ctx:{atlas}};
    const graph=C.mesh({field},code),grid=Square.connected({id:'grid'},graph);
    const points=graph.cells.map(({q,r})=>({q,r})).sort((a,b)=>a.q-b.q||a.r-b.r);
    const rows=[];
    for(const a of points)for(const b of points){
      if(a===b)continue;
      const line=grid.sight({units:{}},a,b),distance=grid.distance(a,b);
      rows.push([distance,line.clear,line.cover,line.visible&&distance<=5,line.visible&&distance<=30]);
    }
    A(rows.some(row=>row[3])&&rows.some(row=>!row[1]));
    return rows;
  }finally{inputs.geo=prior}
}
const pairs=targets(original);A.deepEqual(targets(variant),pairs);
A(S.visible({},{id:'foe'}));
for(const k of ['dormant','dead','hidden','invisible'])A(!S.visible({},{[k]:true}));
A(S.visible({id:'me'},{invisible:true,revealedTo:['me']}));A(!S.visible({blind:true},{revealed:true}));
const M=require('../game/room-memory.js');
const a={world:[10,10,2.5],cells:[[0,0]]},l={key:'x',cells:[[0,0]],offset:[-2,0,2.5]};
const b={world:[12,10,0],cells:[],levels:[l]},r=[{x:0,y:0,data:new Float32Array([0,0,0,.1,.2,.3])}];
const placed=M.rebase(a,b,r);A.equal(placed[0].floor,'x');
A.deepEqual(M.rebase(b,a,placed)[0].data,r[0].data);
l.preview=true;A.equal(M.rebase(a,b,r).length,0);
delete l.preview;l.glimpse=l.cells;A.equal(M.rebase(a,b,r).length,0);
console.log('PASS',pairs.length,'directed pairs unchanged, observer filtering, floor return and preview exclusion');
