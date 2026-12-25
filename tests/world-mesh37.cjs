// W5/W6. Apply or reverse the exact proposal on one throwaway file. No game
// build, DOM, save, hardware run, provider, or privileged campaign materials.
'use strict';
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto'),{execFileSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const hash=x=>createHash('sha256').update(x).digest('hex');
const patch=read('evidence/production/29/mesh37.patch');
assert.equal(hash(patch),'a73e692d756d471a5c6b36f9379563414c85914802155136d695e074f4192e7e');
const blocks=process.argv.includes('--blocks38');
const source=require('./pinned-android-html.cjs')('0.38').split('\n;\n')[33];
assert.equal(hash(source),'f4590effcc15a5c64c9f5606bd6273478ade109e4d3d2bf8f81d4e8b08512ef6');
const applied=source.includes('lowMesh=tallMesh.subarray(0,roomLength)');
function other(src,change=patch,reverse=applied){
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-mesh37-'));
 try{
   const file=path.join(tmp,'square-ui.js');
   fs.writeFileSync(file,src,{mode:0o600,flag:'wx'});
   fs.writeFileSync(path.join(tmp,'change.diff'),change,{mode:0o600,flag:'wx'});
   execFileSync('patch',['--silent','--batch','--fuzz=0','-i','change.diff',
     reverse?'--reverse':'--forward','square-ui.js'],{cwd:tmp,timeout:5000});
   return fs.readFileSync(file,'utf8');
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
}
const [before,original]=applied?[other(source),source]:[source,other(source)];
const chunks=blocks&&read('evidence/production/29/blocks38.patch');
if(blocks)assert.equal(hash(chunks),'7c35f036dfed6dc34c9334000a95849147e87a29edfa28f30bcf6fc2f11b19f2');
const after=blocks?other(original,chunks,false):original;
assert(!before.includes('lowMesh=tallMesh.subarray(0,roomLength)'));
assert(after.includes('lowMesh=tallMesh.subarray(0,roomLength)'));
const modules=read('game/renderer.js')+'\n;'+read('game/square-map.js');
const {Lens,SquareMap}=vm.compileFunction(modules+'\n;return {Lens,SquareMap}')();
function make(text){
 // Test-only observation of the captured numeric work array. No references
 // to the array escape the closure. The production patch adds no counters.
 const marker='return {grid,xy,corners,bounds,targets,flights,geometry,armorMesh,';
 assert.equal(text.split(marker).length,2);
 const work=text.includes('blocks=null;')?'(blocks?.length??0)+(vertices?.length??0)':'vertices?.length??0';
 const code=text.replace(marker,marker+'workLength:()=>'+work+',');
 return vm.compileFunction('const TAU=Math.PI*2;\n'+code+'\n;return SquareSurface',['SquareMap'])(SquareMap);
}
const oldSurface=make(before),newSurface=make(after);
const digest=createHash('sha256');
const bytes=view=>Buffer.from(view.buffer,view.byteOffset,view.byteLength);
const backing=(...views)=>[...new Set(views.map(v=>v.buffer))].reduce((n,b)=>n+b.byteLength,0);
const compare=(a,b)=>{
 assert(a instanceof Float32Array&&b instanceof Float32Array);
 assert.equal(a.length%21,0);
 assert(a.length>0&&bytes(a).equals(bytes(b)));
 digest.update(bytes(b));
};
const summary={floors:0,static:0,poses:0,picks:0,bytesBefore:0,bytesAfter:0,scratch:0,armorScratch:0};
const profiles=new Set(),themes=new Set();
function measure(doc,f,m,mode){
 const grid=m.get(f.id),item=doc.item?.floor===f.id?doc.item:null;
 const links=grid.links.filter(l=>!l.hidden&&!l.disabled);
 const view={grid,links,item,furnishings:f.furnishings};
 const state={floor:f.id,doors:mode==='opened'?links.map(l=>l.id):[],battle:mode==='battle'};
 function build(fn){
   const taps=[],surface=fn(m,state,view,id=>taps.push(id));
   const short=surface.geometry([],{c:.52}),full=surface.geometry([],{c:.521});
   assert.equal(surface.geometry([],{c:-1}),short);
   assert.equal(surface.geometry([],{c:1}),full);
   assert(short.length<=full.length&&bytes(short).equals(bytes(full).subarray(0,short.byteLength)));
   return {surface,taps,short,full};
 }
 const a=build(oldSurface),b=build(newSurface);
 for(const k of ['short','full'])compare(a[k],b[k]);
 for(const k of ['targets','bounds','flights','origin','scenic'])assert.deepEqual(a.surface[k],b.surface[k]);
 const low=a.short.byteLength,base=backing(a.short,a.full),next=backing(b.short,b.full);
 assert.notEqual(a.short.buffer,a.full.buffer);
 assert.equal(b.short.buffer,b.full.buffer);
 assert.equal(base-next,low);
 assert.equal(b.short.byteOffset,0);
 assert.equal(next,b.full.byteLength);
 assert.equal(a.surface.workLength(),a.full.length);
 assert.equal(b.surface.workLength(),0);
 for(const entry of [a,b])assert.equal(entry.surface.armorMesh([{cls:'wolf'}]),null);
 if(!mode){
   summary.floors++;themes.add(f.theme);
   summary.bytesBefore+=base;summary.bytesAfter+=next;summary.scratch+=a.surface.workLength();
   if(doc.id==='beacon'&&f.id==='yard'){
     console.log('Beacon yard backing bytes',base,'to',next,'saved',base-next,'scratch elements',a.surface.workLength(),'to 0');
   }
 }
 summary.static+=2;
 for(const t of a.surface.targets){
   for(const angle of [-.16,Math.PI-.16]){
     function tap(entry){
       const cam=Object.assign(new Lens(),{board:true,pitch:.94,angle});
       cam.fit(390,460);
       const p=cam.xy(t,t.height*.5);
       const hit=entry.surface.pick(cam,p.x,p.y);
       return [hit,entry.taps.splice(0),cam.pivot];
     }
     const result=tap(a);assert.deepEqual(result,tap(b));
     if(result[0])summary.picks++;
   }
 }
 const previous=[];
 for(const cls of ['armor','rune-armor'])for(const pose of [0,1]){
   const u={cls,x:.5,y:-1,yaw:pose?1.3:0,phase:pose?.8:0,stride:pose?.6:0,crouch:pose?.4:0,hit:pose?.7:0};
   const x=a.surface.armorMesh([u]),y=b.surface.armorMesh([u]);
   compare(x,y);summary.poses++;profiles.add(y.byteLength);
   assert.equal(y,b.surface.armorMesh([{...u}]));
   assert.equal(a.surface.workLength(),x.length);
   assert.equal(b.surface.workLength(),0);
   summary.armorScratch=Math.max(summary.armorScratch,x.length);
   previous.push([y,hash(bytes(y))]);
 }
 for(const [mesh,expected] of previous)assert.equal(hash(bytes(mesh)),expected);
 compare(a.short,b.surface.geometry([],{c:0}));
 compare(a.full,b.surface.geometry([],{c:1}));
}
const list=['campaign/square.json','campaign/lockhouse-map.json',
 'examples/Split-Level.andnd','examples/The-Last-Edition.andnd'].map(name=>{
   const example=JSON.parse(read(name));
   return example.floors?example:example.encounter.map;
});
list.push(require('./square-handoff.cjs').tower());
for(const doc of list){
 const m=SquareMap.compile(doc);
 for(const f of doc.floors)measure(doc,f,m,'');
 if(doc.id==='beacon')for(const mode of ['opened','battle'])measure(doc,doc.floors[0],m,mode);
}
assert.equal(summary.floors,23);
assert.equal(themes.size,3);assert.equal(profiles.size,2);
assert(summary.picks>0&&summary.bytesAfter<summary.bytesBefore);
console.log('PASS',summary.floors,'public floors plus open-door and combat variants,',summary.static,'static views,',summary.poses,'armor poses,',summary.picks,'matching projected activations');
const meshTag=digest.digest('hex');
if(blocks){
 assert.equal(meshTag,'33b7d0859bd3a5b8295dee0ff37f855129df5ed24612a75bdc63beb17934272b');
 console.log('PASS same digest as signed 0.38 geometry, new static blocks released');
 console.log('Preimage',hash(original),'proposal',hash(after));
}
console.log('PASS exact vertex bytes and unchanged target, flight, camera bounds, pose cache and prior mesh data',meshTag);
if(!blocks){
console.log('Sum across individual floors, backing bytes',summary.bytesBefore,'to',summary.bytesAfter,'saved',summary.bytesBefore-summary.bytesAfter);
console.log('Static scratch elements summed across floors',summary.scratch,'to 0, maximum pose scratch elements',summary.armorScratch,'to 0');
console.log('Preimage',hash(before),'proposal',hash(after));
}
console.log('HOLD retained typed-array storage and scratch lengths only. No process, GPU, peak, latency or device claim.');
