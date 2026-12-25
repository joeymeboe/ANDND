'use strict';
// Public three-cell room only. Desktop reference and classic worker use
// the actual reader, legal build, movement, effects, journal and projections.
const A=require('node:assert/strict'),crypto=require('node:crypto'),vm=require('node:vm');
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const B=require('../campaign/offline/runtime/bundle.cjs');
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const recovery=process.argv.includes('--recover');
const generation=hash('public lab'),play='2'.repeat(32),width=320;
const prefix='campaign/',root=path.resolve(__dirname,'..');
function table(){
 const pos=i=>[1,0,i],places={lab:{floor:'lab',status:'measured',barriers:[],
  cells:[0,1,2].map(i=>({at:pos(i),neighbors:[i-1,i+1].filter(n=>n>=0&&n<3).map(pos)}))}};
 const geometry={places,endpoints:{},floors:{lab:{layer:1,fit:{feet:5,level:'ground',extent:[1,3]}}},edition:'lab'};
 const data={inventory:{edition:'lab',entry:'lab',places:{lab:{floor:'lab'}},endpoints:{}},rules:{items:{},actions:{},rooms:{lab:{level:'ground'}}}};
 const rooms=Object.fromEntries(Array.from({length:65},(_,i)=>['test'+i,hash(String(i))]));
 return {'world/catalog-1.json':null,'house/core.json':{reader:41,pins:{test:'lab'},data},'house/geometry.json':{full:'lab',geometry,directions:{}},
  'house/fittings.json':{full:'lab'},'house/catalog.json':{version:2,head:hash(JSON.stringify(rooms)),rooms}};
}
const changes={
 'dm-house-incidents43':"module.exports={bind:()=>({revision:'demo',allows:()=>false,back:{turn:()=>null},areaAim:()=>null,near(){},explore(){},obstacle:()=>false})}",
 'dm-house-fittings43':"module.exports={bind:()=>({revision:'none',options(){},seated:()=>false})}",
 'dm-house-subjects43':"module.exports={bind:()=>({targets:()=>[],adjacent:()=>false})}",
 'dm-house-rooms43':"Object.assign(module.exports,{localOptions(){},onTop:()=>false,brief:()=>({place:'Lab',text:'Lab',people:[],items:[],bag:[],facts:[],journal:[]})})",
 'dm-house-events43':"const init=module.exports.start;module.exports={...module.exports,start(...args){const s=init(...args);s.members.hero.position=[1,0,0];s.members.ally.position=[1,0,2];return s}}"
};
function fixture(instrument){
 const g=B.graph();
 for(const [key,v] of Object.entries(changes)){
  const id=prefix+key+'.cjs';A(g.sources.has(id));
  g.sources.set(id,(v.startsWith('module.exports=')?'':g.sources.get(id))+'\n;'+v+';');
 }
 if(instrument)instrument(g.sources);
 return B.assemble(g);
}
function reference(recovery=process.argv.includes('--recover')){
 const {createRequire}=require('node:module'),data=table();
 const bindings=require('../campaign/offline/pack/worker.cjs').bind(key=>structuredClone(data[key]));
 const inject=(key,exports)=>{const id=require.resolve('../campaign/'+key+'.cjs');require.cache[id]={id,filename:id,loaded:true,exports}};
 for(const [name,key] of Object.entries({'dm-house-sources43':'sources','room-geometry43':'geometry','room-fittings43':'fittings',
  'mapmaking/v2/release/catalog':'catalog','house-board-data':'session','shared-world/data':'world'}))inject(name,bindings[key]);
 for(const [key,v] of Object.entries(changes).reverse()){
  const mod={exports:v.startsWith('module.exports=')?{}:{...require('../campaign/'+key+'.cjs')}};
  vm.compileFunction(v,['module'])(mod);inject(key,mod.exports);
 }
 const dm=require('../campaign/dm-house43.cjs').open(),world=require('../campaign/room-house43.cjs').open(dm);
 const id=require.resolve('../campaign/session-desktop40.cjs'),req=createRequire(id),mod={};
 let record;
 const store={create(k,s,prepare){prepare();record={snapshot:s,revision:0}},read(){return record},
   commit(k,r,op,s,guard){guard();record={snapshot:s,revision:r+1}},hasReceipt:()=>false,close(){}};
 const prefs={prepare(){},ensure:()=>({v:1,revision:0,values:{}}),close(){}};
 const mocks={'node:crypto':{randomBytes:()=>Buffer.from([0,0,0,11])},'./session-journal40.cjs':{open:()=>store},
  './session-rule-preferences.cjs':{open:()=>prefs}};
 vm.compileFunction(fs.readFileSync(id,'utf8'),['module','require','__dirname'],{filename:id})(mod,n=>mocks[n]??req(n),path.dirname(id));
 const api=mod.exports.open(null,dm,world),zero=req('./reply-limits.cjs').zeroTier;
 const K=req('./game-runtime.cjs').Characters.house43.creator,w=K.defaults('wizard');
 w.origin='Half-Orc';w.picks['class-book'][0]=w.picks['class-prepared'][0]=recovery?'false-life':'mage-armor';
 const draft=K.party(K.adjust(w),K.defaults('fighter'));
 const project=req('./magic-map-reply.cjs').wrap((session,id,{magic,orbit,floor,...q})=>session.handle(q,true,2,zero,false,true,true));
 const commands=[],views=[],heads=[];
 function send(q){
  const command={play,width,...q},desktop=cmd=>project(api,null,{...cmd,magic:1,orbit:1,floor:1,magicMap:1,magicBattle:1});
  let view;
  if(commands.length===1){
   A.throws(()=>desktop(command));
   const engine=require('../campaign/offline/sync/engine.cjs').bind(dm,generation);
   const {next}=engine.entry(engine.wrap(play,record,prefs.ensure()),command);
   record={revision:next.revision,snapshot:next.snapshot};
   view=desktop({op:'resume',play,width});
  }else view=desktop(command);
  // Strip presentation flags in the same place as the enrolled transport.
  commands.push(command);views.push(JSON.parse(JSON.stringify(view)));heads.push(record.snapshot.head);return view;
 }
 let v=send({op:'new',draft});
 for(const label of [/^Step /,recovery?/False Life/:/Mage Armor/,/^Confirm|^Cast /]){
  const a=v.actions.find(x=>label.test(x.label))??(v.pending&&v.actions.find(x=>x.verb==='confirm'));
  A(a,'Missing '+label+' '+v.actions.map(x=>x.label).slice(0,15));v=send({op:'choose',operation:String(commands.length).repeat(32),choice:a.id,stamp:v.stamp});
 }
 const s=record.snapshot.state.play;
 A.deepEqual(s.members.hero.position,[1,0,1]);A(s.buffs.some(b=>b.spell===(recovery?'false-life':'mage-armor')&&b.target==='hero'));
 send({op:'resume'});
 if(recovery){A(views[3].rollResult);A(!views[4].rollResult);views[4].rollResult=views[3].rollResult}
 api.close();
 return {commands,views,heads};
}
function trial(){
 // A disposable origin, two dedicated workers, one durable slot. This
 // test bridge waits for transaction completion before publishing a view.
 const slot='lab',flags={rolls:true,graphics:true,orbit:2};
 function open(){
  return new Promise((resolve,reject)=>{
   const a=indexedDB.open('offline-runtime-test',1);
   a.onupgradeneeded=()=>a.result.createObjectStore(slot);
   a.onsuccess=()=>resolve(a.result);a.onerror=()=>reject(a.error);
  });
 }
 function transact(db,old,next){
  return new Promise((resolve,reject)=>{
   const tx=db.transaction(slot,next?'readwrite':'readonly'),s=tx.objectStore(slot),r=s.get(slot);
   r.onsuccess=()=>{if(next){if((r.result??null)!==old)tx.abort();else s.put(next,slot)}};
   tx.oncomplete=()=>resolve(r.result??null);tx.onabort=()=>reject(Error('CAS'));
  });
 }
 onmessage=async({data:{commands,generation,files,recovery}})=>{
  try{
   const db=await open(),writes=[];
   let raw=await transact(db);
   const t=performance.now(),read=k=>structuredClone(files[k]);
   const api=HouseRuntime.open({read,generation}),store={read:()=>raw,write(k,old,next){if(raw!==old)throw Error('stale');raw=next}};
   const phone=api.sync({generation,store,page:1024}),times=[performance.now()-t],views=[],heads=[];
   for(const q of commands){
    const begin=performance.now(),old=raw;
    if(q.op==='new'){
     const cp=phone.commit({...q,seed:11,operation:'a'.repeat(32)});
     views.push(api.resume(cp,q.width,flags));
    }else if(recovery&&q.op==='resume'){
     if(phone.play(q,{...flags,recover:'1'.repeat(32)}).rollResult)throw Error('stale receipt');
     views.push(phone.play(q,{...flags,recover:'3'.repeat(32)}));
    }else views.push(phone.play(q,flags));
    times.push(performance.now()-begin);
    if(old!==raw){
     const start=performance.now();await transact(db,old,raw);writes.push(performance.now()-start);
    }
    heads.push(JSON.parse(raw).data.local.snapshot.head);
   }
   const q=commands.at(-1),cp=phone.checkpoint(q.play),status=phone.status(q.play);
   if(q.op==='choose'){
    const state=raw;phone.play(q,flags);if(raw!==state)throw Error('double write');
    let caught=false;try{phone.play({...q,operation:'e'.repeat(32)})}catch{caught=true}
    if(!caught||raw!==state)throw Error('stale choice');
   }
   let refused=false;try{api.resume({...cp,generation:'0'.repeat(64)},320)}catch{refused=true}
   if(!refused)throw Error('wrong generation');
   const packet=phone.request(q.play);api.close();db.close();
   if(packet.page!==1024||packet.data.length>1024)throw Error('page size');
   postMessage({views,heads,times,writes,status,raw,packetSize:JSON.stringify(packet).length});
  }catch(e){postMessage({error:e.stack})}
 };
}
const drive=({script,input})=>new Promise((resolve,reject)=>{
    const url=URL.createObjectURL(new Blob([script],{type:'text/javascript'}));
    const w=new Worker(url),timer=setTimeout(()=>stop(null,Error('timeout')),20000);
    function stop(v,err){clearTimeout(timer);w.terminate();URL.revokeObjectURL(url);if(err)reject(err);else resolve(v)}
    w.onmessage=e=>stop(e.data);w.onerror=e=>stop(null,Error(e.message+' line '+e.lineno));w.postMessage(input);
   });
