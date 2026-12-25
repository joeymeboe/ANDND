'use strict';
// Disposable host-only checks. Never emit raw case tables or actor histories.
const assert=require('node:assert/strict');
const F=require('../campaign/connected-floors.cjs');
const {audit,endpoint}=require('../campaign/connected-floors-audit.cjs');
const {canSee}=require('../campaign/dm-house-events43.cjs');
const {project}=require('../campaign/mapmaking/v2/runtime/projection.cjs');
const C=require('../campaign/mapmaking/v2/release/catalog.cjs');
const {player,inv,x,level}=require('../private/campaigns/production-source/house/checks43.cjs');
const lookup=C.lookup();
const find=name=>Object.keys(x.rules.rooms).find(id=>x.rules.rooms[id].name.toLowerCase()===name);
const hall=find('main hall'),den=find('hunting den');
function register(){
  const {stats,cases,rooms}=audit();
  assert.deepEqual([stats.grids,stats.scenes,stats.samples,stats.walkable,stats.directions,stats.overlaps],
    [6,65,452,438,144,0]);
  assert.equal(stats.seams.named,4);assert.equal(stats.seams.layer,12);assert.equal(stats.arrivals.unavailable,27);
  const pilot=cases.find(c=>c.origin===hall&&c.destination===den);
  assert.equal(pilot.seam,'matched');assert.equal(pilot.from.opening.length,3);
  const a=rooms.get(hall),c=structuredClone(a.r.contacts.find(v=>v.token===pilot.token));
  const at=c.at;c.point[0]+=1;
  assert.throws(()=>endpoint(a,c,{at}),/displaced/);
  return stats;
}
// Select a short itinerary from authorized fixture data. Every advancement
// still requires the actual current DM offer and any corresponding confirm.
function route(to){
  const paths=new Map([[inv.entry,[]]]);
  for(const [id,path] of paths){
    if(id===to)return path;
    for(const {origin,destination} of Object.values(inv.endpoints)){
      if(origin===id&&!paths.has(destination))paths.set(destination,[...path,level(destination)]);
    }
  }
  throw Error('Missing pilot');
}
function inspect(a){
  const dm=a.d,state=a.s(),{play,revision,actor}=state.play;
  const stamp={play,revision,actor,head:dm.head(state)},o=dm.observe(state);
  const row=lookup(o.place),view=project({dm,state,stamp,...row,canSee});
  assert(view,'pilot projection');
  const {visible}=view;
  const request={dm,state,stamp,registered:row.registered,visible,lookup};
  const floor=F.project(request);
  assert(floor,'floor projection');
  assert.deepEqual(Object.keys(floor).filter(k=>k!=='waypoints').sort(),['cells','key','offset','v','walls']);
  for(const t of floor.waypoints??[]){
    assert(floor.cells.some(c=>String(c)===String(t.cell)));
    assert(o.exits.some(e=>e.id===t.via));
    assert.match(t.room,/^[0-9a-f]{16}$/);
    assert.match(t.next,/^[0-9a-f]{16}$/);
  }
  assert.match(floor.key,/^[0-9a-f]{24}$/);
  assert.equal(new Set(floor.cells.map(String)).size,floor.cells.length);
  assert.equal(new Set(floor.walls.map(String)).size,floor.walls.length);
  return {request,floor,o,visible};
}
function witness(){
  const K=require('../campaign/game-runtime.cjs').Characters.house43.creator;
  const a=player(3,K.party(K.defaults('fighter'),K.defaults('wizard')));a.choose('illuminate');a.visit(...route(hall));
  const before=inspect(a),prev=a.snapshot();
  const cells=(frame,id)=>{
    const r=lookup(id),base=frame.o.cells.find(at=>at[0]===r.registered.registration.layer);
    const t=F.transform(r.registered,base);
    return [...F.geometry(r.registered,r.review).cells.values()].map(v=>String(t.toFloor(v)));
  };
  const recalled=(f,id)=>cells(f,id).filter(p=>f.floor.cells.some(v=>String(v)===p)).length;
  assert.equal(recalled(before,den),0);
  a.go(level(den));
  const entered=inspect(a);
  assert.equal(entered.floor.key,before.floor.key);
  assert.equal(recalled(entered,hall),cells(entered,hall).length);
  const result={undiscovered:0,views:0,duplicateFaces:0,bytes:0};
  function checkSide(f,destination){
    const r=f.request.registered,c=r.contacts.find(e=>e.destination===destination);
    const shift=([x,y])=>[x/10+f.floor.offset[0],y/10+f.floor.offset[1]];
    const cuts=f.visible.openings.filter(o=>String(o.edge)===String(c.measure.edge));
    assert.equal(cuts.length,1,'one live cut');
    const seam=c.measure.edge.map(shift).map(String).sort().join('|');
    assert(!f.floor.walls.some(w=>w.map(String).sort().join('|')===seam));
    result.views++;result.bytes=Math.max(result.bytes,Buffer.byteLength(JSON.stringify(f.floor)));
    return shift(cuts[0].center).map(n=>n.toFixed(8));
  }
  const center=checkSide(entered,hall);
  a.go(level(hall));const back=inspect(a);
  assert.equal(entered.floor.key,back.floor.key);
  assert.equal(recalled(back,den),cells(back,den).length);
  const denCells=new Set(cells(back,den));
  assert(back.floor.waypoints?.some(t=>t.room===t.next&&denCells.has(String(t.cell))));
  assert.deepEqual(checkSide(back,den),center);
  const stale={...back.request,stamp:before.request.stamp};
  assert.equal(F.project(stale),null);
  const older=inspect(player(3,undefined,prev));
  assert.deepEqual(older.floor,before.floor);
  a.choose('switch');a.choose('illuminate');a.visit(...route(hall));
  const ally=inspect(a);
  assert.notEqual(ally.floor.key,back.floor.key);assert.equal(recalled(ally,den),0);
  assert(!ally.floor.waypoints?.some(t=>denCells.has(String(t.cell))));
  assert.deepEqual(ally.floor.cells,before.floor.cells);
  assert.deepEqual(ally.floor.walls,before.floor.walls);
  result.observers=2;result.staleRejected=true;result.restored=true;
  return result;
}
if(require.main===module){
  const only=process.argv[2];
  if(!only||only==='inventory')console.log(JSON.stringify(register()));
  if(!only||only==='pilot')console.log(JSON.stringify(witness()));
}
