// #43.2. Public geometry fixture. Optional --catalog measures static envelopes
// locally using authoring inputs only. Never print room identities or meshes.
'use strict';
const assert=require('node:assert/strict');
const mesh=require('../game/room-mesh.js');
const {writeFileSync}=require('node:fs');
const path=require('node:path');
const measure=t=>t.data.byteLength+(t.cuts?.byteLength??0);
const directory=path.join(__dirname,'../evidence/production/room-memory/r1/floor');
function record(name,data){
  if(process.argv.includes('--record'))writeFileSync(path.join(directory,name+'.json'),JSON.stringify(data,null,2)+'\n');
}
function validate(tiles){
  assert(tiles.length>0);
  for(const {x,y,data,cuts} of tiles){
    assert(Number.isInteger(x)&&Number.isInteger(y)&&data instanceof Float32Array&&data.length%18===0);
    for(let j=0;j<data.length;j+=6){
      assert(data[j]>=x&&data[j]<=x+1&&data[j+1]>=y&&data[j+1]<=y+1);
      assert(Number.isFinite(data[j+2]));
      for(let i=3;i<6;i++)assert(data[j+i]>=0&&data[j+i]<=1);
    }
    if(!cuts)continue;
    assert(cuts instanceof Float32Array&&cuts.length%5===0);
    let end=0;
    for(let j=0;j<cuts.length;j+=5){
      assert(cuts[j]>=end&&cuts[j]%3===0&&cuts[j+1]>0&&cuts[j+1]%3===0);
      assert(Math.abs(Math.hypot(cuts[j+2],cuts[j+3])-1)<1e-5&&Math.abs(cuts[j+4])<=2048);
      end=cuts[j]+cuts[j+1];assert(end<=data.length/6);
    }
  }
}
function synthetic(){
  const floor={offset:[-3,4],cells:[[2,7]],walls:[]};
  // A small table straddles a seam. Two wall faces share their normal
  // but lie on different planes. A wall bottom protrudes into unseen space.
  const o={v:1,xyz:[[0,0,0],[2,0,0],[2,1,0],[0,1,0],
    [.5,.25,.5],[1.5,.25,.5],[.5,.75,1],[0,0,1],[2,1,1],[0,-.1,0]],
    rgb:[[240,180,15],[40,130,220],[10,10,10]],cuts:[[1,0]],
    tri:[[0,1,2,0,-1],[0,2,3,0,-1],[4,5,6,1,-1],[0,3,7,2,0],[1,2,8,2,0],[0,1,9,2,-1]],
    lights:[[.5,.25,1,2,1]],points:[[.5,.5,0]],actions:['withhold']};
  const key=mesh.key(o,floor),a=mesh.prepare(o,floor),tiles=mesh.capture(o,floor);
  assert.equal(a.key,key);assert.deepEqual(a.xyz[0],[-3,4,0]);
  const distance=Math.hypot(.5,.25,1);
  const brightness=.45+.4*.8/Math.hypot(.36,.48,.8);
  const lamp=(1-distance/2)**2*(.25+.75/distance)*.9;
  assert(Math.abs(a.data[3]-240/255*(brightness+lamp))<1e-6);
  assert.deepEqual(a.groups.map(g=>[g.first,g.count,g.plane]),[[0,9,0],[9,3,-3],[12,3,-1],[15,3,0]]);
  assert.deepEqual(tiles.map(t=>[t.x,t.y]),[[-3,4],[-2,4]]);
  validate(tiles);
  assert.equal(tiles[0].cuts[4],-3);assert.equal(tiles[1].cuts[4],-1);
  assert.deepEqual(Object.keys(tiles[0]).sort(),['cuts','data','x','y']);
  for(const t of tiles){
    const seam=[];
    for(let i=0;i<t.data.length;i+=6)if(t.data[i]===-2&&t.data[i+1]===4.5)seam.push(i);
    const i=seam.find(k=>t.data[k+2]===.75);
    assert(i!=null,'interpolated table height');
    for(let j=3;j<6;j++)assert(Math.abs(t.data[i+j]-(a.data[42+j]+a.data[48+j])/2)<1e-6,'interpolated RGB');
  }
  // A fresh floor-only observation clears a previously witnessed prop.
  const empty={...o,tri:o.tri.slice(0,2)},bare=mesh.capture(empty,floor);
  validate(bare);
  assert.equal(bare.length,2);assert(bare.every(t=>t.data.every((n,i)=>i%6!==2||n===0)));
  const duplicate=structuredClone(o);
  duplicate.points=[[9,9,9]];duplicate.actions=[];
  const other={...floor,cells:[]};
  assert.equal(mesh.key(duplicate,other),key);
  const before=mesh.stats();
  assert.equal(mesh.prepare(duplicate,other),a);
  assert.equal(mesh.capture(duplicate,other),tiles);
  const warm=mesh.stats();
  assert.equal(warm.builds,before.builds);assert.equal(warm.captures,before.captures);
  assert.notEqual(mesh.key(o,{offset:[-4,4]}),key);
  for(const field of ['xyz','tri','rgb','cuts','lights']){
    const changed=structuredClone(o);
    changed[field][0][0]+=(field==='lights'||field==='xyz') ? .1 : 1;
    assert.notEqual(mesh.key(changed,floor),key);
  }
  const invalid=structuredClone(o);invalid.tri[0][0]=999;
  assert.throws(()=>mesh.prepare(invalid,floor));assert.deepEqual(mesh.capture(invalid,floor),[]);
  assert.deepEqual(mesh.capture(o,null),[]);
  assert.deepEqual(mesh.capture(o,{offset:[0,.5]}),[]);
  const giant={...o,xyz:[[0,0,0],[512,0,0],[0,512,0]],tri:[[0,1,2,0,-1]]};
  assert.deepEqual(mesh.capture(giant,floor),[]);
  assert.equal(mesh.prepare(o,floor),a);
  const saved=a.data.slice();a.data[0]=NaN;
  const recovered=mesh.prepare(o,floor);
  assert.notEqual(recovered,a);assert.deepEqual(recovered.data,saved);
  const correct=structuredClone(tiles);
  const torn=mesh.capture(o,floor);
  torn[0].data[0]=NaN;torn[1].cuts[4]=Infinity;
  assert.deepEqual(mesh.capture(o,floor),correct);
  // Mutating an old reply or moving to a different floor while a snapshot
  // awaits paint must never substitute newer geometry or warm the old key.
  mesh.clear();
  const count=mesh.stats().captures;
  const delayed=mesh.snapshot(duplicate,other);
  assert.equal(mesh.stats().captures,count);
  duplicate.xyz[0][0]=41;other.offset=[20,10];
  mesh.clear();
  assert.deepEqual(delayed(),correct);
  assert.equal(mesh.stats().bytes,0);
  record('resources',{version:1,worldOffsetOnce:true,visibleSquares:2,unseenSquaresEmitted:0,
    exactBounds:true,interpolatedHeightAndColor:true,independentCutPlanes:2,witnessedBareTiles:bare.length,
    controlsInTiles:0,changedFieldsChecked:6,corruptLiveHandleRebuilt:true,corruptTileRebuilt:true});
  record('preparation',{version:1,scope:'Reusing identical authorized inputs on the display client',
    repeatedLiveBuilds:warm.builds-before.builds,repeatedCaptures:warm.captures-before.captures,
    distinctLiveInputs:2,oversizeRejected:true,invalidIndexRejected:true,priorHandleRetained:true,
    deferredClipping:true,delayedCaptureUnchanged:true,clearedEntriesResurrected:0,
    separateChecks:['worker cancellation and approach','GPU upload counters']});
  const current=mesh.prepare(o,floor);
  const start=mesh.stats();
  for(let i=0;i<start.maxEntries+1;i++)mesh.prepare(o,{offset:[i,0]});
  const end=mesh.stats();assert(end.entries<=end.maxEntries&&end.bytes<=end.maxBytes&&end.evictions>start.evictions);
  const rebuilt=mesh.prepare(o,floor);assert.notEqual(rebuilt,current);assert.deepEqual(rebuilt.data,saved);
  assert.deepEqual(mesh.capture(o,floor),tiles);
  mesh.clear();assert.equal(mesh.stats().bytes,0);
  assert.deepEqual(mesh.prepare(o,floor).data,saved);
  // A cloned helper result can spare a live build only at the exact
  // offset with every authorized triangle, color and light unchanged.
  const packet=structuredClone(mesh.bake(o,floor));
  mesh.clear();
  const baseline=mesh.stats().builds;
  mesh.prime({orbit:o,floor:{offset:[-4,4]}},packet);
  const stale=structuredClone(o);stale.rgb[0][1]++;
  mesh.prime({orbit:stale,floor},packet);
  const damaged=structuredClone(packet);damaged.mesh.data[0]++;
  mesh.prime({orbit:o,floor},damaged);
  assert.equal(mesh.stats().entries,0);
  mesh.prime({orbit:o,floor},packet);
  assert.deepEqual(mesh.prepare(o,floor),rebuilt);
  assert.equal(mesh.stats().builds,baseline);
  assert.deepEqual(mesh.capture(o,floor),tiles);
  record('eviction',{version:1,maxEntries:end.maxEntries,maxAccountedBytes:end.maxBytes,
    forcedEvictions:end.evictions-start.evictions,reconstructedLiveBytesEqual:true,
    reconstructedTileBytesEqual:true,clearRetainedBytes:0,clearAndRebuildEqual:true});
  mesh.clear();
  console.log('Room mesh: clipping, exposure, lighting, cut planes, isolation, reuse and pressure passed.');
}
function catalog(){
  const {stats,rooms}=require('../campaign/connected-floors-audit.cjs').audit();
  const C=require('../campaign/mapmaking/v2/release/catalog.cjs'),load=C.lookup();
  const {camera}=require('../campaign/mapmaking/v2/runtime/camera.cjs');
  const {zeroTier}=require('../campaign/reply-limits.cjs');
  // Use the actual furnished mesh encoder with a blank fallback fixture.
  // There is no game, movement, projected state or render call in this test.
  const width=320,height=276,points=[[0,0]],image=require('../campaign/room-build/render/indexed-png.cjs')
    .image(width,new Uint8Array(width*height*4).fill(255));
  const frame={width,height,views:[{points,image},{points,image}],actors:[0],portals:[]};
  const adapter=require('../campaign/room-orbit-furnished.cjs').create({frame:()=>frame},{oriented:true});
  const floors=new Map(),timings=[],peak={triangles:0,groups:0,liveBytes:0,captureBytes:0,tileBytes:0,
    accountedRoomBytes:0,residentBytes:0};
  const before=mesh.stats();
  for(const [id,{r,t,cells,lines}] of rooms){
    const {scene,review}=load(id),layer=r.registration.layer,{loops,internal}=r.outline;
    const visible={version:1,loops,partitions:internal,openings:[],lights:scene.lights.map(({at,tone,radius})=>
      ({at,tone,radius})),walls:[],pieces:[]};
    if(review?.finish)visible.finish=review.finish;
    for(const loop of loops)for(const [i,p] of loop.entries()){
      const edge=[p,loop[(i+1)%loop.length]],unit=edge.map(q=>q.map(n=>n/10));
      unit.sort(([x,y],[u,v])=>x-u||y-v);
      if(!lines.has(unit.flat().join())&&Math.abs(unit[1][0]-unit[0][0]+unit[1][1]-unit[0][1])===1)continue;
      visible.walls.push(edge);
      const m=r.contacts.find(c=>c.measure.kind==='cardinal'&&String(c.measure.edge)===String(edge))?.measure;
      if(m?.aperture)visible.openings.push({edge,center:m.aperture.center,span:m.aperture.span});
    }
    const pieceIds=Object.keys(scene.pieces).sort(),anchors=[[...r.samples[0].point,0]];
    visible.pieces=pieceIds.map(k=>({faces:scene.pieces[k].faces.map(({material,points})=>({material,points}))}));
    const orientation=camera({visible,anchors,pieceIds,actors:[0],portals:[]},scene);
    orientation.turns=0;
    const {orbit}=adapter.frame({visible,anchors,orientation,portals:[],house:{frame:null},session:{frame:null}},true,zeroTier);
    assert(orbit,'catalog envelope exceeded the reader');
    const f={offset:t.offset},floor=floors.get(layer)??{rooms:0,partial:0,cells:0,triangles:0,liveBytes:0,
      captureBytes:0,accountedRoomBytes:0};
    floors.set(layer,floor);
    const start=performance.now(),handle=mesh.prepare(orbit,f),live=performance.now(),tiles=mesh.capture(orbit,f),end=performance.now();
    assert.equal(mesh.prepare(orbit,f),handle);
    timings.push([live-start,end-live,performance.now()-end]);
    validate(tiles);
    assert.equal(tiles.length,cells.size,'shell footprint mismatch');
    assert(tiles.every(tile=>cells.has(String(t.toLocal([tile.x,tile.y])))),'outside registered footprint');
    const captureBytes=tiles.reduce((sum,t)=>sum+measure(t),0);
    const accountedRoomBytes=handle.data.byteLength+handle.xyz.length*96+handle.groups.length*128+
      (8+orbit.xyz.length*3+orbit.rgb.length*3+orbit.tri.length*5+orbit.cuts.length*2+orbit.lights.length*5)*8+
      captureBytes+tiles.length*256;
    const row={triangles:orbit.tri.length,groups:handle.groups.length,liveBytes:handle.data.byteLength,
      captureBytes,tileBytes:Math.max(...tiles.map(measure)),accountedRoomBytes,residentBytes:mesh.stats().bytes};
    floor.rooms++;floor.partial+=Number(review?.sight==='partial-room');floor.cells+=tiles.length;
    for(const k of ['triangles','liveBytes','captureBytes','accountedRoomBytes'])floor[k]+=row[k];
    for(const k of Object.keys(peak))peak[k]=Math.max(row[k],peak[k]);
    assert(mesh.stats().bytes<=mesh.stats().maxBytes);
  }
  assert.equal(C.current().head,stats.head);
  const after=mesh.stats();
  assert.equal(after.builds-before.builds,stats.scenes);
  assert.equal(after.captures-before.captures,stats.scenes);
  const summary=i=>{
    const sorted=timings.map(row=>row[i]).sort((a,b)=>a-b),at=p=>+sorted[Math.floor(p*(sorted.length-1))].toFixed(3);
    return {median:at(.5),p95:at(.95),max:at(1)};
  };
  const budget={version:1,method:'Offline authoring envelope using the furnished encoder and registered static assets',
    catalog:stats.head,grids:stats.grids,spaces:stats.places,placements:stats.placements,transfers:stats.directions,
    seams:stats.seams,arrivals:stats.arrivals,rooms:stats.scenes,foldedFootprintsChecked:stats.scenes,
    floors:[...floors.values()].sort((a,b)=>b.accountedRoomBytes-a.accountedRoomBytes),peak,
    cpuLimits:{entries:after.maxEntries,accountedBytes:after.maxBytes,captureBytes:after.maxCapture},
    evictions:after.evictions-before.evictions,liveBuilds:after.builds-before.builds,captures:after.captures-before.captures,
    timingsMs:{node:process.version,prepare:summary(0),capture:summary(1),warmPrepare:summary(2)}};
  record('budget',budget);
  console.log(JSON.stringify(budget,null,2));
}
synthetic();
if(process.argv.includes('--catalog'))catalog();
