// Assemble reviewed place and route identifiers into optional, portable room
// layouts. Nothing in this module claims scale. Combat stays on its independently
// calibrated Square map. Use explicit placements to override scenic defaults.
'use strict';
const {Area:A}=require('./game-runtime.cjs');
const {compose}=require('./regions.cjs');
const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];
const dir=[[0,-1],[1,0],[0,1],[-1,0]];
function compile(area,layout){
  A.read(A.canonical(area));
  A.valid(Array.isArray(layout)&&layout.length===area.places.length,'Incomplete staging');
  const {digest,...body}=A.copy(area);
  body.rooms=[];
  for(const spec of layout){
    A.keys(spec,'place region level','rows seats exits furnishings width height');
    const {place,region,level}=spec;
    const w=spec.width??spec.rows?.[0]?.length??5,h=spec.height??spec.rows?.length??5;
    A.valid(A.integer(w,3,16)&&A.integer(h,3,16),'Unsupported extent');
    const rows=spec.rows??Array(h).fill('.'.repeat(w));
    A.valid(Array.isArray(rows)&&rows.length===h&&rows.every(r=>r.length===w),'Extent conflict');
    const open=([x,y])=>rows[y]?.[x]==='.';
    const spots=rows.flatMap((r,y)=>Array.from(r,(_,x)=>[x,y])).filter(open);
    const score=([x,y])=>Math.abs(x-(w-1)*.5)+Math.abs(y-(h-1)*.5);
    const seats=spec.seats??spots.sort((a,b)=>score(a)-score(b)).slice(0,2);
    const furnishings=spec.furnishings??[];
    const exits=spec.exits??[];
    if(!spec.exits){
      // Reserve opposing walls first, then fill the perimeter. An arriving
      // party can always occupy a vacant neighboring tile as well.
      const candidates=[];
      for(const [dx,dy] of dir)for(const from of spots){
        const via=[from[0]+dx,from[1]+dy];
        if(via[0]<0||via[0]>=w||via[1]<0||via[1]>=h)candidates.push({from,via});
      }
      for(const edge of area.routes.filter(e=>[e.from,e.to].includes(place))){
        const available=candidates.filter(p=>exits.every(e=>!same(p.via,e.via)));
        const partial=p=>seats.some(s=>same(s,p.from))?-20:0;
        const rank=p=>partial(p)+(exits.length?Math.min(...exits.map(e=>
          Math.hypot(e.via[0]-p.via[0],e.via[1]-p.via[1]))):-score(p.from));
        const position=available.sort((a,b)=>rank(b)-rank(a))[0];
        A.valid(position,'No free route socket');
        exits.push({route:edge.id,...position});
      }
    }
    body.rooms.push({place,region,level,rows,seats,exits,furnishings});
  }
  body.rooms.sort((a,b)=>a.place<b.place?-1:1);
  return A.read(A.pack(body));
}
function anchors(area){
  A.valid(area.rooms,'A modeled area is required.');
  const places=area.rooms.map(x=>({id:x.place,region:x.region,level:x.level,at:x.seats[0],party:x.seats,
    floor:x.region+'.'+x.level}));
  const end=(place,id)=>{
    const {from,via}=area.rooms.find(x=>x.place===place).exits.find(x=>x.route===id);
    return {place,from,via};
  };
  const routes=area.routes.map(x=>({id:x.id,from:x.from,to:x.to,
    source:end(x.from,x.id),destination:end(x.to,x.id),reversible:x.back!==null}));
  return {format:'andnd.anchors.1',revision:area.revision,entry:area.entry,digest:area.digest,places,routes};
}
// Compose ordinary source packages first, then assign world-scoped stable
// identifiers. Never silently strip a modeled layout or an authored clock.
function regional(spec,inputs,layouts,journey){
  for(const doc of Object.values(inputs)){
    const a=A.read(doc);A.valid(!a.rooms&&!a.journey,'Compose canonical inputs before staging.');
  }
  const raw=compose(spec,inputs),{digest,...body}=A.read(raw);
  if(journey){
    A.valid(!body.journey,'Conflicting journey definitions');
    body.journey=journey;
  }
  const layout=Object.keys(inputs).sort().flatMap(region=>layouts[region].map(x=>{
    const place=region+'.'+x.place;
    return {...x,place,region};
  }));
  return compile(A.read(A.pack(body)),layout);
}
module.exports={compile,anchors,regional};
