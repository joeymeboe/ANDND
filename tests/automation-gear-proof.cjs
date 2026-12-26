'use strict';
// Exercise publication and selection with disposable evidence. No browser,
// archived captures or pending project run is an input to this test.
const A=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {deflateSync,crc32}=require('node:zlib'),{mock}=require('node:test');
const {digest,verify,publish,full,latest}=require('../tools/automation_checks/gear-proof.cjs');
const {historical,inspect,prior}=require('../tools/automation_checks/gear-impact.cjs');
const {flags}=require('../tools/automation_checks/gear-webgl.cjs');

function blank(width,height){
 const header=Buffer.alloc(13);
 header.writeUInt32BE(width,0);header.writeUInt32BE(height,4);header[8]=8;
 function chunk(name,data){
   const b=Buffer.alloc(data.length+12);
   b.writeUInt32BE(data.length);b.write(name,4);data.copy(b,8);
   b.writeUInt32BE(crc32(b.subarray(4,-4)),b.length-4);
   return b;
 }
 return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),
   chunk('IDAT',deflateSync(Buffer.alloc((width+1)*height))),chunk('IEND',Buffer.alloc(0))]);
}
const gear={},catalog={v:1,registry:digest('registry'),gear};
for(const [id,family] of Object.entries({shortsword:'blade',longsword:'blade',dagger:'blade',
  shield:'shield',leather:'armor',mail:'armor',rapier:'blade'}))gear[id]={family,hash:digest(id)};
const identity={registry:catalog.registry,host:digest('host'),probe:digest('probe')};
const pairs=[['shortsword','dagger'],['dagger','shortsword']].map(([main,off])=>({
 main,off,board:[main,'armor',off],room:[main,'armor',off]}));
function row(role,items){
 const parts=items.map(id=>{
   const family=gear[id.slice(1)]?.family??(id.includes('belt')?'waist':id.includes('pack')?'back':'chest');
   const lost=id==='#shield'?8:0;
   return {id,family,views:{front:{alone:10,stacked:10-lost,lost},rear:{alone:0,stacked:0,lost:0}}};
 });
 return {role,parts};
}
const rows=[
 row('rogue',['#shortsword','#leather','#dagger','@star-brooch','@wayfinder-belt','@trail-pack']),
 row('fighter',['#mail','#longsword','#shield','@sun-satchel','@wayfinder-belt','@trail-pack'])
];
const image=blank(640,676),report={...identity,pairs,mode:'full',family:null,contact:digest(image),
 controls:pairs.map(({main,off})=>({hidden:main,retained:off})),
 visibility:{width:320,height:338,phase:1.25,stride:.86,draws:56,rows,review:flags(rows)}};
