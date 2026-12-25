// #27 W3. Public controls only, with all state in memory. Exercise the real
// geometry, projection, room dispatcher and rules from the frozen 0.26 APK.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const sha=x=>require('node:crypto').createHash('sha256').update(x).digest('hex');
const read=name=>fs.readFileSync(require.resolve('../'+name)),at=([q,r])=>({q,r});
const apk=read('ANDND-0.26.apk');
assert.equal(sha(apk),'89b43ca76036c9a88e37385fd3104676c7d985c11623ef071b64be13383e19c4');
const asset='assets/ANDND-Play.html',index=apk.indexOf(asset)-30;
assert.equal(apk.readUInt32LE(index),0x04034b50);assert.equal(apk.readUInt16LE(index+8),8);
const offset=index+30+asset.length+apk.readUInt16LE(index+28);
const html=require('node:zlib').inflateRawSync(apk.subarray(offset,offset+apk.readUInt32LE(index+18)),
 {maxOutputLength:16*1024*1024});
assert.equal(sha(html),'5096605e66acb595e551941991614bcc540e8a0444eddae27cfbf3222ec65d88');
const parts=html.toString().split('\n;\n');
// In-memory DOM, timers and board mount stub. Atlas's real equivalent(), cross()
// and path completion run synchronously. No browser, GPU or installed app.
let listener;
const node=()=>({isConnected:true,style:{},append(){},remove(){},querySelector:node,
 addEventListener(){},removeEventListener(){},scrollIntoView(){}});
const doc={...node(),createElement:node,activeElement:null};
const section={prepend(){},closest:()=>({...node(),contains:()=>false,
 addEventListener(type,fn){assert.equal(type,'click');listener=fn}})};
const code=[1,2,5,6,10,11,12,17,18,20,21,32,33,34,35,36,37,39,40,43].map(j=>parts[j]).join('\n;\n');
const {A,P,S,draw,Lens,Atlas}=vm.runInThisContext(
 '((document,window,Board3D,setTimeout,clearTimeout)=>{const module=undefined;\n'+code+
 '\n;return {A:Area,P:AreaPlay,S:Square,draw:SquareSurface,Lens,Atlas}})')
 (doc,node(),{mount(){},unmount(){}},fn=>fn(),()=>{});
const count={picks:0,labels:0,cells:0,rays:0,hidden:0,swaps:0},kinds=new Set();
const checksum=sf=>[1,-1].map(c=>{
 const mesh=sf.geometry([],{c});
 assert(mesh.length>0&&mesh.length%21===0&&mesh.every(Number.isFinite));
 return sha(mesh);
});
// Sample the emitted vertices belonging to each individual prop. Match both
// completed buffers to uninstrumented shipped geometry on every such check.
const instrumented=parts[32].replace('if(furnishing){','if(furnishing){const begin=vertices.length;')
 .replace('return;\n     }\n     if(c.terrain', 'observe(furnishing,x,y,vertices.slice(begin));return;\n     }\n     if(c.terrain');
const probe=vm.runInThisContext('((observe)=>{const TAU=Math.PI*2;\n'+parts[20]+'\n;'+instrumented+
 '\n;return SquareSurface})')((prop,x,y,vertices)=>{
 assert(vertices.length>=21&&vertices.length%21===0);kinds.add(prop.kind);
 for(let i=0;i<vertices.length;i+=7){
   assert(Math.abs(vertices[i]-x)<=.590001&&Math.abs(vertices[i+1]-y)<=.590001,prop.kind);
   assert(vertices[i+2]>=0&&(prop.kind!=='rug'||vertices[i+2]<=.06));
 }
});
function geometry(v){
 const g=v.grid;
 return g.cells.map(c=>[g.walkable(c),g.neighbors(c),g.cells.map(t=>g.sight(v,c,t))]);
}
function unchanged(before,after){
 assert.deepEqual(geometry(before),geometry(after));count.cells+=after.grid.cells.length;
 count.rays+=after.grid.cells.length**2;
}
function camera(sf,w,h,heading){
 // Match the unanchored board fit and the center of each accessible opening.
 const cam=Object.assign(new Lens(),{board:true,pitch:.94,angle:-.16+heading*Math.PI/4});
 cam.fit(w,h);cam.ox=cam.oy=0;cam.scale=1;
 const pts=sf.grid.cells.flatMap(c=>sf.corners(sf.xy(c)).map(p=>cam.xy(p)));
 pts.push(...sf.bounds.map(p=>cam.xy(p,p.z||0)));
 const xs=pts.map(p=>p.x),ys=pts.map(p=>p.y);
 const l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...ys)-.33,b=Math.max(...ys)+.09;
 cam.scale=Math.min((w-8)/(r-l),(h-10)/(b-t));
 cam.ox=w*.5-(r+l)*cam.scale*.5;cam.oy=h*.5-(b+t)*cam.scale*.5;
 return cam;
}
function exercise(sf,link,queue,label){
 const t=sf.targets.find(x=>x.id===link.id),p=sf.xy(at(link.via));
 assert(t&&t.label===link.label&&p.x===t.x&&p.y===t.y);
 assert(!sf.grid.walkable(at(link.via))&&sf.grid.walkable(at(link.from)));
 label(t);assert.deepEqual(queue.splice(0),[link.id]);count.labels++;
 for(const [w,h] of [[360,344],[640,250]])for(let k=0;k<8;k++){
   const cam=camera(sf,w,h,k),p=cam.xy(t,t.height*.5);
   assert(p.x>=0&&p.x<w&&p.y>=0&&p.y<h);
   assert(sf.pick(cam,p.x,p.y));
   assert.deepEqual(queue.splice(0),[link.id],sf.grid.id+'/'+link.id+' heading '+k);
   count.picks++;
 }
}
function landing(grid,positions,from){
 assert.deepEqual(positions.hero,at(from));assert.notDeepEqual(positions.hero,positions.ally);
 assert(grid.walkable(positions.hero)&&grid.walkable(positions.ally));
 assert(grid.neighbors(positions.hero).some(p=>p.q===positions.ally.q&&p.r===positions.ally.r));
}
console.log('Frozen 0.26 HTML SHA-256',sha(html));

