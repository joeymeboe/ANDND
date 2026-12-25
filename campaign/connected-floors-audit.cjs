'use strict';
// Offline F1 + F4.2. The detailed result stays on the host. Only the
// redacted counts are suitable for public evidence. No traversal grants.
const assert=require('node:assert/strict'),{isDeepStrictEqual:eq}=require('node:util');
const C=require('./mapmaking/v2/release/catalog.cjs'),G=require('./room-geometry43.cjs');
const {reference}=require('./room-build/placement/coordinates.cjs');
const {transform,geometry}=require('./connected-floors.cjs');
const {readFileSync}=require('node:fs');
const plus=([a,b],[c,d])=>[a+c,b+d],minus=([a,b],[c,d])=>[a-c,b-d];
const half=([x,y])=>[x/10,y/10];
const count=(list,field)=>list.reduce((o,item)=>{
  const k=item[field];o[k]=(o[k]||0)+1;return o;
},{});
const sort=list=>list.map(String).sort();
function endpoint(a,c,e){
  const s=a.r.samples.find(v=>eq(v.at,e.at));
  assert(s&&!s.solid&&eq(s.point,c.point)&&eq(s.at,c.at),'endpoint displaced');
  const local=half(c.point),point=a.t.toFloor(local);
  assert.deepEqual(a.t.cell(point),e.at);
  const {kind,edge,normal,aperture}=c.measure;
  if(kind!=='cardinal')return {kind,point,local};
  const line=edge.map(p=>a.t.toFloor(half(p)));
  const mid=plus(...line).map(n=>n/2);
  assert.deepEqual(plus(mid,normal.map(v=>v/2)),point,'control normal');
  const opening=aperture&&[...a.t.toFloor(half(aperture.center)),aperture.span/10];
  const onWall=a.lines.has(edge.map(half).sort(([x,y],[u,v])=>x-u||y-v).join(','));
  return {kind,point,local,line,opening,onWall};
}
function classify(a,b,e){
  if(e.status==='named')return 'named';
  if(e.at[0]!==e.landing[0])return 'layer';
  if(!a.line||!b.line)return 'offset';
  if(!a.onWall||!b.onWall)return 'noSharedFace';
  if(!eq(a.line,b.line.slice().reverse()))return 'separate';
  if(!a.opening||!b.opening)return a.opening||b.opening?'singleWidth':'noWidth';
  return a.opening.every((v,i)=>Math.abs(v-b.opening[i])<1e-8)?'matched':'differentCut';
}
// A spanning forest assigns each room an independent potential via
// endpoint deltas. A non-tree edge closes exactly one fundamental cycle.
function loops(rows,rooms){
  const graph=new Map([...rooms.keys()].map(id=>[id,[]])),values=new Map();
  let edges=0,components=0;
  for(const e of rows){
    if(['named','layer'].includes(e.seam)||e.token>e.reverse)continue;
    // Use original page addresses, independent of room transforms.
    const step=[e.at[2]-e.landing[2],e.landing[1]-e.at[1]];
    const delta=minus(plus(e.from.local,step),e.to.local);
    graph.get(e.origin).push([e.destination,delta]);
    graph.get(e.destination).push([e.origin,minus([0,0],delta)]);edges++;
  }
  for(const root of graph.keys())if(!values.has(root)){
    components++;
    const pending=new Set([root]);values.set(root,rooms.get(root).t.offset);
    for(const id of pending)for(const [next,delta] of graph.get(id)){
      const expected=plus(values.get(id),delta);
      if(!values.has(next)){pending.add(next);values.set(next,expected)}
      assert.deepEqual(values.get(next),expected,'loop drift');
      assert.deepEqual(expected,rooms.get(next).t.offset,'survey drift');
    }
  }
  return edges-values.size+components;
}
function audit(){
  const g=G.load(G.full),head=C.current(),load=C.lookup();
  const bytes=readFileSync(require.resolve('../private/campaigns/production-source/house/inventory43.json'));
  assert.equal(G.hash(bytes),g.inputs['../production-source/house/inventory43.json']);
  const inventory=JSON.parse(bytes);
  const rooms=new Map(),used=new Set(),owners=new Map(),overlaps=[],contacts=new Map(),cases=[];
  let placements=0,samples=0,walkable=0,controls=0,anonymous=0,maxError=0;
  for(const [id,p] of Object.entries(g.places)){
    const source=inventory.places[id];
    assert(source.place===p.source&&source.identity===p.identity&&source.floor===p.floor,'source anchor');
    if(p.status!=='measured'){assert(!head.rooms[id]);continue}
    const row=load(id),r=row.registered;
    assert(C.describe(row).digest===head.rooms[id]&&id===r.id&&r.status==='measured'&&!r.hold);
    const t=transform(r),floor=g.floors[p.floor],ref=reference(floor,r.registration.bounds);
    const a={r,t,...geometry(r,row.review)};
    rooms.set(id,a);placements+=row.scene.placements.length;
    if(!p.identity)anonymous++;
    for(const v of [[1,0],[0,1],[-1,0],[0,-1]])assert.deepEqual(t.pageHeading(t.heading(v)),v);
    assert.equal(r.samples.length,p.cells.length);
    for(const cell of p.cells){
      const s=r.samples.find(v=>eq(v.at,cell.at));
      assert(s&&s.solid===cell.solid&&eq(sort(s.neighbors),sort(cell.neighbors)));
      const point=ref.center(cell.at),local=half(s.point),floorPoint=t.toFloor(local);
      assert.deepEqual(s.point,point.slice(0,2));assert.deepEqual(t.cell(floorPoint),cell.at);
      assert.deepEqual(t.toLocal(floorPoint),local);
      assert.deepEqual(floorPoint,[floor.fit.extent[1]-cell.at[2]-.5,cell.at[1]+.5]);
      const pixel=ref.toPlan(point);
      for(const q of [cell.center,s.pixel]){
        const err=Math.max(...pixel.map((n,i)=>Math.abs(n-q[i])));
        assert(err<=floor.fit.tolerance,'source disagreement');maxError=Math.max(err,maxError);
      }
      assert(a.cells.has(local.map(Math.floor).join(','))&&!used.has(String(s.at)),'occupied mask');
      used.add(String(s.at));samples++;if(!s.solid)walkable++;
    }
    for(const point of a.cells.values()){
      const k=String(t.cell(t.toFloor(point)));
      if(owners.has(k))overlaps.push([id,owners.get(k),k]);else owners.set(k,id);
    }
    for(const c of r.contacts){
      assert(!contacts.has(c.token)&&c.permission==='reader-only'&&c.origin===id);
      contacts.set(c.token,c);
    }
  }
  assert.deepEqual([...rooms.keys()].sort(),Object.keys(head.rooms).sort());
  assert.deepEqual(Object.keys(g.endpoints).sort(),Object.keys(inventory.endpoints).sort());
  for(const [token,e] of Object.entries(g.endpoints)){
    const back=g.endpoints[e.reverse],route=inventory.routes[e.route],source=inventory.endpoints[token];
    const same=v=>['origin','destination','route','reverse'].every(k=>e[k]===v[k]);
    assert(same(source)&&back.origin===e.destination&&back.destination===e.origin&&back.route===e.route);
    assert(route.edge===e.source&&route.mode===e.mode&&eq(sort(route.ends),sort([token,e.reverse])),'control identity');
    if(route.control!=null){
      assert(typeof route.control==='string'&&route.control.length&&typeof e.reference==='string');
      controls++;
    }
    const c=contacts.get(token),b=contacts.get(e.reverse);
    if(c)assert(same(c)&&eq(e.at,c.at)&&c.mode===e.mode&&eq(e.reference,c.reference),'registered transfer');
    else assert(!rooms.has(e.origin)&&e.status==='named');
    if(e.status==='measured')assert(c&&b&&eq(e.landing,b.at),'unpaired transfer');
    const from=c&&e.at?endpoint(rooms.get(e.origin),c,e):null;
    const to=b&&e.landing?endpoint(rooms.get(e.destination),b,back):null;
    const seam=classify(from,to,e);
    cases.push({token,reverse:e.reverse,origin:e.origin,destination:e.destination,mode:e.mode,from,to,seam,
      face:seam==='matched'?token<e.reverse?'primary':'reverse':null,
      at:e.at,landing:e.landing,control:route.control,requires:e.pair,alternatives:e.alternatives,occupied:e.occupied});
  }
  assert([...contacts.keys()].every(k=>g.endpoints[k]));
  for(const test of g.occupancy){
    assert(g.endpoints[test.token]&&typeof test.accepted==='boolean');
  }
  const stats={head:head.head,survey:G.full,grids:Object.keys(g.floors).length,places:count(Object.values(g.places),'status'),
    scenes:rooms.size,placements,anonymous,samples,walkable,controls,contacts:contacts.size,directions:cases.length,
    seams:count(cases,'seam'),variants:count(cases,'mode'),arrivals:count(cases,'requires'),
    overlaps:overlaps.length,loops:loops(cases,rooms),maxError,priorOccupancy:count(g.occupancy,'accepted')};
  assert.equal(head.head,C.current().head,'catalog updated during inventory');
  return {stats,cases,rooms,overlaps};
}
module.exports={audit,endpoint};