const input={catalog,report,image};
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-gear-proof-')),root=path.join(tmp,'runs');
const created=[];
function save(data=input){
 const run=publish(data,root);
 created.push(run.run);
 return run;
}
try{
 let tick=Date.now();
 mock.method(Date,'now',()=>tick);
 const stage=mock.method(fs,'mkdtempSync',prefix=>{
   const dir=prefix+'AbCd12';
   fs.mkdirSync(dir,{mode:0o700});
   return dir;
 });
 // The private root may already contain reviewed historical proof.
 const old=path.join(tmp,'gear.json');
 fs.writeFileSync(old,'historical');
 A.equal(prior(catalog,identity,root).state,'missing');
 const first=save(),list=fs.readdirSync(root);
 A.throws(()=>save(),/already exists/);
 stage.mock.restore();
 A.deepEqual(fs.readdirSync(root),list);
 A.equal(fs.readFileSync(old,'utf8'),'historical');
 A.equal(fs.statSync(first.run).mode&0o777,0o500);
 for(const name of ['catalog.json','gear.json','gear.png','manifest.json']){
   A.equal(fs.statSync(path.join(first.run,name)).mode&0o777,0o400);
 }
 // Simulate interruption after writing the catalog. A conflicting filename
 // must refuse a write even inside a new stage. Neither can replace a run.
 const write=fs.writeFileSync;
 const collision=mock.method(fs,'writeFileSync',(file,bytes,options)=>{
   if(path.basename(file)==='gear.json')write(file,'collision');
   write(file,bytes,options);
 });
 A.throws(()=>save(),{code:'EEXIST'});
 collision.mock.restore();
 A.deepEqual(fs.readdirSync(root),list);
 fs.mkdirSync(path.join(root,'.pending-abandoned'));
 A.equal(latest(root).run,first.run);
 tick++;
 const pair=save({catalog,report:{mode:'pairs',family:null,pairs,registry:catalog.registry}});
 const filtered=save({...input,report:{...report,mode:'family',family:'blade'}});
 A.equal(pair.image,null);
 for(const {run} of [pair,filtered])A.throws(()=>full(run,root),/full/);
 A.equal(latest(root).run,first.run);
 const current=prior(catalog,identity,root);
 A.equal(current.state,'current');A.equal(current.review.length,1);A.equal(current.image,first.image);
 const pin=full(first.run,root);
 const changed=structuredClone(catalog);
 changed.gear.rapier.hash=digest('changed');changed.registry=digest('new registry');
 const drift=prior(changed,{...identity,host:digest('new host')},root);
 A.equal(drift.state,'stale');
 A.deepEqual(drift.needsIndividualReview,['rapier']);
 A.deepEqual(drift.stale,['registry','render-host']);
 A.deepEqual(prior(catalog,{...identity,host:digest('shader')},root).stale,['render-host']);
 A.deepEqual(prior(catalog,{...identity,probe:digest('camera')},root).stale,['probe']);
 A.deepEqual(inspect(pin,catalog,null).stale,['render-inputs-unverified']);
 for(const damage of [
   r=>{r.visibility.rows.pop()},
   r=>{r.visibility.rows[1]=r.visibility.rows[0]},
   r=>{r.visibility.rows[0].parts.pop()},
   r=>{r.visibility.rows[0].parts[0].family='wrong'},
   r=>{delete r.visibility.rows[0].parts[0].views.front},
   r=>{r.visibility.review=[]},
   r=>{r.registry=digest('other')},
   r=>{r.family='blade'}
 ]){
   const bad=structuredClone(report);damage(bad);
   A.throws(()=>verify(catalog,bad,image));
 }
 A.throws(()=>verify(catalog,report,Buffer.from('altered image')),/image digest/);
 for(const name of ['catalog.json','gear.json','gear.png','manifest.json']){
   tick++;
   const next=save(),file=path.join(next.run,name);
   A.equal(latest(root).run,next.run);
   fs.chmodSync(file,0o600);fs.appendFileSync(file,'tampered');
   A.throws(()=>latest(root),/digest mismatch/);
   A.equal(prior(catalog,identity,root).state,'invalid');
   A.equal(full(first.run,root).run,first.run);
 }
 const link=path.join(tmp,'linked');
 fs.symlinkSync(root,link);
 A.throws(()=>publish(input,link),/linked/);
 A.throws(()=>latest(link),/linked/);
 const legacy={...report};
 delete legacy.mode;delete legacy.family;delete legacy.probe;
 const before=path.join(tmp,'catalog.json'),proof=path.join(tmp,'legacy.json');
 write(before,JSON.stringify(catalog));write(proof,JSON.stringify(legacy));
 write(path.join(tmp,'legacy.png'),image);
 A.deepEqual(inspect(historical(before,proof),catalog,identity).stale,['probe','legacy']);
 A.equal(fs.readFileSync(old,'utf8'),'historical');
 console.log('PASS immutable gear runs, collisions, failed writes, full coverage, latest, links, tampering, stale and historical evidence');
}finally{
 mock.restoreAll();
 for(const dir of created)fs.chmodSync(dir,0o700);
 fs.rmSync(tmp,{recursive:true});
}
