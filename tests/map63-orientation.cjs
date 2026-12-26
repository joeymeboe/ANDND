'use strict';
// Compare with the accepted native south room. The test turns full masks
// and individual positions separately from the solver's doorway transform.
const A=require('node:assert/strict');
const {plan,compile,verifyFronts}=require('../campaign/interiors74/index.cjs');
const {environment}=require('../campaign/world72/index.cjs');
const {example}=require('./map63-outline-play.cjs');
const {turn}=require('./map63-orientation-play.cjs');
const base=require('../campaign/adventures/pool-road-preview/pack.json');
const world=require('../campaign/adventures/pool-road-preview/world.json');
const annex=require('../campaign/adventures/pool-road-preview/interiors.json');
const g=require('../game/world72-geometry.js'),scenery=require('../game/world72-scenery.js');
const digest=x=>require('node:crypto').createHash('sha256').update(JSON.stringify(x)).digest('hex');
const rounded=x=>Math.round(x*10000)/10000;
const faces=['S','W','N','E'],normals=[[0,1],[-1,0],[0,-1],[1,0]];
function inspect(outline){
  const ann=structuredClone(annex),site=ann.sites.find(s=>s.anchor==='e1');
  Object.assign(site,example,{outline});
  const {room,inspections,report}=plan(site);
  const pack=compile(base,ann,world),env=environment(pack,world);
  verifyFronts(pack,env);
  const actual=pack.areas.find(a=>a.id===room.id);
  A.deepEqual(actual.grid,room.grid);A.deepEqual(actual.interior,room.interior);
  const [entry,exit]=['enter','leave'].map(k=>pack.links.find(l=>l.id===k+'-e1'));
  A.deepEqual(entry.arrival,outline.door);A.deepEqual(exit.at,outline.door);
  A.deepEqual(exit.arrival,entry.at);A.equal(exit.to,entry.from);
  const area=env.areas[room.id],normal=normals[faces.indexOf(outline.face??'S')];
  const [x,y]=outline.door,[u,v]=normal;
  A.deepEqual(area.openings,[[x,y,u,v]]);
  A.deepEqual(area.interior.outline,outline.rows);
  A.equal(room.grid[y-v][x-u],'.');
  const objects=room.interior.objects.map(o=>[o.x,o.y,o.w,o.h,o.face]);
  const targets=inspections.concat(room.interior.actions).map(a=>a.at);
  for(const a of inspections)A.deepEqual(area.anchors[a.id].at,a.at);
  const geo={id:exit.id,at:exit.at,kind:'door',name:exit.name};
  const live=scenery.scenery(area,{props:[geo],grid:room.grid},env.assets,[{choice:exit.id}],g,true).orbit;
  const parts=g.chunks(area,{grid:room.grid},env.assets).map(c=>c.build(0));
  const local=points=>points.map(([a,b,z])=>[rounded((a-x-.5)*v-(b-y-.5)*u),rounded((a-x-.5)*u+(b-y-.5)*v),z]).map(String).sort();
  const landing=local(live.xyz.filter(q=>q[2]!==.012&&q[2]!==.013));
  A(landing.includes('0,1.05,0.018'));
  const carpet=local(parts.at(-1).xyz.filter(q=>q[2]>=.003));
  A(carpet.includes('0.86,-3.29,0.003'));
  const walls=[];
  for(const m of parts.slice(0,-1-area.objects.length))for(const [a,b,c,,k] of m.tri){
    if(k<0)continue;
    const p=[a,b,c].map(j=>m.xyz[j]);
    const span=i=>Math.max(...p.map(q=>q[i]))-Math.min(...p.map(q=>q[i]));
    if(span(2)<1.8)continue;
    const [i,j]=m.cuts[k],l=Math.min(...p.map(q=>q[0])),t=Math.min(...p.map(q=>q[1]));
    if((i&&span(0)===0&&Number.isInteger(l)&&span(1)===1)||(j&&span(1)===0&&Number.isInteger(t)&&span(0)===1))
      walls.push([l-(i<0),t-(j<0),-i,-j].join());
  }
  const expected=[];
  for(const [j,row] of outline.rows.entries())for(const [i,c] of [...row].entries())if(c==='.')
    for(const [a,b] of normals)if(outline.rows[j+b]?.[i+a]!=='.'){
      const k=[i,j,a,b].join();if(k!==[x,y,u,v].join())expected.push(k,k);
    }
  A.deepEqual(walls.sort(),expected.sort());
  return {objects,targets,landing,carpet,grid:room.grid,digest:report.digest,
    mesh:digest(parts),live:digest(live),count:walls.length/2};
}
let outline=example.outline,prev,south;
const seen=[];
for(const face of faces){
  const current=inspect(outline);
  if(prev){
    const h=prev.grid.length;
    A.deepEqual(current.grid,turn({rows:prev.grid,door:[0,0]}).rows);
    A.deepEqual(current.objects,prev.objects.map(([x,y,w,d,f])=>[h-y-d,x,d,w,faces[(faces.indexOf(f)+1)%4]]));
    A.deepEqual(current.targets,prev.targets.map(([x,y])=>[h-y-1,x]));
    A.deepEqual(current.carpet,south.carpet);
    A.deepEqual(current.landing,south.landing);
  }else south=current;
  seen.push({face,hash:current.digest,closed:current.count});
  prev=current;outline=turn(outline);
}
A.equal(new Set(seen.map(s=>s.hash)).size,4);
A.deepEqual(inspect(outline),south);
A.equal(south.digest,'94437808cdea360261c3fe2f26fbe33e9630ee3a3df2006e69c69d56bba474f4');
A.equal(south.mesh,'b0aea16ac491ea328149faa259d76c01eb271f9b74605da8a04cccbe9a1d9877');
A.equal(south.live,'116144b23f273c44986656c01d8ff0a1020750d806d4aa677800bb9e1bd68286');
// A two-wide table has two possible center squares on the interaction face.
// Check the same physical approach in all four door-relative layouts.
const table={anchor:'control',role:'mercantile',name:'Study',text:'A small table.',
  inspect:{name:'Inspect the table',text:'A mark.'},
  inventory:{notes:'A table. Inspect the table.'}};
const even=[];
for(const face of faces){
  const p=plan({...table,outline});
  const o=p.room.interior.objects[0];
  A.deepEqual([o.w,o.h],[2,2]);
  if(even.length){
    const [x,y]=even.at(-1);
    A.deepEqual(p.inspect.at,[outline.rows[0].length-1-y,x]);
  }
  even.push(p.inspect.at);
  outline=turn(outline);
}
// Explicitly positioned fittings are already in survey coordinates.
const manual=plan({...table,inventory:undefined,outline:turn(outline),
  furnish:[{kind:'desk',zone:'NW',inset:[1,2],size:[1,1],face:'S',inspect:true}]});
A.deepEqual(manual.inspect.at,[1,3]);
const bad=[{face:'NE'},{face:'n'},{face:['W']},{face:'W'},{face:'E',door:[9,7]},
  {face:'N',door:[0,0]},{face:'N',door:[1,4]},{face:'E',door:[10,1],rows:example.outline.rows.map((r,j)=>j===1?'#####....#.':r)}];
for(const v of bad)A.throws(()=>plan({...example,outline:{...example.outline,...v}}),/face|frontage/);
console.log(JSON.stringify({seen,even,explicit:true,priorMesh:south.mesh,priorLive:south.live,refusals:bad.length}));
