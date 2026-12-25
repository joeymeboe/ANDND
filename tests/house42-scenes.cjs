// #42.2.4, #42.4.4. Render one witnessed exploration state per distinct
// location from both synthetic journeys. No device, game actions or network.
'use strict';
const vm=require('node:vm'),assert=require('node:assert/strict');
const {seed}=require('./world75-house-fixture.cjs');
const {bind}=require('../campaign/offline/sync/engine.cjs');
const {createHash}=require('node:crypto'),{inflateSync,crc32}=require('node:zlib');
const {zeroTier}=require('../campaign/reply-limits.cjs');
const dm=require('../campaign/dm-house43.cjs').open();
const desktop=require('../campaign/room-house43.cjs').open(dm);
const catalog=require('../campaign/mapmaking/v2/release/catalog.cjs').current();
const pack=require('../campaign/offline/pack/index.cjs').compile(),shell={};
vm.compileFunction(require('../campaign/offline/runtime/bundle.cjs').build(),['globalThis'])(shell);
const app=shell.HouseRuntime.install(pack.bytes,pack.manifest);
const seen=new Set(),observations=[];
function png(src){
 const b=Buffer.from(src.split(',')[1],'base64'),parts=[],data=[];
 for(let i=8;i<b.length;){
  const n=b.readUInt32BE(i),tag=b.toString('ascii',i+4,i+8),body=b.subarray(i+8,i+8+n);
  assert.equal(crc32(b.subarray(i+4,i+8+n)),b.readUInt32BE(i+8+n),'PNG checksum');
  (tag==='IDAT'?data:parts).push(body);i+=12+n;
 }
 return createHash('sha256').update(Buffer.concat([...parts,inflateSync(Buffer.concat(data))])).digest('hex');
}
const decoded=f=>f&&{...f,views:f.views.map(({image,...v})=>({...v,png:png(image)}))};
function inspect(route,cp){
 const width=route==='A'?320:390,{revision}=cp;
 const p=cp.snapshot.state.play,id=p.members[p.actor].place;
 if(seen.has(id)||p.fight||p.pending||p.ending||!Object.hasOwn(catalog.rooms,id))return;
 const x=app.resume(JSON.parse(JSON.stringify(cp)),width,{graphics:true,orbit:2,routine:true,rolls:true});
 if(x.paused||x.encounter||x.pending||x.outcome)return;
 const state=dm.restore(JSON.parse(JSON.stringify(cp.snapshot.state)),cp.snapshot.head);
 const room=desktop.present(state,{width,orbit:true},zeroTier);
 const compare=desktop.furnished(state,room,{...x,chart:room.chart,frame:room.frame},width,2)??room.frame;
 const frame=x.frame,key=route+' '+revision;
 const record={route,revision,width,frame:!!frame,orbit:!!frame?.orbit,walk:!!frame?.walk,floor:!!frame?.floor};
 if(!frame?.orbit||!frame?.walk||!frame?.floor)console.log('Review',JSON.stringify(record));
 assert.equal(!!frame,!!compare,key+' availability');
 assert.ok(require('node:util').isDeepStrictEqual(decoded(frame),decoded(compare)),key+' differs');
 if(route==='A'&&[9,11,13].includes(revision))assert.ok(record.walk&&record.floor&&record.orbit,key);
 observations.push(record);seen.add(id);
}
try{
 for(const route of ['A','B']){
  const candidates=[];
  // Validate every receipt in the two disposable recordings. Leave the
  // old survey scope before rendering with the current presentation.
  dm.withPriorContent(reader=>seed(reader,bind(reader,pack.manifest.generation),null,route,0,(_,wrap)=>{
   const cp=wrap(),p=cp.snapshot.state.play,id=p.members[p.actor].place;
   if(!seen.has(id)&&!p.fight&&!p.pending&&!p.ending&&Object.hasOwn(catalog.rooms,id))
     candidates.push(structuredClone(cp));
  }));
  for(const cp of candidates)inspect(route,cp);
 }
 assert.ok(observations.length>=20);
 const counts=Object.fromEntries(['frame','orbit','walk','floor'].map(k=>[k,observations.filter(o=>o[k]).length]));
 console.log('Matching site samples',observations.length,counts);
 if(process.argv.includes('--record')){
  require('node:fs').writeFileSync(require('node:path').join(__dirname,'../private/death-house-offline/r2/4.4/scenes.json'),
    JSON.stringify({generation:pack.manifest.generation,counts,observations},null,2)+'\n',{mode:0o600});
 }
}finally{app.close()}