// Keep all authoring identical except for the ID used to select the registered
// shell. The writer replays each real encounter history under both map IDs.
const stages=require('./lockhouse-geometry-state.cjs');
// Bind the shipped tactical label and model dispatcher functions in isolation.
const handlers=parts[32].slice(parts[32].indexOf('function activate(id){'),parts[32].indexOf('function tile(cell,u){'));
const bind=vm.runInThisContext('((s,send)=>{const layer=null;'+handlers+';return {click,activate}})');
function controls(m,s,v,hits){
 const {click,activate}=bind(s,c=>{assert.equal(c.kind,'passage');hits.push(c.id)});
 const label=t=>click({target:{closest:()=>({dataset:{sq:'go-'+t.id}})},stopPropagation(){}});
 return {sf:draw(m,s,v,activate),label};
}
function tactical(map,s){
 const m=S.map(map),v=S.view(m,s),hits=[],{sf,label}=controls(m,s,v,hits);
 const destinations=[];
 for(const link of v.links){
   exercise(sf,link,hits,label);
   let next=S.step(map,s,{kind:'passage',id:link.id});
   if(next.walk)next=S.step(map,next,{kind:'finish'});
   assert.equal(next.floor,link.to);
   const g=m.get(next.floor);
   landing(g,next.positions,g.links.find(x=>x.id===link.back).from);
   destinations.push([next.floor,next.positions,next.arrivals,next.doors]);
 }
 return {v,mesh:checksum(sf),destinations};
}
for(const floor of ['quay','works','loft']){
 const plain=tactical({...stages.doc,id:'plain'},{...stages[floor],map:'plain'});
 const fitted=tactical(stages.doc,stages[floor]);
 assert.notDeepEqual(plain.mesh,fitted.mesh);
 assert.deepEqual(plain.destinations,fitted.destinations);
 unchanged(plain.v,fitted.v);
}
console.log('PASS Floodgate · generic vs fitted shell on three calibrated floors, four passage directions, adjacent two-person landings.');
const beacon=JSON.parse(read('campaign/square.json'));
const [gate,concealed]=beacon.floors[0].links;
gate.locked=true;concealed.hidden=true;
const board=S.map(beacon),fresh=S.create(beacon,7,'wizard'),visible=S.view(board,fresh);
const hits=[],{sf:locked,label}=controls(board,fresh,visible,hits);
assert.deepEqual(locked.targets.map(x=>x.id),[gate.id]);assert(locked.targets[0].locked);
exercise(locked,gate,hits,label);
assert.throws(()=>S.step(beacon,fresh,{kind:'passage',id:gate.id}),/locked/);
assert.throws(()=>S.step(beacon,fresh,{kind:'passage',id:concealed.id}),/No passage/);
const blind=structuredClone(beacon);
blind.floors.pop();blind.floors[0].links.pop();
const stripped=S.map(blind),plain=S.create(blind,7,'wizard');
assert.deepEqual(checksum(locked),checksum(draw(stripped,plain,S.view(stripped,plain),()=>{})));
const shown=draw(board,fresh,{...visible,links:[gate,{...concealed,hidden:false}]},()=>{});
assert.notDeepEqual(checksum(locked),checksum(shown));
for(let k=0;k<8;k++){
 const cam=camera(shown,360,344,k),t=shown.targets[1],p=cam.xy(t,t.height*.5);
 assert.equal(locked.pick(cam,p.x,p.y),false);
}
assert.deepEqual(hits,[]);
console.log('PASS Beacon · locked target refuses movement. Concealed stair absent from rendering, picking and legal commands.');

