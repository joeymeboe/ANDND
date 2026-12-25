'use strict';
// OFFLINE AUTHORING ONLY. The caller supplies validated references. Never
// put these IDs, masks, dimensions or action keys into a client view.
const {isDeepStrictEqual:equal}=require('node:util');
const check=(ok,message)=>{if(!ok)throw new Error(message)};
const sig=a=>a.join(',');
const inside=(p,t)=>p.cells.some(c=>equal(c.at,t)&&!c.solid);
const cmp=(a,b)=>a[1]-b[1]||a[0]-b[0];
const edges=[[0,-1],[1,0],[0,1],[-1,0]];
const corners=[[-1,-1],[1,-1],[1,1],[-1,1]];
const step=10;
const side=(p,n)=>edges.findIndex(([x,y])=>p[0]+step*x===n[0]&&p[1]+step*y===n[1]);

function reference(cells){
  check(cells.length>0,'No sample frame');
  const layer=cells[0].at[0],west=Math.max(...cells.map(c=>c.at[2])),north=Math.min(...cells.map(c=>c.at[1]));
  const origin=[layer,north,west];
  const east=Math.min(...cells.map(c=>c.at[2])),south=Math.max(...cells.map(c=>c.at[1]));
  const bounds=[north,east,south-north+1,west-east+1];
  function xy(at){
    check(at.length===3&&at[0]===layer&&at.every(Number.isSafeInteger),'Wrong grid');
    return [step*(west-at[2]) + 5,step*(at[1]-north) + 5];
  }
  return {origin,bounds,xy};
}
function segment(center,index){
  return [index,(index+1)%4].map(n=>corners[n].map((v,i)=>center[i]+v*5));
}
// Require an independent survey mask. A set of centers, even a complete
// rectangle of them, cannot be passed as evidence of the perimeter.
function outline(place,p,scene){
  const {xy}=reference(p.cells),source=scene.places.get(place);
  if(!source)return null;
  check(source.layer===p.layer&&source.all.length===p.cells.length,'Mask mismatch');
  const mask=new Set(p.cells.map(c=>sig(c.at)));
  check(mask.size===p.cells.length&&source.all.every(at=>mask.has(sig(at))),'Survey mismatch');
  const points=[],solids=[],internal=[],boundary=[];
  for(const c of p.cells){
    const q=scene.get(c.at),at=xy(c.at);
    check(q?.place===place&&q.solid===c.solid&&equal(q.center,c.center),'Registration mismatch');
    points.push(at);
    if(c.solid)solids.push(at);
  }
  const seen=new Set(points.map(sig)),width=Math.max(...points.map(p=>p[0]))+5,
    depth=Math.max(...points.map(p=>p[1]))+5;
  for(const p of points.sort(cmp))for(const [i,[dx,dy]] of edges.entries()){
    if(!seen.has(sig([p[0]+dx*step,p[1]+dy*step])))boundary.push(segment(p,i));
  }
  for(const [q,n] of p.barriers){
    const a=xy([p.layer,...q]),b=xy([p.layer,...n]),i=side(a,b);
    check(i>=0&&seen.has(sig(a))&&seen.has(sig(b)),'Unknown partition');
    internal.push(segment(a,i));
  }
  // Edges are oriented clockwise in screen axes. Trace complete loops and
  // check signed area. Preserve concavities and do not bridge across gaps.
  const next=new Map(boundary.map(([a,b])=>[sig(a),b]));
  check(next.size===boundary.length,'Ambiguous perimeter');
  const loops=[];let area=0;
  for(const [start] of boundary){
    if(!next.has(sig(start)))continue;
    const loop=[];let a=start;
    do{
      const b=next.get(sig(a));check(b,'Unclosed perimeter');
      loop.push(a);next.delete(sig(a));area+=a[0]*b[1]-a[1]*b[0];a=b;
    }while(!equal(a,start));
    loops.push(loop);
  }
  check(!next.size&&area===200*points.length,'Area mismatch');
  return {basis:'reviewed-mask',width,depth,loops,internal,solids:solids.sort(cmp)};
}
function validateFloor(floor){
  check(floor.fit.north==='left'&&floor.fit.feet===5&&floor.windows.length,'Unregistered floor');
  let covered=0;
  for(const w of floor.windows){
    check(w.north==='left'&&w.feet===5&&w.residual>=0&&w.residual<=Math.min(3,w.tolerance)&&
      equal(w.pixelSize,floor.fit.pixelSize)&&w.pixelSize.every(v=>v>0)&&
      w.origin[0]===floor.fit.origin[0]&&
      Math.abs(w.origin[1]-floor.fit.origin[1]-covered*w.pixelSize[1])<1e-6,'Window mismatch');
    covered+=w.extent[1];
  }
}
function framePoint(floor,cell){
  const at=cell.at.slice(1),f=floor.fit;
  check(floor.layer===cell.at[0]&&at.every((v,i)=>v>=0&&v<f.extent[i]&&
    Math.abs(cell.center[i]-f.origin[i]-(v+.5)*f.pixelSize[i])<1e-6),'Invalid frame sample');
  const window=floor.windows.findIndex(w=>cell.center.every((x,i)=>x>=w.origin[i]&&
    x<w.origin[i]+w.extent[i]*w.pixelSize[i]));
  check(window>=0,'Sample outside windows');
  return window;
}
function contact(e,source,passage){
  if(e.status==='named')return {kind:'named',edge:null};
  const a=e.at,b=e.landing;
  check(a&&b&&e.status==='measured','Unclassified transfer');
  if(a[0]!==b[0])return {kind:'transfer',edge:null};
  const p=source.xy(a),index=side(p,source.xy(b));
  if(index<0)return {kind:'offset',edge:null};
  const edge=segment(p,index);
  const result={kind:'cardinal',edge,normal:edges[(index+2)%4]};
  if(passage){
    // A reviewed aperture is only a drawing reference. Its continuous
    // width and shift are retained at native precision for the solver.
    const {width,shift=0}=passage;
    if(width!=null){
      check(Number.isFinite(width)&&width>.1&&width+2*Math.abs(shift)<=1.00000001,'Invalid aperture');
      const [dx,dy]=edges[index];
      const center=[p[0]+5*dx-(dy?step*shift:0),p[1]+5*dy+(dx?step*shift:0)];
      result.aperture={center,span:step*width,authority:'illustrative'};
    }
  }
  return result;
}
function register({geometry:g,inventory:i,rules:r,scene,controls,fittings,proximity}){
  const entries=Object.entries(g.places),rooms=Object.create(null),seen=new Set();
  check(g.edition===i.edition&&g.edition===r.edition&&g.revision===i.revision&&g.revision===r.revision&&
    g.authority==='authoring-only'&&!g.permissions.length,'Edition mismatch');
  check(equal(new Set(Object.keys(g.places)),new Set(Object.keys(i.places)))&&
    equal(new Set(Object.keys(r.rooms)),new Set(Object.keys(i.places))),'Place mismatch');
  check(equal(new Set(Object.keys(g.endpoints)),new Set(Object.keys(i.endpoints))),'Direction mismatch');
  const floors=Object.values(g.floors);
  for(const f of floors)validateFloor(f);
  const maps=Object.entries(r.reviewed).filter(([,v])=>v.kind==='map');
  check(maps.length===1,'Ambiguous map review');
  const [mapRecord,map]=maps[0];
  for(const [id,p] of entries){
    const src=i.places[id],record=i.records[p.source],room=r.rooms[id];
    check(p.source===src.place&&room.reference===p.source&&record?.source===src.review&&
      r.reviewed[p.source]?.local===id&&src.traversable===room.visitable&&
      !src.permissions.length&&!p.permissions.length,'Place citation mismatch');
    const references=[p.source];
    const actions=room.rules.map(k=>{
      const a=r.actions[k];
      check(a&&a.at===id&&i.records[a.source]&&r.reviewed[a.source]&&!seen.has(k),'Action mismatch');
      seen.add(k);references.push(a.source);
      return {key:k,op:a.op,visual:a.visual,ref:a.source};
    });
    const measured=p.status==='measured',floor=g.floors[p.floor];
    check(measured?!!p.cells.length:!p.cells.length&&
      (p.status==='named'&&src.role==='threshold'||p.status==='excluded'&&src.role==='index'),'Invalid place state');
    const source=measured?reference(p.cells):null;
    const trace=measured?outline(id,p,scene):null;
    const samples=p.cells.map(c=>({at:c.at,point:source.xy(c.at),pixel:c.center,
      window:framePoint(floor,c),solid:c.solid,neighbors:c.neighbors}));
    const contacts=[];
    for(const [token,e] of Object.entries(g.endpoints)){
      if(e.origin!==id)continue;
      const original=i.endpoints[token],back=g.endpoints[e.reverse],route=i.routes[e.route];
      check(back?.reverse===token&&back.origin===e.destination&&back.destination===id&&
        equal(e.at,back.landing)&&equal(e.landing,back.at)&&original.origin===id&&
        original.destination===e.destination&&original.route===e.route&&original.reverse===e.reverse&&
        !e.permissions.length&&(!e.at||inside(p,e.at))&&
        (!e.landing||inside(g.places[e.destination],e.landing)),'Unpaired contact');
      let aperture=null;
      if(Object.hasOwn(controls,token)){
        const which=controls[token];
        aperture=scene.input.connections.find(x=>x.route===route.control);
        check(aperture&&which.reverse===e.reverse&&
          (equal(aperture.from,e.at)&&equal(aperture.to,e.landing)||
           equal(aperture.to,e.at)&&equal(aperture.from,e.landing)),'Stale door control');
      }
      const measure=contact(e,source,aperture);
      if(trace&&measure.edge)check(trace.loops.some(loop=>loop.some((q,j)=>equal(q,measure.edge[0])&&
        equal(loop[(j+1)%loop.length],measure.edge[1]))),'Contact outside traced perimeter');
      contacts.push({token,reverse:e.reverse,route:e.route,at:e.at,point:e.at?source.xy(e.at):null,
        reference:e.reference,origin:id,destination:e.destination,mode:e.mode,measure,
        permission:'reader-only'});
    }
    const citations=[...new Set(references.flatMap(k=>i.records[k].citations))];
    check(citations.length&&citations.every(k=>i.pages[k]),'Missing citation');
    rooms[id]={id,status:p.status,role:src.role,reference:p.source,alias:src.aliasOf,
      citations,description:{source:record.source,adaptation:id,legacy:Object.keys(room.legacy),
        absent:Object.keys(room.absent)},actions,contacts,
      illustration:{mapRecord,printKey:map.conditions.keys[src.code]??null,frame:p.frame,identity:p.identity,model:p.model?.pin??null,marks:p.marks,control:p.control??null},
      registration:measured?{layer:p.layer,floor:p.floor,origin:source.origin,bounds:source.bounds}:null,
      samples,outline:trace,hold:measured&&!trace?'centers-only':measured?null:p.status,
      fittings:{interfaces:fittings.walls.filter(w=>[w.a,w.b].includes(id)).map(w=>w.id),
        lift:Object.hasOwn(fittings.lift,id),heat:Object.hasOwn(fittings.heat,id)},
      proximity:Object.keys(proximity.records).filter(k=>proximity.records[k].places.includes(id))};
  }
  check(seen.size===Object.keys(r.actions).length,'Unassigned action');
  return {version:1,authority:'authoring-only',units:'half-foot',step,axes:['east','south','up'],
    revision:g.revision,edition:g.edition,floors:g.floors,pages:i.pages,rooms,permissions:[]};
}
module.exports=Object.freeze({register,outline,reference,contact});
