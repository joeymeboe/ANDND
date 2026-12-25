// Original public two-bank fixture. Interrupt its paid one-way lift with a
// scheduled event and compare the saved UI to an uninterrupted rules run.
'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const a=require('node:assert/strict'),{pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const {area:original}=require('../room-layout.cjs');
const {Area:A,AreaPlay:P}=require('../../campaign/game-runtime.cjs');
const {digest,...doc}=structuredClone(original);
doc.journey.events=[{...doc.journey.events[0],at:15}];
const area=A.read(A.pack(doc)),changed=A.read(A.pack({...doc,revision:doc.revision+1}));
const file=path.resolve(process.argv[2]||'ANDND-Play.html'),out=process.argv[3];
const hash=data=>createHash('sha256').update(data).digest('hex');
const report={html:hash(fs.readFileSync(file)),area:area.digest,transitions:[]};
let stage='';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
 try{
   report.browser=browser.version();
   console.log('Offline Chromium',report.browser,'· HTML',report.html,'· public area',area.digest);
   for(const [actor,width,height] of [['hero',360,740],['ally',844,390]]){
     const p=await browser.newPage({offline:true,isMobile:true,hasTouch:true,reducedMotion:'reduce',viewport:{width,height}});
     p.setDefaultTimeout(7200);const errors=[];
     p.on('pageerror',e=>errors.push(e.name));p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push('network')});
     const state=()=>p.evaluate(()=>AreaUI.vault.current.play);
     const tap=id=>p.locator('#'+id).tap();
     const ready=()=>p.waitForFunction(()=>AreaUI.screen==='read'&&!!AreaUI.vault.current.play);
     stage=actor+' prepare';
     const params={play:(actor==='hero'?'a':'b').repeat(24),seed:1832,rng:2};
     let ref=P.create(area,params),last;
     await p.goto(pathToFileURL(file).href);
     await tap('beginQuest');
     await p.evaluate(({raw,params})=>{
       const a=Area.read(raw),v=AreaStore.open();
       v.commit(AreaStore.add(v.data,{area:a,play:AreaPlay.create(a,params),board:null,draft:''}));
     },{raw:A.canonical(area),params});
     await p.reload();await ready();a.deepEqual(await state(),ref);
     async function act(verb,id){
       stage=actor+' '+verb+' '+(id||'');
       const cmd={verb,...(id?{id}:{})},opts=P.options(area,ref);
       last=P.request(area,ref,cmd);
       ref=P.step(area,ref,last);
       const button=verb==='switch'?'actor-ally':verb==='group'?'areaGroup':
         'choice-'+opts.findIndex(c=>c.verb===verb&&(!id||c.id===id));
       await tap(button);await p.waitForFunction(n=>AreaUI.vault.current.play.revision===n,ref.revision);
       a.deepEqual(await state(),ref);
     }
     async function checkpoint(name){
       stage=actor+' '+name;
       const before=await p.evaluate(async({changed,cmd})=>{
         const v=AreaUI.vault,s=v.current,version=v.revision;
         const previous=JSON.stringify(localStorage),raw=await AreaStore.backup(s);
         const copy=await AreaStore.restore(raw,undefined,[s.area]);
         if(Area.canonical(copy)!==Area.canonical(s))throw Error('Portable save drift');
         const bad=JSON.parse(raw);
         if(bad.encoding!=='base64')throw Error('Expected small portable save');
         const encode=obj=>btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(obj))));
         const invalid=await Promise.all([
           ['version',raw,[Area.read(changed)]],
           ['corrupt',JSON.stringify({...bad,checksum:'0'.repeat(64)}),[s.area]],
           ...['fare','position','time','region'].map(which=>{
             const payload=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(bad.data),ch=>ch.charCodeAt(0))));
             const q=payload.play;
             if(which==='fare')q.owners['north.ticket']=q.owners['north.ticket']===null?q.actor:null;
             if(which==='position')q.positions[q.actor].q+=1;
             if(which==='time')q.elapsed+=45;
             if(which==='region')q.at[q.actor]=q.at[q.actor]==='south.porch'?'north.start':'south.porch';
             const data=encode(payload),checksum=Area.hash('base64\n'+data);
             return [which,JSON.stringify({...bad,data,checksum}),[s.area]];
           })
         ].map(async([name,example,known])=>{
           try{await AreaStore.restore(example,undefined,known);return false}catch{return name}
         }));
         if(!invalid.every(Boolean))throw Error('Accepted invalid restore '+JSON.stringify(invalid));
         // Re-submit the original request ID after a simulated lost receipt.
         v.send(cmd);
         if(version!==v.revision||previous!==JSON.stringify(localStorage))throw Error('Prior generations changed');
         return {version,invalid,stored:Area.hash(previous)};
       },{changed:A.canonical(changed),cmd:last});
       await p.reload();await ready();
       const restored=await p.evaluate(()=>({
         version:AreaUI.vault.revision,stored:Area.hash(JSON.stringify(localStorage)),
         mounted:!!Atlas.current,positions:Object.fromEntries([...document.querySelectorAll('.atlas-room [data-unit]')]
           .map(e=>[e.dataset.unit,{q:+e.dataset.q,r:+e.dataset.r}])),
         controls:document.querySelectorAll('.atlas-room canvas').length
       }));
       a.equal(restored.version,before.version);a.equal(restored.stored,before.stored);
       a.deepEqual(await state(),ref);
       const mounted=!ref.pending&&!ref.trip;
       a.equal(restored.mounted,mounted);a.equal(restored.controls,+mounted);
       if(mounted)a.deepEqual(restored.positions,ref.positions);
       const place=ref.at[actor],room=area.rooms.find(r=>r.place===place);
       a.equal(ref.at.hero,ref.at.ally);a.notDeepEqual(ref.positions.hero,ref.positions.ally);
       report.transitions.push({actor,name,place,level:room.level,positions:ref.positions,elapsed:ref.elapsed,
         owner:ref.owners['north.ticket'],revision:ref.revision,hash:A.hash(A.canonical(ref)),generation:before.version,invalid:before.invalid});
     }
     if(actor==='ally')await act('switch');
     await act('take','north.ticket');await act('inspect','north.watch');await act('group');
     await act('go','north.climb');await checkpoint('upper landing');
     await act('go','link.2');a.equal(ref.elapsed,0);a.equal(ref.owners['north.ticket'],actor);
     a.match(ref.pending.label,/45 seconds.*Spend Pass/);await checkpoint('before payment');
     await act('confirm');a.equal(ref.elapsed,15);a.equal(ref.trip.left,30);a.equal(ref.owners['north.ticket'],null);
     await checkpoint('paid pause');
     await act('resume','link.2');a.equal(ref.elapsed,45);a.equal(ref.at[actor],'south.porch');
     a.equal(ref.owners['north.ticket'],null);a(!P.options(area,ref).some(c=>c.id==='link.2'));
     await checkpoint('opposite bank');
     await act('go','south.path');await act('go','link.1');await act('confirm');
     a.equal(ref.elapsed,165);a.equal(ref.scheduled.length,1);a.equal(ref.at[actor],'north.start');
     a.equal(ref.owners['north.ticket'],null);await checkpoint('return');
     a.deepEqual(errors,[]);await p.close();
     console.log('PASS',actor,width+'×'+height,'five restored boundaries, 15 + 30 s, one pass, 120 s return, 30 rejected imports and five idempotent resubmissions.');
   }
   a.equal(report.html,hash(fs.readFileSync(file)));
   if(out)fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');
 }finally{await browser.close()}
})().catch(e=>{console.error(stage,e);process.exitCode=1});
