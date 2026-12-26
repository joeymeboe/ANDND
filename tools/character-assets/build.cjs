'use strict';
// Offline compiler. Only generated numeric geometry and public names enter the game.
const fs=require('node:fs'),path=require('node:path');
const {catalog,inventory}=require('./catalog.cjs'),{sculpt}=require('./equipment.cjs');
// Bound the work in one assembly to the 28,896 vertex base actor.
const rig='mini-1',unit=10000,maxFaces=28896/3;
const bindBoxes=[
 [[-.20,-.20,.654],[.20,.20,1.264]], // trunk, base stream vertices 3768–4139
 [[-.215,.19,.769],[.215,.495,1.39]] // existing pack, vertices 13932–19115
];
const here=__dirname,library=path.join(here,'library'),target=path.resolve(here,'../../game/hero-assets.js');
const reserved='auto adventurer hero ally rogue warrior cleric wizard ranger barbarian monk bard fighter paladin druid sorcerer warlock pugilist tarocchi mystic constructor prototype'.split(' ');
// Bind coordinates in original hero units. The actor's shader applies build,
// stride, body sway, map scale and yaw to the joined surfaces in that order.
const sockets={
 torso:[[0,0,1.16],[-.57,-.43,.87],[.57,.42,1.38]],
 chest:[[0,-.30,.95],[-.285,-.535,.67],[.285,-.16,1.32]],
 back:[[0,.45,1],[-.38,.17,.69],[.38,.68,1.35]],
 waist:[[0,0,.86],[-.36,-.36,.63],[.36,.33,1.01]]
};
const equipmentSockets={
 main:[[0,0,0],[-.35,-.58,-.67],[.35,.34,1.2]],
 off:[[0,0,0],[-.33,-.26,-.33],[.33,.1,.33]],
 body:[[0,0,0],[-.435,-.305,.65],[.435,.27,1.29]]
};
function ok(test,why){if(!test)throw Error(why)}
function keys(value,required,optional=[]){
 ok(value&&Object.getPrototypeOf(value)===Object.prototype&&required.every(k=>Object.hasOwn(value,k))&&
    Object.keys(value).every(k=>required.includes(k)||optional.includes(k)),'Expected fields '+required.join(', '));
}
function array(a,min=1){ok(Array.isArray(a)&&a.length>=min,'Invalid or empty array');return a}
function number(x){ok(Number.isFinite(x),'Expected finite number');return x}
function vec(a){ok(Array.isArray(a)&&a.length===3,'Expected xyz');return a.map(number)}
function rgb(c){ok(typeof c==='string'&&/^#[a-f\d]{6}$/i.test(c),'Expected #rrggbb');return parseInt(c.slice(1),16)}
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const cross=([a,b,c],[d,e,f])=>[b*f-c*e,c*d-a*f,a*e-b*d];
function checkShell(points,faces){
 ok(faces.length<=maxFaces,'Shape exceeds base triangle budget');
 ok(new Set(points.map(p=>p.join())).size===points.length,'Duplicate vertex');
 const used=new Set(),edges=new Set(),seen=new Set(),rings=points.map(()=>new Map());
 let volume=0;
 for(const t of faces){
  ok(t.length===3&&t.every(i=>Number.isSafeInteger(i)&&i>=0&&i<points.length),'Invalid triangle indices');
  const [a,b,c]=t.map(i=>points[i]);
  const normal=cross(sub(b,a),sub(c,a));
  ok(Math.hypot(...normal)>1e-8,'Degenerate triangle');
  volume+=normal.reduce((v,n,i)=>v+n*a[i],0);
  const id=t.slice().sort((a,b)=>a-b).join();
  ok(!seen.has(id),'Duplicate triangle');seen.add(id);
  for(let i=0;i<3;i++){
   const from=t[i],to=t[(i+1)%3],edge=from+','+to;
   ok(!edges.has(edge),'Repeated or reversed edge');
   edges.add(edge);used.add(from);rings[from].set(to,t[(i+2)%3]);
  }
 }
 ok(used.size===points.length,'Unused vertex');
 for(const edge of edges)ok(edges.has(edge.split(',').reverse().join()),'Open edge');
 // Every corner must have a single fan, even if several shells meet at a point.
 const connected=new Set([0]);
 for(const i of connected){
  const ring=rings[i],first=ring.keys().next().value;
  let cur=first,count=0;
  do{connected.add(cur);cur=ring.get(cur);count++}while(cur!==first&&count<=ring.size);
  ok(count===ring.size&&cur===first,'Disconnected vertex fan');
 }
 ok(connected.size===points.length,'Disconnected shell');
 ok(Number.isFinite(volume)&&volume>1e-9,'Inverted or empty shell');
}
function shape(row){
 const tone=rgb(row.color),fabric=Object.hasOwn(row,'fabric')?row.fabric:false;
 ok(typeof fabric==='boolean','Expected fabric flag');
 let points=[],faces=[];
 if(Object.hasOwn(row,'mesh')){
  keys(row,['mesh','color'],['fabric']);keys(row.mesh,['vertices','triangles']);
  points=array(row.mesh.vertices,4).map(vec);
  faces=array(row.mesh.triangles,4).map(vec);
 }else{
  keys(row,['loft','sides','color'],['axis','fabric']);
  const n=row.sides,axis=Object.hasOwn(row,'axis')?row.axis:'up';
  const loft=array(row.loft,2);
  ok(Number.isInteger(n)&&n>=3,'Expected at least 3 sides');
  ok(2*n*loft.length-4<=maxFaces,'Shape exceeds base triangle budget');
  ok(['up','front','side'].includes(axis),'Unsupported axis');
  let z0=-Infinity;
  for(const ring of loft){
   ok(Array.isArray(ring)&&[3,5].includes(ring.length),'Expected z, x and y radii, and optional center');
   const [z,rx,ry,x=0,y=0]=ring.map(number);
   ok(z>z0&&rx>0&&ry>0,'Loft needs increasing heights and positive radii');z0=z;
   const start=points.length;
   for(let i=0;i<n;i++){
    const angle=i*2*Math.PI/n,u=x+rx*Math.cos(angle),v=y+ry*Math.sin(angle);
    points.push(axis==='front'?[u,-z,v]:axis==='side'?[z,u,v]:[u,v,z]);
    const a=start+i,b=start+(i+1)%n;
    if(start)faces.push([a-n,b-n,a],[b-n,b,a]);
   }
  }
  const last=points.length-n;
  for(let i=1;i<n-1;i++)faces.push([0,i+1,i],[last,last+i,last+i+1]);
 }
 checkShell(points,faces);
 return {tone,fabric,points,faces};
}
// Coarse fit test in bind space. Attachment chains such as clasp -> scarf
// -> trunk are valid. Visual checks still decide clipping and appearance.
function fit(boxes,grip){
 const touching=([a,b],[c,d])=>a.every((n,i)=>n<=d[i]&&c[i]<=b[i]);
 const left=new Set(boxes),bound=new Set(grip?[[[0,0,0],[0,0,0]]]:bindBoxes);
 for(const root of bound)for(const other of left)if(touching(root,other)){
  left.delete(other);bound.add(other);
 }
 ok(!left.size,'Detached geometry');
}
function assemble(row,models,item,gear){
 keys(row,item?['id','label','parts']:['id','label','parts','cloth'],item?['view','slot']:[]);
 ok(typeof row.label==='string'&&/^[A-Za-z][A-Za-z0-9]*(?:[ -][A-Za-z0-9]+)*$/.test(row.label)&&row.label.length<=36,'Invalid display label');
 const positions=[],parts=[],boxes=[],index=new Map(),used=new Set(),seen=new Set();
 for(const part of array(row.parts)){
  keys(part,['model','socket'],['offset','yaw','scale','mirror']);
  ok(models.has(part.model),'Unknown model '+part.model);
  const anchors=gear?equipmentSockets:sockets;
  ok(typeof part.socket==='string'&&Object.hasOwn(anchors,part.socket),'Unknown socket');
  const [at,min,max]=anchors[part.socket],delta=vec(Object.hasOwn(part,'offset')?part.offset:[0,0,0]);
  const radians=Object.hasOwn(part,'yaw')?number(part.yaw)*Math.PI/180:0;
  const c=Math.cos(radians),s=Math.sin(radians);
  const scale=Object.hasOwn(part,'scale')?number(part.scale):1;
  ok(scale>0&&(!Object.hasOwn(part,'mirror')||typeof part.mirror==='boolean'),'Invalid transform');
  used.add(part.model);
  for(const {points,faces,tone,fabric} of models.get(part.model)){
   ok(seen.size+faces.length<=maxFaces,'Assembly exceeds base triangle budget');
   const global=points.map(([x,y,z])=>{
    if(part.mirror)x=-x;
    const v=[x*c-y*s,x*s+y*c,z].map((q,i)=>Math.round(unit*(at[i]+delta[i]+q*scale)));
    ok(v.every((n,i)=>Number.isSafeInteger(n)&&n>=Math.round(min[i]*unit)&&n<=Math.round(max[i]*unit)),
     'Outside '+part.socket+' fit envelope in '+part.model+' at '+v.join());
    const key=v.join();
    if(!index.has(key)){index.set(key,positions.length);positions.push(v)}
    return index.get(key);
   });
   const ordered=part.mirror?faces.map(t=>t.slice().reverse()):faces;
   const vertices=global.map(i=>positions[i]);
   const quantized=vertices.map(p=>p.map(v=>v/unit));
   checkShell(quantized,ordered);
   boxes.push([Math.min,Math.max].map(bound=>[0,1,2].map(i=>bound(...quantized.map(v=>v[i])))));
   for(const t of ordered){
    const key=t.map(i=>global[i]).sort((a,b)=>a-b).join();
    ok(!seen.has(key),'Overlapping duplicate surface');seen.add(key);
   }
   parts.push({tone,fabric,vertices,indices:ordered.flat()});
  }
 }
 fit(boxes,gear&&gear.slot!=='body');
 const slot=Object.hasOwn(row,'slot')?row.slot:(row.parts[0].socket==='torso'?'chest':row.parts[0].socket);
 if(item){
   ok(['waist','chest','back'].includes(slot),'Unknown accessory slot');
   ok(row.parts.every(p=>p.socket===slot||p.socket==='torso'),'Conflicting accessory socket');
 }
 const views={front:Math.PI,back:0,left:-Math.PI/2,right:Math.PI/2};
 const view=Object.hasOwn(row,'view')?row.view:row.parts[0].socket==='back'?'back':'front';
 ok(typeof view==='string'&&Object.hasOwn(views,view),'Invalid accessory view');
 return {id:row.id,slot,yaw:views[view],used:[...used],key:(item?'@':'')+row.id,
   cloth:item?0:rgb(row.cloth),parts,points:positions.length,triangles:seen.size};
}
// Rings, hafts, clasps and entire index buffers recur across many assets.
// Intern their validated geometry, keeping each draw range and pigment independent.
function pack(compiled){
 const points=[],indices=[],byPoints=new Map(),byIndices=new Map();
 function intern(list,byValue,value){
   const k=JSON.stringify(value);
   if(!byValue.has(k))byValue.set(k,list.push(value)-1);
   return byValue.get(k);
 }
 let solids=0;
 const ranges=compiled.map(({key,cloth,parts})=>[key,cloth,parts.map(part=>{
   solids++;
   return [part.tone,part.fabric,intern(points,byPoints,part.vertices),intern(indices,byIndices,part.indices)];
 })]);
 return {ranges,points,indices,solids};
}
function compile(entries,{source=catalog(),overrides=parse(fs.readFileSync(path.join(here,'gear-art.json'),'utf8'))}={}){
 const ids=new Set(reserved),models=new Map(),figures=[],items=[];
 for(const entry of array(entries)){
  keys(entry,['v','rig'],['models','figures','items']);
  ok(entry.v===1&&entry.rig===rig,'Unsupported asset version or rig');
  ok(Object.keys(entry).length>2,'Empty asset file');
  for(const key of ['models','figures','items'])if(Object.hasOwn(entry,key))for(const rec of array(entry[key])){
   const id=rec?.id;
   ok(typeof id==='string'&&id.length<=48&&/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(id),'Invalid asset ID');
   ok(!ids.has(id),'Duplicate or reserved asset ID '+id);ids.add(id);
   if(key==='models'){
    keys(rec,['id','shapes']);models.set(id,array(rec.shapes).map(shape));
   }else (key==='figures'?figures:items).push(rec);
  }
 }
 const compare=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0;
 const compiled=figures.sort(compare).map(r=>assemble(r,models,false)).concat(items.sort(compare).map(r=>assemble(r,models,true)));
 ok(compiled.length,'No figures or items');
 for(const list of [figures,items]){
  const names=new Set(list===items?['none']:reserved);
  for(const r of list){
   const label=r.label.toLowerCase();
   ok(!names.has(label),'Ambiguous display label '+r.label);names.add(label);
  }
 }
 const used=new Set(compiled.flatMap(r=>r.used));
 for(const id of models.keys())ok(used.has(id),'Unused model '+id);
 const labels=list=>Object.fromEntries(list.map(v=>[v.id,v.label]));
 const yaw=Object.fromEntries(compiled.slice(figures.length).map(v=>[v.id,v.yaw]));
 const itemSlots=Object.fromEntries(compiled.slice(figures.length).map(v=>[v.id,v.slot]));
 const {rows,excluded,unmapped}=inventory(source,overrides);
 const gear=Object.fromEntries(rows.map(r=>[r.id,r.meta]));
 for(const row of rows){
   const {id,meta}=row;
   ok(!ids.has(id),'Equipment ID conflict '+id);
   const key='#'+id;
   try{
     const model=new Map([[key,sculpt(row).map(shape)]]);
     compiled.push(assemble({id:key,label:meta.label,cloth:'#000000',parts:[{model:key,socket:meta.slot}]},model,false,meta));
   }catch(e){throw Error(key+' · '+e.message)}
 }
 const {ranges,points,indices,solids}=pack(compiled);
 const code=`// Generated by tools/character-assets/build.cjs from the game catalog and local recipes.
const HeroAssets=(()=>{
 'use strict';
 const styles=Object.freeze(${JSON.stringify(labels(figures))});
 const items=Object.freeze(${JSON.stringify(labels(items))});
 const yaw=Object.freeze(${JSON.stringify(yaw)});
 const itemSlots=Object.freeze(${JSON.stringify(itemSlots)});
 const gear=Object.freeze(${JSON.stringify(gear)});
 for(const entry of Object.values(gear))Object.freeze(entry);
 const rows=${JSON.stringify(ranges)};
 const vertices=${JSON.stringify(points)};
 const indices=${JSON.stringify(indices)};
 function install({style,face}){
  const coordinates=vertices.map(part=>part.map(p=>p.map(n=>n/${unit})));
  for(const [id,cloth,parts] of rows)style(id,cloth,()=>{
   for(const [tone,fabric,v,t] of parts){
    const points=coordinates[v],triangles=indices[t];
    for(let i=0;i<triangles.length;i+=3)
     face(points[triangles[i]],points[triangles[i+1]],points[triangles[i+2]],tone,fabric);
   }
  });
 }
 return Object.freeze({v:1,styles,items,itemSlots,gear,yaw,install});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=HeroAssets;
`;
 return {code,summary:{rig,catalogSHA256:source.sha256,equipment:rows.length,excluded,unmapped,
   geometry:{solids,pointSets:points.length,indexSets:indices.length},
   models:[...models.keys()].sort(),assets:compiled.map(({id,used,points,triangles})=>({id,used,points,triangles})),
   bytes:Buffer.byteLength(code)}};
}
// JSON.parse validates the grammar, but silently keeps only the last
// occurrence of repeated properties. Compare decoded key names as well.
function parse(text){
 const data=JSON.parse(text),objects=[];
 for(const token of text.matchAll(/"(?:[^"\\]|\\.)*"|[{}]/g)){
  const word=token[0];
  if(word==='{')objects.push(new Set());
  else if(word==='}')objects.pop();
  else{
   let i=token.index+word.length;
   while(/\s/.test(text[i]))i++;
   if(text[i]!==':')continue;
   const key=JSON.parse(word),used=objects.at(-1);
   ok(!used.has(key),'Duplicate field '+key);used.add(key);
  }
 }
 return data;
}
function read(dir=library,onSource){
 return fs.readdirSync(dir,{withFileTypes:true}).filter(d=>d.name.endsWith('.json')).map(d=>{
  try{
   ok(d.isFile(),'Files only');
   const file=path.join(dir,d.name);
   const entry=parse(new TextDecoder('utf-8',{fatal:true}).decode(fs.readFileSync(file)));
   if(onSource)onSource(entry,d.name);
   return entry;
  }catch(e){throw Error(d.name+' · '+e.message)}
 });
}
function build({verify=false,dir=library,file=target}={}){
 const {code,summary}=compile(read(dir));
 if(verify)ok(fs.readFileSync(file,'utf8')===code,'Stale HeroAssets. Run node tools/character-assets/build.cjs');
 else{
  const stage=file+'.'+process.pid+'.tmp';
  fs.writeFileSync(stage,code,{flag:'wx'});fs.renameSync(stage,file);
 }
 return summary;
}
if(require.main===module){
 try{
  const args=process.argv.slice(2);
  ok(!args.length||args.length===1&&args[0]==='--check','Expected no option or --check');
  console.log(JSON.stringify(build({verify:!!args.length})));
 }catch(e){console.error(e.message);process.exitCode=1}
}
module.exports={compile,read,build};