function swapped(area,place,objects){
 const copy=structuredClone(area);delete copy.digest;
 copy.rooms.find(r=>r.place===place).furnishings=objects;
 return A.read(A.pack(copy));
}
// These staged public states cover both sides of every doorway, including
// one-way and gated links. They are geometry probes, never campaign saves.
function roomRun(area,place){
 const room=area.rooms.find(r=>r.place===place);
 const s=P.create(area,{play:'architecture',seed:1});
 s.at={hero:place,ally:place};s.grouped=true;
 s.positions={hero:at(room.seats[0]),ally:at(room.seats[1])};
 const before=P.scene(area,s),shell={floor:place,doors:[]};
 const hidden=draw(null,shell,before,()=>{});
 assert.deepEqual(hidden.targets.map(x=>x.label),before.links.map(x=>x.label));
 const usable=area.routes.filter(r=>r.from===place||r.to===place&&r.back);
 const expected=usable.filter(r=>!r.needs?.length&&!area.journey?.legs.find(l=>l.route===r.id)?.fare);
 assert.deepEqual(before.links.map(x=>P.options(area,s)[x.id].id).sort(),expected.map(x=>x.id).sort());
 s.known.hero=area.facts.map(f=>f.id);
 for(const leg of area.journey?.legs||[])if(leg.fare)s.owners[leg.fare]='hero';
 const v=P.scene(area,s),options=P.options(area,s);
 assert.equal(v.grid.measurement,null);
 assert.deepEqual(v.links.map(l=>options[l.id].id).sort(),usable.map(r=>r.id).sort());
 const queue=[];
 Atlas.mount(section,area,s,n=>queue.push(n),()=>assert.fail('Wrong dispatcher'));
 const sf=Atlas.current.surface,mesh=checksum(sf);
 assert.equal(sf.targets.length,v.links.length);
 assert.deepEqual(checksum(probe(null,shell,v,()=>{})),mesh);
 if(v.links.length>before.links.length){
   assert.notDeepEqual(mesh,checksum(hidden));
   const links=v.links.filter(l=>expected.some(r=>r.id===options[l.id].id));
   assert.deepEqual(checksum(draw(null,shell,{...v,links},()=>{})),checksum(hidden));
   count.hidden+=v.links.length-before.links.length;
 }
 const destinations=[];
 for(const l of v.links){
   const action=options[l.id];
   assert.equal(action.label,l.label);
   exercise(sf,l,queue,t=>{
     const index=options.findIndex(o=>o.label===t.label&&o.verb==='go');
     listener({target:{closest:()=>({dataset:{area:'choice-'+index}})},preventDefault(){},stopImmediatePropagation(){}});
   });
   const go=(state,command)=>P.step(area,state,P.request(area,state,command));
   let next=go(s,{verb:'go',id:action.id});
   const confirm=next.pending?.label;
   if(next.pending)next=go(next,{verb:'confirm'});
   for(let i=0;i<8&&next.trip;i++)next=go(next,{verb:'resume',id:action.id});
   assert(!next.trip&&!next.pending);
   const r=area.routes.find(r=>r.id===action.id),to=r.from===place?r.to:r.from;
   assert.deepEqual(next.at,{hero:to,ally:to});
   const destination=area.rooms.find(x=>x.place===to);
   landing(P.scene(area,next).grid,next.positions,destination.exits.find(e=>e.route===action.id).from);
   destinations.push([l.label,confirm,action.id,next.at,next.positions,next.owners,next.elapsed]);
 }
 Atlas.unmount();
 return {v,mesh,destinations};
}
const expectedKinds=['shelf','bed','desk','hearth','table','column','bench','rug'];
for(const file of ['Post-Road-Watch','High-Water']){
 const area=A.read(read('examples/'+file+'.andnd').toString());
 for(const room of area.rooms){
   const bare=roomRun(swapped(area,room.place,[]),room.place);
   const variants=room.furnishings.length?[area]:[];
   if(room.place==='north.start'){
     for(const kind of expectedKinds)variants.push(swapped(area,room.place,[{kind,at:kind==='rug'?[2,2]:[0,0]}]));
     const invalid=(kind,at)=>assert.throws(()=>swapped(area,room.place,[{kind,at}]),/Blocked scenery/);
     invalid('rug',[0,0]);invalid('shelf',room.exits[0].from);
   }
   for(const variant of variants){
     const fitted=roomRun(variant,room.place);
     assert.notDeepEqual(fitted.mesh,bare.mesh);
     assert.deepEqual(fitted.destinations,bare.destinations);
     unchanged(bare.v,fitted.v);count.swaps++;
   }
 }
}
assert.deepEqual([...kinds].sort(),expectedKinds.sort());assert(count.hidden>0);
console.log('PASS Public rooms · six scenes, nine route directions,',count.swaps,'substitutions. All eight prop meshes inside their tiles. Solid landing and blocked rug rejected.');
console.log('PASS',count.picks,'projected model centers at 8 headings × 2 viewports and',count.labels,'label activations. Door destinations, gates and arrival costs agree.');
console.log('PASS',count.cells,'cell comparisons and',count.rays,'ordered sight / cover comparisons including occupied and blocked squares. Scenic rooms remain uncalibrated.');
