// #41 + #42. Only the disposable API 35 runner supplies this environment.
// Neither the native package nor the observed worker accepts a test command.
'use strict';
const A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process'),{createHash}=require('node:crypto');
const base=process.env.ANDND_NATIVE_54,root=path.resolve(__dirname,'../..');
A(/^\/tmp\/andnd-native54-[A-Za-z0-9]{6}$/.test(base)&&fs.realpathSync(base)===base&&fs.statSync(base).uid===process.getuid());
A.equal(process.env.ANDROID_SERIAL,'emulator-5684');A.equal(process.env.ANDROID_ADB_SERVER_PORT,'5184');
const fixture=path.join(base,'fixture.apk'),pins=require(base+'/inputs.json');
const work=path.join(root,'private/house-parity-v2');
const sha=b=>createHash('sha256').update(b).digest('hex');
const digest=x=>sha(JSON.stringify(x));
const save=(file,obj)=>{fs.writeFileSync(file+'.tmp',JSON.stringify(obj,null,2)+'\n',{mode:0o600});fs.renameSync(file+'.tmp',file)};
const get=n=>require(base+'/isolated/desktop/campaign/'+n+'.cjs');
const pack=get('offline/pack/index'),contents=pack.compile(),{manifest}=contents;
A.equal(manifest.generation,pins.artifacts.generation);
const dm=get('dm-house43').open(),runtime=get('game-runtime'),engine=get('offline/sync/engine').bind(dm,manifest.generation);
const {open}=require('../house41-android.cjs'),{route}=require('../house41-routes.cjs');
const metrics=require('./house-metrics.cjs');
const probes=require('./house-probes.cjs');
const {install}=require('../room-journey.cjs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const command=process.argv[2];
function adb(...args){
 return execFileSync(path.join(root,'private/phone/sdk/platform-tools/adb'),['-P','5184','-s','emulator-5684',...args],
  {encoding:'utf8',timeout:25000,maxBuffer:8<<20}).trim();
}
const shell=(...args)=>adb('shell',...args);
function guard(){
 A.equal(adb('emu','avd','name').split(/\r?\n/)[0],'ANDND_AUDIT54');
 A.equal(shell('getprop','ro.kernel.qemu'),'1');A.equal(shell('getprop','ro.build.version.sdk'),'35');
 A.equal(shell('settings','get','global','airplane_mode_on'),'1');
}
// Use the legacy synthetic fixture's one-shot seed, delivered at the entropy
// boundary before New. No script or data is substituted in either APK asset.
function seedSource(seed){
 if(globalThis.testEntropy)return false;
 const random=crypto.getRandomValues.bind(crypto);
 globalThis.testEntropy={count:0};
 crypto.getRandomValues=function(bytes){
   if(bytes.byteLength===4&&!testEntropy.count){
    testEntropy.count++;
    new DataView(bytes.buffer,bytes.byteOffset,4).setUint32(0,seed);
    return bytes;
   }
   return random(bytes);
 };
 return true;
}
function observe({play,online}){
 const f=window.fixture={online,replies:[],ops:[],taps:[],inputs:[],errors:[],draws:[],seen:0};
 const random=crypto.getRandomValues.bind(crypto);
 document.addEventListener('pointerdown',e=>{if(e.isTrusted)f.inputs.push({at:performance.now(),type:e.pointerType})},true);
 const audio=globalThis.AudioBufferSourceNode?.prototype;
 if(audio){
   const start=audio.start;
   audio.start=function(...args){const r=Reflect.apply(start,this,args);if(this.context.state==='running')f.sounds=(f.sounds??0)+1;return r};
 }
 let newGame=false;
 document.addEventListener('click',e=>{
  if(e.target.closest('#session-start')&&e.isTrusted)newGame=true;
  f.taps.push({trusted:e.isTrusted,id:e.target.closest('button')?.id||e.target.tagName,at:performance.now()});
 },true);
 crypto.getRandomValues=function(bytes){
  const a=random(bytes);
  if(newGame&&bytes.length===20){
   a.set(play.match(/../g).map(s=>parseInt(s,16)));newGame=false;f.seen++;
  }
  return a;
 };
 const native=Worker;
 window.Worker=class extends native {
  constructor(...args){
   super(...args);
   if(String(args[0])!=='/house-worker.js'||args[1]?.name)return;
   this.addEventListener('error',()=>f.errors.push('worker'));
   this.addEventListener('message',({data:d})=>{
    if(d.status)f.status=d.status;
    if(d.saveState===true){f.saves??=[];f.saves.push([performance.now(),d.status.saving,!!d.status.saveError]);return}
    if(d.ok===false)f.errors.push(d.reason||d.error||'reply');
    if(!d.value?.stamp)return;
    const v=f.view=d.value;
    f.replies.push({id:d.id,t:performance.now(),stamp:v.stamp,revision:v.revision,actor:v.actor,
     pending:!!v.pending,encounter:!!v.encounter,level:v.sheet?.level,trail:(v.trail||[]).map(i=>[i.revision,i.stamp])});
    roomJourney.received({value:v,proof:v.stamp});
   });
  }
  postMessage(m,...rest){
   if(m.op==='play')f.ops.push({id:m.id,request:m.command,at:performance.now()});
   return super.postMessage(m,...rest);
  }
 };
 window.ZeroLink={ready:()=>true,cancel(){},send(id,raw){
  if(!f.online){f.attempts??=[];f.attempts.push(JSON.parse(raw).op);return false}
  window.houseExchange(raw).then(r=>window.andndZeroReply(id,r?JSON.stringify({...r,id}):''),()=>{f.errors.push('exchange')});
  return true;
 }};
}
function context(name,mode,resume=false){
 const plan=route(name),width=name==='A'?320:390;
 const id=mode+'-'+name,latest=path.join(base,id+'.json');
 const dir=resume?require(latest).dir:fs.mkdtempSync(work+'/'+id+'-');
 A(dir.startsWith(work+'/')&&fs.realpathSync(dir)===dir);
 const file=key=>path.join(dir,key);
 const report=resume?require(file('run.json')):{id,width,pins,apk:sha(fs.readFileSync(fixture)),events:[],starts:[],shots:[],reopens:[],stats:{chunks:0,acks:0,requests:0},errors:[]};
 A.equal(report.apk,sha(fs.readFileSync(fixture)));
 if(resume){(report.previous??=[]).push(report.errors);report.errors=[];report.diagnosticResume=true}
 save(latest,{dir});
 const desktop=file('desktop');fs.mkdirSync(desktop,{recursive:true,mode:0o700});
 const peer=get('offline/sync/desktop').open({directory:desktop,dm,generation:manifest.generation});
 const host=get('session-desktop40').openCampaigns(desktop,dm,runtime.Characters.house43);
 const backed=new Map();
 const api={name,mode,dir,plan,width,report,desktop,host,peer,file,get,engine,dm,runtime,manifest,save,sha,digest,shell,adb,guard,sleep,online:mode==='linked',
  saveRun(){save(file('run.json'),report)},
  async shot(key){
    const {page,device}=api;
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const png=await device.screenshot(),filename=String(report.shots.length).padStart(3,'0')+'-'+key+'.png';
    fs.writeFileSync(file(filename),png,{mode:0o600,flag:'wx'});
    report.shots.push({key,file:filename,hash:sha(png),width:png.readUInt32BE(16),height:png.readUInt32BE(20)});
  },
  exchange(q){
   const s=report.stats;
   if(api.serviceDown){s.unreachable=(s.unreachable||0)+1;return null}
   if(q.op==='dm-review'&&mode==='flight'){
     const v=api.host.handle({op:'resume',play:q.play,width},true,2);
     A.equal(q.actor,v.actor);A.equal(q.stamp,v.stamp);
     const current=api.host.dmSnapshot(q.play,true);
     A(current&&current.scope.stamp===q.stamp&&current.scope.actor===q.actor&&
       current.scope.revision===v.revision&&current.facts.length>0);
     A(current.facts.every(f=>f.audience.includes(q.actor)));
     A(current.actions.every(x=>v.actions.some(y=>x.choice===y.id&&x.verb===y.verb)));
     report.context={facts:current.facts.length,actions:current.actions.length,
       revision:current.scope.revision,actor:q.actor,stamp:q.stamp};
     s.reviews=(s.reviews||0)+1;
     return {status:'dm',dm:{state:'unavailable',used:false}};
   }
   if(q.op==='hello')return {status:'ready',sync:2,batch:1,snapshot:q.snapshot===1&&!api.batchOnly?1:0,manifest,dm:48,ruleEffects:1,rules:1,routine:1,rolls:1,magic:1,magicMap:1,magicBattle:1,orbit:1,floor:1,stride:1};
   if(q.op==='house-read'){
    const chunks=[];A(q.count>=1&&q.count<=16&&q.generation===manifest.generation);
    for(let off=q.offset;off<manifest.size&&chunks.length<q.count;off+=manifest.chunkSize)chunks.push(pack.chunk(contents,q.generation,off));
    s.chunks+=chunks.length;
    return {status:'house',chunks};
   }
   if(q.op==='sync'){
    s.requests++;const sync=api.peer.handle(q),k=q.kind+'/'+sync.state;
    s.types??={};s.types[k]=(s.types[k]||0)+1;
    if(['backed','ack','batch'].includes(sync.state)){
     s.acks++;
     if(sync.state==='backed'){
      const data=backed.get(q.transfer)||{count:0,revision:sync.revision,bytes:0};
      A.equal(data.revision,sync.revision);
      data.count++;data.bytes+=q.data.length;backed.set(q.transfer,data);
      s.confirmed=backed.size;s.maxRepeat=Math.max(s.maxRepeat??0,data.count-1);
      if(data.count>1)s.repeatedChars=(s.repeatedChars??0)+q.data.length;
     }
     if(api.drop&&sync.state==='backed'){
      api.drop=false;api.serviceDown=true;
      report.lost={kind:q.kind,revision:sync.revision,stamp:sync.after,play:q.play};
      return null;
     }
    }
    return {status:'sync',sync};
   }
   throw Error('Unapproved transport '+q.op);
  },
  async measure(phase){
   if(mode==='practice')return;
   const t=performance.now(),m=await metrics.sample(shell);
   (report.samples??=[]).push({...m,phase,spanMs:Math.round(performance.now()-t)});
  },
  async close(){
   if(!api.device)return;
   const {page}=api;
   const summary=await page.evaluate(()=>({taps:fixture.taps,inputs:fixture.inputs,sounds:fixture.sounds||0,attempts:fixture.attempts??[],errors:fixture.errors,
    saves:fixture.saves,ops:fixture.ops.map(o=>[o.id,o.request.op,o.at]),replies:fixture.replies})).catch(()=>null);
   save(file('backups.json'),[...backed.values()]);
   if(summary)save(file('activity-'+report.starts.length+'.json'),summary);
   if(mode!=='practice'){
    const stamp=await page.evaluate(()=>globalThis.__qa42Window?.()).catch(()=>null),
          writes=await api.worker?.evaluate(()=>globalThis.__qa42Store?.()).catch(()=>null);
    report.starts.at(-1).measured=metrics.timings(stamp,writes);
   }
   await api.device.close().catch(()=>{});api.device=null;
  },
  async launch(reset=false,online=api.online,bare=false){
   await api.close();
   const t=performance.now();
   const d=api.device=await open({width,reset}),p=api.page=d.page;
   p.setDefaultTimeout(4500);api.tap=d.tap;
   const start={at:report.events.length,online,reset,native:metrics.launch(d.launch),webview:d.env.webview,openMs:Math.round(performance.now()-t)};
   report.starts.push(start);
   p.on('pageerror',e=>report.errors.push(e.name));
   await p.exposeFunction('houseExchange',raw=>{
    try{return api.exchange(JSON.parse(raw))}
    catch(e){report.errors.push(e.message);throw e}
   });
   await p.addInitScript(install);await p.addInitScript(observe,{play:plan.play,online});
   if(mode!=='practice')await p.addInitScript(probes.pageObserver);
   await p.reload();
   if(bare){
    await p.waitForFunction(()=>typeof DMConnect!=='undefined'&&DMConnect.local&&!DMConnect.local.loading&&DMConnect.phase==='offline');
    A(!await p.evaluate(()=>DMConnect.local.ready));
    start.readyMs=Math.round(performance.now()-t);start.absent=true;
    return;
   }
   await p.waitForFunction(online=>fixture.errors.length||DMConnect.local?.ready&&!DMConnect.local.loading&&DMConnect.linked()===online,online,{timeout:75000});
   start.readyMs=Math.round(performance.now()-t);
   A.deepEqual(report.errors,[]);A.deepEqual(await p.evaluate(()=>fixture.errors),[]);
   const worker=p.workers().find(w=>w.url().endsWith('/house-worker.js'));
   if(worker&&report.events.length===0)start.seam=await worker.evaluate(seedSource,plan.seed);
   api.worker=worker;
   if(worker&&mode!=='practice')await worker.evaluate(probes.workerObserver);
   if((reset||mode==='flight')&&!api.skipLarge&&width===320&&!await p.locator('#areaRoot.ar-large').count()){
    await d.tap('#areaSettings');await d.tap('#toggle-large');await d.back();
   }
   console.log('ready',id,online,start.readyMs,!!worker);
  },
  async ready(after=-1){
   const page=api.page;
   await page.waitForFunction(n=>fixture.errors.length||CampaignApp.screen==='sessionRetry'||
    (['sessionPlay','sessionJournal'].includes(CampaignApp.screen)&&fixture.view?.revision>n&&!document.querySelector('.rv-stop:not([hidden]):enabled')),after,{timeout:18000});
   const result=await page.evaluate(()=>({errors:fixture.errors,screen:CampaignApp.screen,revision:fixture.view?.revision,status:fixture.status}));
   A(['sessionPlay','sessionJournal'].includes(result.screen));A.deepEqual(result.errors,[]);A(result.revision>after);
   return result.revision;
  },
  async diagnose(err){
   const p=api.page;
   const lines=String(err.stack).slice(0,3400);
   report.errors.push(lines);
   if(p){
    await api.shot('hold').catch(()=>{});
    const details=await p.evaluate(()=>({
      buttons:[...document.querySelectorAll('button:not(:disabled),select,summary')].filter(e=>e.getClientRects().length).map(e=>[e.id,e.className,e.textContent.slice(0,100)]),
      screen:CampaignApp.screen,errors:fixture.errors,view:fixture.view?.actions?.map(({verb,label})=>[verb,label]),
      revision:fixture.view?.revision,ops:fixture.ops.slice(-4).map(o=>o.request.op),
      worker:fixture.status,local:!!DMConnect.local?.ready,phase:DMConnect.phase
    })).catch(()=>null);
    save(file('hold.json'),{lines,details});
   }
   console.log('HOLD',id,path.basename(dir),err.name,lines.match(/[\w-]+\.cjs:\d+/g)?.slice(0,3));
  }};
 return api;
}
async function main(){
 guard();
 if(command==='--house-v2')require('./house-catalog.cjs').lookup(pins.artifacts,true);
 const keys=command==='--house-v2'?['linked-A','linked-B','air-A','air-B','flight-A','flight-B','extras-A','extras-B']:[command];
 for(const key of keys){
  const m=/^(linked|air|flight|practice|extras)-([AB])(-resume)?$/.exec(key);A(m);
  const ctx=context(m[2],m[1],!!m[3]);
  console.log('Case',path.basename(ctx.dir));
  try{
   if(ctx.mode==='flight')await require('./house-flight.cjs').run(ctx);
   else await require('./house-controls.cjs').run(ctx,!!m[3]);
   console.log('PASS',ctx.report.id,ctx.report.events.length);
  }catch(e){await ctx.diagnose(e);process.exitCode=1;break}
  finally{await ctx.close();ctx.saveRun();ctx.host.close();ctx.peer.close()}
 }
}
if(require.main===module)main().catch(e=>{console.error(e.name,e.stack?.match(/[\w-]+\.cjs:\d+/g)?.slice(0,4));process.exitCode=1});
