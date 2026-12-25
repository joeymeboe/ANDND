// Topology and movement on public, explicitly surveyed examples only.
// Exercise both versions of the existing square adapter. No app build.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const a=require('node:assert/strict'),{tower}=require('./square-handoff.cjs');
const {bind,tag}=require('../campaign/room-terrain37.cjs');
const {Square}=require('../campaign/game-runtime.cjs');
const source=fs.readFileSync(path.join(__dirname,'../game/square-map.js'),'utf8');
const sm=vm.compileFunction(source+'\nreturn SquareMap;')();
const actor=(q,r,id='hero',more={})=>({id,hp:10,cls:'wizard',q,r,...more});
const board=(hero,...units)=>({units:Object.fromEntries([hero,...units].map(u=>[u.id,u]))});
const point=(q,r)=>({q,r});
function inputs(rows,first=[0,0],feet=5,heights=rows.map(r=>Array(r.length).fill(0))){
 const w=rows[0].length,h=rows.length,m=feet/5;
 const source=tag([w,h,first,feet]),survey=tag([rows,heights]);
 function parts(n){
   const out=[];
   for(let offset=0;offset<n;){
     const remaining=n-offset;
     const size=remaining<=16?remaining:Math.min(16,remaining-3-(remaining%2===0?1:0));
     out.push([offset,size]);offset+=size;
   }
   return out;
 }
 const windows=[],points=new Map(),comparisons=[];
 for(const [q,dx] of parts(w))for(const [r,dy] of parts(h)){
   const i=windows.length;
   windows.push({first:[q+first[0],r+first[1]],extent:[dx,dy],section:0});
   for(let v=0;v<dy;v++)for(let u=0;u<dx;u++)points.set([q+u,r+v].join(),[i,u,v]);
 }
 for(let q=0;q<w;q++)for(let r=0;r<h;r++){
   const p=points.get([q,r].join());
   for(const k of [[q+1,r],[q,r+1]]){
     const z=points.get(k.join());if(z&&z[0]!==p[0])comparisons.push([...p,...z]);
   }
 }
 const frame={level:'parent',north:'up',extent:[w/m,h/m],feet,tolerance:3,residual:0};
 const sections=[{frame,cut:[first[0]/m,(first[0]+w)/m,first[1]/m,(first[1]+h)/m]}];
 return {first,rows,source,survey,heights,floor:'deck0',register:{windows,sections,comparisons,permissions:[],seams:[],surveyed:false}};
}
const single=board(actor(12,7)),focus=(api,b,q,r)=>api.preview(b,'hero',api.address(point(q,r)));
const rows=Array.from({length:17},(_,r)=>{
 const row=Array(17).fill('.');
 if(r===7){row[14]='~';row[13]='.'}
 if(r===8||r===6)row.fill('#');
 if(r===9)row[14]='l';
 if(r===10)row[14]='f';
 if(r===11)row[14]='#';
 return row.join('');
});
const reference=inputs(rows,[7,11]);
const flat=sm.scene({place:'deck0',rows},7);
const api=bind('editor',reference,flat,tag(reference));
a.equal(api.windows,4);a.equal(api.sides,34);
const pairs=new Set();
for(const cell of flat.cells){
 const id=api.address(cell);a.deepEqual(api.restore(JSON.parse(JSON.stringify(id))),point(cell.q,cell.r));
 pairs.add(JSON.stringify(id));
}
a.equal(pairs.size,289);
const first=focus(api,single,16,7);
a.deepEqual(first.steps.map(s=>s.feet),[0,5,15,20,25]);a.equal(first.changes,1);
const prev=JSON.stringify(single);
for(const c of first.steps){
 const {q,r}=api.restore(structuredClone(c.point));
 const next=focus(api,board(actor(q,r)),16,7);
 a.equal(c.feet+(next?.feet??0),first.feet);
}
a.equal(JSON.stringify(single),prev);
a.equal(focus(api,board(actor(16,7)),12,7).feet,25);
a.equal(focus(api,board(actor(14,7)),13,7).feet,5);
a.equal(focus(api,board(actor(13,7)),14,7).feet,10);
a.equal(focus(api,board(actor(13,7,'hero',{prone:true})),14,7).feet,15);
const ally=actor(14,7,'ally'),opponent=actor(14,7,'other',{cls:'wolf'});
a.equal(focus(api,board(actor(13,7),ally),14,7),null);
a.equal(focus(api,board(actor(13,7),ally),15,7).feet,15);
a.equal(focus(api,board(actor(13,7),opponent),15,7),null);
a.equal(focus(api,board(actor(13,7),{...ally,stationary:true}),15,7),null);
const probe=(q,r,x,y)=>api.inspect(api.address(point(q,r)),api.address(point(x,y)));
a.equal(probe(13,9,15,9).cover,2);a.equal(probe(13,10,15,10).cover,5);
a.equal(probe(13,11,15,11).visible,false);
a.equal(probe(13,11,14,12).adjacent,false);
a.equal(probe(13,13,14,14).adjacent,true);
const junction=focus(api,board(actor(13,13)),14,14);
a.equal(junction.changes,1);a.equal(junction.feet,5);
const coarse=inputs(Array(4).fill('.'.repeat(18)),[4,2],10);
const half=bind('editor',coarse,sm.scene({place:'deck0',rows:coarse.rows},8),tag(coarse));
const walk=focus(half,board(actor(12,0)),17,0);
a.equal(half.sides,4);a.equal(walk.feet,25);a.equal(walk.changes,1);
const doc=tower(2),room=doc.floors[0];
room.heights=room.rows.map(r=>Array(r.length).fill(0));
room.heights[0][1]=10;
const ramp=inputs(room.rows,[0,0],5,room.heights),grid=Square.map(doc).get(room.id);
const high=bind('editor',ramp,grid,tag(ramp));
a.equal(focus(high,board(actor(0,0)),1,0),null);
a.equal(focus(high,board(actor(0,0,'hero',{fly:true})),1,0).feet,10);
a.equal(high.inspect(high.address(point(0,0)),high.address(point(2,0))).visible,false);
let rejected=0;
const deny=fn=>{a.throws(fn);rejected++};
deny(()=>api.restore(half.address(point(0,0))));
deny(()=>bind('play',reference,flat,tag(reference)));
deny(()=>bind('editor',reference,flat,'0'.repeat(64)));
for(const mutate of [
 x=>x.register.comparisons.pop(),x=>x.register.comparisons.push(x.register.comparisons[0]),
 x=>x.register.comparisons[0][4]+=2,x=>x.register.windows[1].first=x.register.windows[0].first,
 x=>x.register.windows[1].extent[0]--,x=>x.register.sections[0].frame.feet=50,
 x=>x.register.sections[0].frame.tolerance=4,x=>x.register.sections[0].frame.residual='0',
 x=>x.first[0]++,x=>x.heights[0][0]=5,x=>x.rows[8]='.'.repeat(17),
 x=>x.register.permissions.push('move'),x=>x.register.seams.push({}),x=>x.floor='other']){
 const altered=structuredClone(reference);mutate(altered);
 deny(()=>bind('editor',altered,flat,tag(altered)));
}
const start=api.address(point(12,7)),end=api.address(point(16,7));
const legacy=structuredClone(ramp);
Object.assign(legacy.register.sections[0].frame,{tolerance:4,residual:3});
a.equal(bind('editor',legacy,grid,tag(legacy)).windows,1);
legacy.register.sections[0].frame.residual=3.01;
deny(()=>bind('editor',legacy,grid,tag(legacy)));
const middle=flat.cell(null,point(14,7));
for(const change of [{terrain:'open'},{height:5},{q:15},{block:true},{opaque:true},{cover:2}]){
 const copy={...middle};
 Object.assign(middle,change);
 deny(()=>api.inspect(start,end));deny(()=>api.preview(single,'hero',end));
 for(const name of Object.keys(change))delete middle[name];
 Object.assign(middle,copy);
}
flat.revision++;
deny(()=>api.restore(start));deny(()=>api.address(point(16,7)));
flat.revision--;
deny(()=>api.preview(board(actor(12,7,'hero',{dead:true})),'hero',end));
a.deepEqual(api.preview(single,'hero',end),first);
const wide=inputs(Array(3).fill('.'.repeat(49)));
const long=bind('editor',wide,sm.scene({place:'deck0',rows:wide.rows},9),tag(wide));
const across=focus(long,board(actor(0,1)),48,1);
a.equal(long.windows,4);a.equal(long.sides,9);a.equal(across.feet,240);a.equal(across.changes,3);
a.equal(focus(long,board(actor(48,1)),0,1).feet,240);
console.log('PASS 49×3, three crossings both ways, 240 feet. Rejected stale intermediate cells, floor revision and inactive actor.');
console.log('PASS 17×17 floor, 289 unique cells, 4 windows, 34 sides, 5 interruption points, 25 feet either way');
console.log('PASS occupied, blocked corner, low cover, fence, wall, diagonal junction, rough, prone, measured height, flight and ten-foot partition');
console.log('PASS',rejected,'invalid registrations, changes, scope or cross-revision inputs refused');
