'use strict';
// Synthetic input only. No server, production slot, player records or pack file.
const a=require('node:assert/strict'),eq=a.deepEqual,fs=require('node:fs'),path=require('node:path');
const P=require('../campaign/offline/pack/index.cjs'),{bind}=require('../campaign/offline/pack/worker.cjs');
const root=path.resolve(__dirname,'..'),ev=path.join(root,'evidence/production/death-house-offline/r2/chat3');
const writes=process.argv.includes('--record');
const save=(k,v)=>{if(writes)fs.writeFileSync(path.join(ev,k+'.json'),JSON.stringify(v,null,1)+'\n')};
function check(){
 const pack=P.compile(),{manifest,bytes,inventory}=pack;
 const again=P.compile();
 eq(manifest,again.manifest);a(bytes.equals(again.bytes));
 let count=0;
 function refuse(fn){a.throws(fn);count++}
 refuse(()=>P.chunk(pack,'0'.repeat(64),0));
 for(const p of [-1,NaN,1.1,bytes.length,'0'])refuse(()=>P.chunk(pack,P.generation,p));
 const partial=P.chunk(pack,P.generation,0);
 refuse(()=>P.decode({...partial,data:partial.data.slice(4)},0));
 refuse(()=>P.decode(partial,1));
 refuse(()=>P.decode({...partial,sha256:'0'.repeat(64)},0));
 const first=P.decode(partial,0),buf=Buffer.alloc(bytes.length);
 first.copy(buf);let cursor=first.length-3,chunks=1,max=0;
 while(cursor<buf.length){
  const row=P.chunk(pack,P.generation,cursor);
  max=Math.max(max,JSON.stringify(row).length);
  cursor+=P.decode(row,cursor).copy(buf,cursor);chunks++;
 }
 a(max<65536);a(buf.equals(bytes));
 refuse(()=>P.open(buf.subarray(0,-1),manifest));
 refuse(()=>P.open(buf,{...manifest,reader:40}));
 refuse(()=>P.open(buf,{...manifest,files:manifest.files.slice(1)}));
 const changed=structuredClone(manifest);changed.files[4].key='extra.js';
 refuse(()=>P.open(buf,changed));
 const altered=Buffer.from(buf);altered[20]^=1;
 refuse(()=>P.open(altered,manifest));
 const read=P.open(buf,manifest);buf.fill(0);
 refuse(()=>read('../extra.json'));
 const modules=bind(read),catalog=modules.catalog,index=catalog.current();
 const desktop=require('../campaign/mapmaking/v2/release/catalog.cjs');
 const before=desktop.lookup(),after=catalog.lookup();
 eq(index.head,desktop.current().head);
 const keys=Object.keys(index.rooms);eq(keys.length,65);
 for(const id of keys){
  const live=after(id);
  eq(desktop.describe(live).digest,index.rooms[id]);
  eq(catalog.describe(before(id)).digest,index.rooms[id]);
 }
 eq(after('__proto__'),null);
 const bad=after(keys[0]);bad.scene.revision='0'.repeat(64);
 refuse(()=>catalog.describe(bad));
 const G=require('../campaign/room-geometry43.cjs'),geo=G.load(G.full);
 for(const e of Object.values(geo.endpoints))for(const grouped of [false,true]){
  const edge=modules.geometry.load(G.full).endpoints[Object.keys(geo.endpoints).find(k=>geo.endpoints[k]===e)];
  eq(modules.geometry.arrival(edge,{grouped}),G.arrival(e,{grouped}));
 }
 const k=require('../campaign/game-runtime.cjs').Characters.house43.creator;
 const start={play:'e'.repeat(32),seed:11,partyBuild:k.party({...k.defaults('fighter'),name:'Robin'},{...k.defaults('fighter'),name:'Pip'})};
 function journey(){
  const dm=require('../campaign/dm-house43.cjs').open(),world=require('../campaign/room-house43.cjs').open(dm);
  eq(dm.revision,manifest.revision);eq(dm.rules,manifest.rules);
  let s=dm.start(start);
  const steps=[];
  function record(){steps.push([dm.head(s),dm.view(s),dm.observe(s),dm.scene(s),world.present(s)])}
  record();
  for(const op of ['group','go']){
   const action=dm.scene(s).actions.find(v=>v.op===op);
   a(action);s=dm.choose(s,{head:dm.head(s),id:action.id});record();
   if(s.play.pending){s=dm.choose(s,{head:dm.head(s),id:dm.scene(s).actions.find(v=>v.op==='confirm').id});record()}
  }
  const copy=dm.restore(structuredClone(s),dm.head(s));eq(dm.head(copy),dm.head(s));
  return steps;
 }
 const reference=journey();
 const aliases={'dm-house-sources43':'sources','room-geometry43':'geometry','room-fittings43':'fittings',
  'mapmaking/v2/release/catalog':'catalog','dm-session40':'session'};
 // A standalone test process uses the worker substitutions and reloads the
 // consumers, so desktop module caching cannot accidentally satisfy a lookup.
 const dir=path.join(root,'campaign')+path.sep;
 for(const file of Object.keys(require.cache))if(file.startsWith(dir)&&!file.endsWith('/game-runtime.cjs'))delete require.cache[file];
 for(const [file,key] of Object.entries(aliases)){
  const id=require.resolve('../campaign/'+file+'.cjs');
  require.cache[id]={filename:id,id,loaded:true,exports:modules[key]};
 }
 const readFile=fs.readFileSync;
 fs.readFileSync=function(file,...args){
  if(typeof file==='string'&&file.includes('/private/'))throw Error('Unexpected external data');
  return readFile.call(this,file,...args);
 };
 try{eq(journey(),reference)}finally{fs.readFileSync=readFile}
 const receipt={reader:41,generation:P.generation,bytes:bytes.length,rooms:keys.length,files:manifest.files.length,
  deterministic:true,chunks,max,refused:count,directions:inventory.endpoints,states:reference.length,restored:true};
 save('manifest',manifest);save('inventory',inventory);save('checks',receipt);console.log(JSON.stringify(receipt));
}
try{check()}catch(e){
 // Never forward a mismatching state or scene into public diagnostics.
 console.error('Offline pack failed',e.code||'verification',e.stack.split('\n').filter(x=>/^ +at .*\.cjs:\d+/.test(x)).slice(0,5).map(x=>x.split('/').at(-1)));process.exitCode=1;
}
