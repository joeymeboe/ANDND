'use strict';
// Restricted loader for the offline host. The spatial review owns arrival
// receipts, the placement registry owns room records. Neither supplies
// physical occupant assignments or replacement authority for the reader.
const fs=require('node:fs'),path=require('node:path');
const {Area:A,AreaPlay:P}=require('../game-runtime.cjs');
const {digest,check}=require('../rules-expansion/record.cjs');
const {compile}=require('./placement.cjs');
const {movement}=require('../room-decision31.cjs');
const root=path.resolve(__dirname,'../../private/campaigns');
const pins=Object.freeze({
 scene:'31a31ee54536da1817aa36e0f0de2fd4d6e922c9896a86c23b077135a879f59c',
 exceptions:'71929158e14db9d136dc8479b9861a2949fa35dc3886ff42f718779130170ed9',
 receipt:'259f6a735f1bdbc3605a25cebbb524eeb017ba46a88d7fa9805d1368722292cf',
 area:'71708ff021b7e86f8613cea86a08163a9d6711ff83fc523b50bd7ad76dee8c8a',
 intro:'cc970d6a390f63f42f2b57f3b9b2d88df22a30f65011c7c126931c80877a2d5b',
 placement:'68061f65e1511289e778294969f107cef10eca5248a64634a606b43e8b0a4c2f',
 policy:'e38218189fc10493b18ad0bab14d89802e54cf0c4ad8e4628bb3fbef8a7f5d20',
 survey:'5c923fe9e8763888943579dc15dce4bcb2aaf947cea5070888c89e4440e08417',
 orders:'b74ffe4bdedd8398657bcfa193a4fbf259212f05f13e699bf2d447a30ef5b079'
});
const equal=(x,y)=>check(A.canonical(x)===A.canonical(y));
const tag=x=>digest(A.canonical(x));
const rawTag=x=>digest(JSON.stringify(x));
function file(name,pin){
 const p=path.resolve(root,name);
 check(p.startsWith(root+'/')&&fs.realpathSync(p)===p);
 for(let x=p;x!==path.dirname(path.dirname(root));x=path.dirname(x)){
   const m=fs.lstatSync(x);
   check(m.uid===process.getuid()&&!(m.mode&0o077));
   check(x===p?m.isFile()&&m.nlink===1:m.isDirectory());
 }
 const bytes=fs.readFileSync(p);
 check(digest(bytes)===pin);
 return bytes;
}
const json=(name,pin)=>JSON.parse(file(name,pin));
function load(){
 const dir='production-maps/31/';
 const receipt=json('production-source/introductory-receipt-'+pins.receipt+'.json',pins.receipt);
 check(receipt.authority==='review-only');
 const scene=json(dir+'scene.json',pins.scene),exceptions=json(dir+'exceptions.json',pins.exceptions);
 const models=json(dir+'models.json',scene.pins['models.json']);
 const sockets=json(dir+'sockets.json',scene.pins['sockets.json']);
 for(const [name,pin] of Object.entries(scene.pins))file(dir+name,pin);
 for(const [name,pin] of Object.entries(models.files))file(dir+name,pin);
 for(const x of [scene,models,sockets]){
   check(x.authority==='authoring-only');equal(x.permissions,[]);
 }
 check(exceptions.scene===scene.revision&&exceptions.authority==='offline-review-only');
 equal(exceptions.permissions,[]);
 const defs=json('production-source/introductory-review.json',receipt.reference);
 file('production-source/introductory-boundaries.json',receipt.boundary);
 file('stage7/interior/consequence.json',receipt.trials);
 const review=json('production-source/intro.json',pins.intro);
 const staged=file('production-maps/intro.andnd',pins.area).toString('utf8');
 const refs=json('production-maps/landmarks.json',receipt.landmarks);
 const source=file('stage7/interior/outcome.json',review.areaHash).toString('utf8');
 const manifest=json('production-maps/intro.json','52ebb585fb1e2e5de053d6badd5b30901964ef67f85e7181714c065423bd41eb');
 const registry=compile({source,staged,review,manifest},refs,pins.placement);
 const {catalog}=registry;
 equal(catalog.scope,sockets.scope);
 equal(sockets.source,catalog.basis);
 check(review.revision===receipt.revision&&defs.revision===receipt.revision&&A.read(staged).digest===receipt.stage);
 const checkCode=(folder,names,expected)=>{
   const hashes=names.map(f=>digest(fs.readFileSync(path.join(__dirname,folder,f))));
   equal(hashes,expected);
 };
 checkCode('.',['introductory.cjs','introductory-boundaries.cjs','placement.cjs'],receipt.adapter);
 checkCode('../../tests/production-source',['route-matrix.cjs','introductory.cjs'],receipt.controls);
 const report=JSON.parse(fs.readFileSync(path.join(__dirname,'../../evidence/production/15/introductory.log')));
 check(digest(A.canonical(report)+'\n')===receipt.results);
 for(const [name,pin] of [['policy',pins.policy],['order',pins.orders],['access',pins.survey]]){
   file('production-maps/'+name+'31.cjs',pin);
 }
 const api=require(path.join(root,'production-maps/access31.cjs')).access();
 const named=require(path.join(root,'production-maps/policy31.cjs')).named();
 const nav=movement(api);
 check(api.revision===sockets.registration&&models.revision===api.revision);
 const area=A.read(staged);
 equal(A.read(JSON.stringify(api.area)).digest,area.digest);
 const places=new Map(),mapped=new Set();
 for(const x of receipt.matrix){
   const place=review.places.find(t=>t.id===x.place),model=models.models.find(t=>t.place===x.place);
   const code=tag([catalog.scope,'room',place.id]),r=sockets.locations[code];
   check(!places.has(x.place)&&model&&r&&r.owner===code&&model.file===r.file);
   check(Object.hasOwn(models.files,r.file));
   equal(x.coverage,place.coverage);
   equal(Object.keys(x.coverage).sort(),['encounters','items','people','secrets']);
   const all=[];
   for(const [kind,records] of Object.entries(x.records)){
     equal(records,place[kind]);
     for(const id of records){
       const handle=registry.owner(kind,x.place,id);
       check(!mapped.has(handle));mapped.add(handle);all.push(handle);
     }
   }
   equal(all.sort(),[...r.records].sort());equal(r.assigned,[]);equal(r.permissions,[]);
   equal(x.approaches,review.routes.filter(t=>[t.from,t.to].includes(x.place)).map(t=>t.id));
   // Candidate squares must never be returned to the reader as occupancy.
   places.set(x.place,{control:tag(x),model:model.id,scenic:model.scenic,
     record:tag([code,r.records,r.file]),candidates:r.possible.length});
 }
 check(places.size===16&&mapped.size===86&&catalog.rows.length===mapped.size&&
   Object.keys(sockets.locations).length===places.size&&models.models.length===places.size);
 const directions=new Set(),holds=new Map();
 const frames=scene.frames.map(f=>{
   const r=review.routes.find(t=>t.id===f.route);
   const [from,to]=f.reverse?[r.to,r.from]:[r.from,r.to];
   const a=places.get(from),b=places.get(to);
   check(from===f.place&&a.model===f.asset&&b.model===f.goto);
   directions.add(tag([from,to,f.route]));
   const ruling=exceptions.routes[f.route];
   if(ruling){
     check(ruling.binding===r.binding&&ruling.feet===null&&!ruling.tactical&&!ruling.physicalClearance
       &&ruling.authority==='reader-required'&&!ruling.permits.length);
     equal(ruling.endpoints.map(e=>e.id).sort(),[from,to].sort());
     holds.set(f.route,(holds.get(f.route)||0)+1);
   }
   return {frame:f,from,to,exception:!!ruling,records:[a.record,b.record]};
 });
 check(directions.size===32&&frames.length===82&&holds.size===2);
 for(const [id,r] of Object.entries(exceptions.routes))check(holds.get(id)===r.namedTransactions);
 const controls=[...places.values()];
 const restrict={authority:'review-only',permissions:[],assignments:[],physical:false,tactical:false};
 const basis=tag([pins,controls,restrict,scene.grants]);
 function visit(index,current,action,mode){
   check(Number.isInteger(index)&&index>=0&&index<frames.length);
   const {frame,from,to,exception,records}=frames[index];
   check(mode===(exception?'review-named':'review-approach')&&action.route===frame.route);
   const actor=current.play.actor;
   check(current.play.at[actor]===from&&P.options(area,current.play).some(o=>o.verb==='go'&&o.id===action.route));
   const owner=exception?named:nav;
   const request=owner.preview(current,action,mode);
   equal(rawTag(request.receipt),frame.receipt);
   const next=owner.commit(current,request,mode);
   const seg=request.receipt.segment;
   check((seg.mode==='named')===exception&&seg.crossingFeet===null&&!seg.tactical);
   check(rawTag(next.position)===frame.arrived&&next.play.at[actor]===to);
   for(const state of [current,next])for(const who of ['hero','ally']){
     const x=state.position.party[who];
     check(x.place===state.play.at[who]);
     if(places.get(x.place).scenic)check(x.at===null);
     else check(x.at!==null&&!api.scene.get(x.at).solid&&api.scene.get(x.at).place===x.place);
   }
   equal(current.play.owners,next.play.owners);equal(current.play.known,next.play.known);
   equal(current.play.random,next.play.random);
   return {next,proof:tag([basis,index,tag(current),frame,records,tag(next)]),exception};
 }
 return {basis,visit,grants:scene.grants,controls,restrict};
}
module.exports={load,pins};