// Export to a disposable WebView test origin only. No host bridge calls.
// Pass 'start' once in a fresh test profile and 'restore' after a force stop.
async function device(phase,data,run){
 const {script,commands,heads,views,files,generation,recovery}=data;
 if(!['start','restore'].includes(phase))throw Error('Invalid phase');
 const cold=phase==='restore',part=list=>cold?list.slice(-1):list.slice(0,-1);
 const start=performance.now(),out=await run({script,input:{files,generation,commands:part(commands),recovery}});
 const elapsed=performance.now()-start;
 const stable=x=>x&&typeof x==='object'?Array.isArray(x)?x.map(stable):
  Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x;
 const same=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
 if(out.error||!same(out.heads,part(heads))||!same(out.views,part(views))||
    out.status.pending!==4||out.writes.length!==(cold?0:4))throw Error('Offline runtime comparison failed');
 return {phase,elapsedMs:elapsed,commandAndInitMs:out.times,transactionMs:out.writes,
   storedBytes:new TextEncoder().encode(out.raw).length,pending:out.status.pending,matched:true};
}
async function main(){
 if(process.argv.includes('--webview')){
  const data={...reference(),script:fixture()+'\n;('+trial+')()',files:table(),generation,recovery};
  process.stdout.write('globalThis.offlineRuntimeTrial=phase=>('+device+')(phase,'+JSON.stringify(data)+',('+drive+'));\n');
  return;
 }
 const source=B.build(),g=B.graph(),shims=require('../campaign/offline/runtime/shims.cjs');
 const {isProxy}=shims(hash).modules['node:util'].types;
 A(!isProxy({x:[1]}));A(isProxy(new Proxy({},{})));A(isProxy({get x(){throw Error('accessor')}}));
 const z=shims(hash).modules['node:zlib'],pixels=Buffer.alloc(390*276*3,207);
 A.deepEqual(zlib.inflateSync(z.deflateSync(pixels)),pixels);A.equal(z.crc32(pixels),zlib.crc32(pixels));
 A(!/node:(?:fs|sqlite|path|vm)|\bimportScripts\(|\beval\(|\bnew Function\(|\/private\//.test(source));
 const {commands,heads,views}=reference(),script=fixture()+'\n;('+trial+')()';
 const browser=await require('playwright').chromium.launch({executablePath:process.env.CHROMIUM||'/tmp/chromium',args:['--disable-background-networking','--no-sandbox']});
 try{
  const context=await browser.newContext({offline:true,viewport:{width,height:640}});
  const page=await context.newPage(),requests=[];
  // Local, fulfilled origin for IndexedDB. No listening socket or HTTP.
  await page.route('https://fixture.invalid/',route=>route.fulfill({contentType:'text/html',body:'<!doctype html>'}));
  await page.goto('https://fixture.invalid/');
  page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(1)});
  const run=input=>page.evaluate(drive,{script,input});
  const first=await run({files:table(),commands:commands.slice(0,-1),generation});
  if(first.error)throw Error(first.error);
  const last=await run({files:table(),commands:commands.slice(-1),generation,recovery});
  if(last.error)throw Error(last.error);
  A.deepEqual([...first.heads,...last.heads],heads);A.deepEqual([...first.views,...last.views],views);
  A.equal(last.raw,first.raw);A.equal(last.status.pending,4);A.equal(requests.length,0);
  const result={task:'1.3',environment:'offline Chromium classic workers, desktop only',version:browser.version(),width,
   productionBytes:Buffer.byteLength(source),sha256:hash(source),modules:g.sources.size,
   reference:'Node current reader, full views and heads identical',cases:['new two actors','legal measured step','pending Mage Armor','confirmed personal buff','cold resume','duplicate','stale choice','wrong generation','zlib roundtrip','graphics negotiated','1024 page','IndexedDB commit barrier'],
   pending:last.status.pending,storedBytes:Buffer.byteLength(last.raw),firstPacketBytes:last.packetSize,
   storage:'IndexedDB across terminated workers',timesMs:{initAndCommands:first.times,coldAndResume:last.times,transaction:first.writes},networkRequests:requests.length};
  if(recovery)result.cases.splice(2,2,'False Life prompt','confirmed die and cost','wrong receipt withheld','cold receipt recovers same die');
  console.log(JSON.stringify(result,null,2));
 }finally{await browser.close()}
}
module.exports={fixture,table,reference,generation,play};
if(require.main===module)main().catch(e=>{console.error(e.stack.slice(0,1300));process.exitCode=1});
