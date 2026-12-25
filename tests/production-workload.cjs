// One bounded offline trace. Launch an empty profile from a pinned public payload.
// No data from a phone, development saves, desktop keyring or DM host is read.
'use strict';
const assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process'),{pathToFileURL}=require('node:url');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const version=process.argv.includes('--candidate31')?'0.31':process.argv.includes('--candidate30')?'0.30':process.argv.includes('--candidate27')?'0.27':process.argv.includes('--candidate25')?'0.25':'0.23';
const [apk,game]=require('./production-dm-releases.cjs')[version];
const commands=['#beginQuest','#pause','#adventures','#beacon','.sq-board [data-q="0"][data-r="0"]',
 '[data-sq=go-enter]','[data-sq=go-leave]','[data-sq=engage]','[data-tac=spells]',
 '[data-do=spell][data-id=magic-missile]','[data-do=cast]','.t-field .sq-cell[data-unit=guardian]',
 '[data-tac=confirm]','[data-tac=end]'];
// Reviewed offline reference from Square.step and AreaPlay.step. No timestamps,
// camera, generated play IDs or live telemetry are part of the board payload.
const expected=[
 ['start',4,0,'ce8933cf5b9a3663551c8a24f2899e2aeef3c8a9d27bd73a6782663fc233ca3b'],
 ['idle',4,0,'ce8933cf5b9a3663551c8a24f2899e2aeef3c8a9d27bd73a6782663fc233ca3b'],
 ['walk',5,2,'b5a4e5ba91ff89e149ab1c4a204e9e9d247f614516b64614b72acb7fdecb7905'],
 ['inside',6,4,'07eb3c6c186d20e35025d3817f58a7ed60974ec2fab515abf80d899da8562b71'],
 ['return',7,5,'31c2fd6f5cae57b7f0ca675635d8d04212bbc1572ed0b8539060ab3e35e2e9d0'],
 ['engage',8,6,'f0d8620804ed4241e2bc00aad4ca33768c4291924f268cc7f1debec9117ba62a'],
 ['aim',11,7,'549419e232f5c08846ac73c7d0db7f4f5009ee290c858928212d6ae2508c017d'],
 ['target',12,8,'2fb49768e48c049bda5255fd3ea15b1b18124db03bf48700e9e8e74f47129c23'],
 ['cast',13,9,'3b8e9076874b46a4976210002eae700aa3d3d0f6e892308ae33200bba99af081'],
 ['handoff',14,10,'a583d7c0d10ea7191bddb4a92c5523a66e0bfcec268cb595963edeecfbf88429'],
 ['resume',14,10,'a583d7c0d10ea7191bddb4a92c5523a66e0bfcec268cb595963edeecfbf88429'],
 ['restore',5999,5999,'86159fd1774ff7e917f815160731fc728373d927b5f7d1ff6d0462b34f7705fc'],
 ['confirm',6000,6000,'4207f79b3221662a34f4df9171d2951b99916dd34174980efe2792156908e38a']
];
const positive=x=>Number.isFinite(x)&&x>0;
const p95=arr=>[...arr].sort((a,b)=>a-b)[Math.ceil(arr.length*.95)-1];
function validate(t){
 assert.equal(t.game,game);assert.equal(t.seed,1832);
 assert.deepEqual(t.checkpoints.map(s=>[s.label,s.inputs,s.rev,s.sha]),expected);
 for(const s of t.checkpoints)assert(positive(s.atMs)&&positive(s.heapBytes)&&positive(s.vaultBytes)&&s.vaultBytes<=2097152);
 assert.equal(t.inputMs.length,14);
 assert(t.inputMs.every(ms=>Number.isFinite(ms)&&ms>=0));
 assert(t.framesMs.length>=8&&t.framesMs.length<=3600&&t.framesMs.every(positive));
 for(const n of ['launchMs','boardMs','restoreMs','fileBytes','peakSampledHeapBytes','probeBatchMs','idleMs','hiddenMs'])
   assert(positive(t[n]),n);
 assert(t.fileBytes<=2097152);assert.equal(t.idleClears,0);assert.equal(t.hiddenClears,0);
 assert(t.idleMs>=450&&t.hiddenMs>=200);
 assert(t.calibration.delayedMs>=75&&t.calibration.delayedMs>=t.calibration.usualMs+20);
 assert.equal(t.calibration.deltaBytes,4096);
 assert.equal(t.commits.length,13);
 assert(t.commits.every(c=>positive(c.atMs)&&positive(c.bytes)&&Number.isFinite(c.writeMs)&&c.writeMs>=0));
 assert.equal(t.inputP95Ms,p95(t.inputMs));assert.equal(t.frameP95Ms,p95(t.framesMs));
}
function audit(t){
 validate(t);
 for(const change of [r=>r.inputMs.pop(),r=>r.framesMs=[],r=>r.checkpoints[6].sha='changed',
   r=>r.commits.pop(),r=>r.calibration.delayedMs=5,r=>r.calibration.deltaBytes--,r=>delete r.checkpoints[0].heapBytes]){
   const clone=structuredClone(t);change(clone);assert.throws(()=>validate(clone));
 }
 console.error('PASS deterministic route and seven trace rejection probes');
}
async function trace(page,url){
 const p=page,errors=[];
 p.on('pageerror',()=>errors.push('page'));
 p.on('request',r=>{if(r.url()!==url&&!/^(data|blob):/.test(r.url()))errors.push('external')});
 p.setDefaultTimeout(8000);
 await p.addInitScript(()=>{
   const rnd=crypto.getRandomValues.bind(crypto);
   crypto.getRandomValues=a=>a instanceof Uint32Array&&a.length===1?(a[0]=1832,a):rnd(a);
   const read=()=>performance.now(),heap=()=>performance.memory.usedJSHeapSize;
   const trace=window.probe29={inputMs:[],framesMs:[],clears:0,commits:[],peakSampledHeapBytes:0,start:true};
   const clear=WebGLRenderingContext.prototype.clear;
   WebGLRenderingContext.prototype.clear=function(...args){
     if(this.canvas.closest('.sq-board,.t-field'))trace.clears++;
     return clear.apply(this,args);
   };
   const write=Storage.prototype.setItem;
   Storage.prototype.setItem=function(k,v){
     const start=read(),result=write.call(this,k,v),end=read();
     if(/^(?:andnd\.area\.v1|test29)\.[01]$/.test(k))trace.commits.push({atMs:start,writeMs:end-start,bytes:new Blob([v]).size});
     return result;
   };
   function probe(){
     const now=read();
     trace.peakSampledHeapBytes=Math.max(trace.peakSampledHeapBytes,heap());
     return now;
   }
   let prev=0;
   function sample(){
     if(!trace.start||trace.framesMs.length>=3600)return;
     const now=probe();
     if(prev&&now>prev)trace.framesMs.push(now-prev);
     prev=now;requestAnimationFrame(sample);
   }
   requestAnimationFrame(sample);
   trace.input=kind=>{
     const handler=()=>{
       const now=read();
       if(trace.inputMs.length===3)trace.boardStart=now;
       requestAnimationFrame(()=>trace.inputMs.push(read()-now));
     };
     window.addEventListener(kind,handler,{capture:true,once:true});
   };
   trace.calibrate=async()=>{
     trace.start=false;
     const frame=()=>new Promise(done=>requestAnimationFrame(()=>done(read())));
     let time=await frame();const base=[];
     for(let i=0;i<7;i++){const next=await frame();base.push(next-time);time=next}
     // Intentionally delay one callback after the route. Never include this
     // in latency statistics, and never run this block in the application.
     const until=read()+80;while(read()<until){}
     const delayedMs=(await frame())-time;
     const first=new File(['a'.repeat(1024)],'fixture');
     const second=new File([first,'木'.repeat(1365)+'x'],'fixture');
     const begin=read();for(let i=0;i<10000;i++)probe();
     return {probeBatchMs:read()-begin,calibration:{usualMs:base.sort((a,b)=>a-b)[3],delayedMs,deltaBytes:second.size-first.size}};
   };
 });
 await p.goto(url);await p.waitForSelector('#beginQuest');
 const t={game,seed:1832,launchMs:await p.evaluate(()=>performance.now()),checkpoints:[]};
 const step=async i=>{
   const key=i===4||i===11;
   await p.evaluate(kind=>probe29.input(kind),key?'keydown':'click');
   const el=p.locator(commands[i]).first();
   if(key)await el.press('Enter');else await el.tap();
   await p.waitForFunction(n=>probe29.inputMs.length>=n,i+1);
 };
 const checkpoint=async label=>{
   const point=await p.evaluate(label=>{
     const board=AreaUI.vault.current.board;
     return {label,atMs:performance.now(),inputs:probe29.inputMs.length,rev:board.revision,
       sha:Area.hash(Area.canonical(board)),heapBytes:performance.memory.usedJSHeapSize,vaultBytes:AreaUI.vault.bytes};
   },label);
   t.checkpoints.push(point);
 };
 for(let i=0;i<4;i++)await step(i);
 await p.waitForSelector('.sq-board canvas');
 await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
 t.boardMs=await p.evaluate(()=>performance.now()-probe29.boardStart);
 await checkpoint('start');
 await p.waitForTimeout(1100);
 async function pause(hidden,delay){
   const result=await p.evaluate(async({hidden,delay})=>{
     const at=performance.now(),drawn=probe29.clears;
     if(!drawn)throw Error('No rendered board');
     if(hidden){Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))}
     await new Promise(done=>setTimeout(done,delay));
     const stats=[performance.now()-at,probe29.clears-drawn];
     if(hidden){delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))}
     return stats;
   },{hidden,delay});
   return result;
 }
 [t.idleMs,t.idleClears]=await pause(false,500);
 await checkpoint('idle');
 for(let i=4;i<14;i++){
   await step(i);
   if(i<7)await p.waitForFunction(()=>!AreaUI.vault.current.board.walk);
   const label={4:'walk',5:'inside',6:'return',7:'engage',10:'aim',11:'target',12:'cast',13:'handoff'}[i];
   if(label)await checkpoint(label);
 }
 await p.waitForTimeout(1100);
 [t.hiddenMs,t.hiddenClears]=await pause(true,250);
 await checkpoint('resume');
 Object.assign(t,await p.evaluate(async()=>{
   const extra=await probe29.calibrate();
   return {...extra,inputMs:probe29.inputMs,framesMs:probe29.framesMs,peakSampledHeapBytes:probe29.peakSampledHeapBytes};
 }));
 const story=await p.evaluate(async()=>{
   const area=Area.read(FerryData),A=AreaPlay,S=AreaStore;
   let play=A.create(area,{seed:1832,play:'a3'.repeat(12),rng:2});
   for(let i=0;i<5999;i++)play=A.step(area,play,A.request(area,play,i===5998?{verb:'consult',text:'I climb'}:{verb:'switch'}));
   const slot={play,area,board:null,draft:''},raw=await S.backup(slot),at=performance.now();
   const d={read:i=>localStorage.getItem('test29.'+i)||'',write(i,prior,body){
     if(prior.some((old,index)=>old!==this.read(index)))return false;
     localStorage.setItem('test29.'+i,body);return true;
   }};
   const v=S.open(d),saved=await S.restore(raw,undefined,[area]);
   v.commit(S.add(v.data,saved));
   const fresh=S.open(d),restoreMs=performance.now()-at;
   const point=(label,slot)=>({label,atMs:performance.now(),inputs:slot.play.revision,rev:slot.play.revision,
     sha:Area.hash(Area.canonical(slot.play)),heapBytes:performance.memory.usedJSHeapSize,vaultBytes:fresh.bytes});
   const start=point('restore',fresh.current);
   fresh.send(A.request(area,fresh.current.play,{verb:'confirm'}));
   return {fileBytes:new Blob([raw]).size,restoreMs,points:[start,point('confirm',fresh.current)],commits:probe29.commits};
 });
 t.checkpoints.push(...story.points);
 Object.assign(t,{fileBytes:story.fileBytes,restoreMs:story.restoreMs,commits:story.commits,inputP95Ms:p95(t.inputMs),frameP95Ms:p95(t.framesMs)});
 assert.deepEqual(errors,[]);
 return t;
}
async function run(){
 if(process.argv[2]==='--audit')return audit(JSON.parse(fs.readFileSync(process.argv[3],'utf8')));
 const pkg='ANDND-'+version+'.apk';
 assert.equal(sha(fs.readFileSync(pkg)),apk);
 const html=execFileSync('unzip',['-p',pkg,'assets/ANDND-Play.html'],{maxBuffer:16*1024**2});
 assert.equal(sha(html),game);
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'andnd29-')),file=path.join(temp,'fixture.html');
 fs.writeFileSync(file,html,{mode:0o600});
 const {chromium}=require('playwright');
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-precise-memory-info']});
 try{
   const p=await browser.newPage({isMobile:true,hasTouch:true,offline:true,viewport:{width:320,height:568}});
   const t=await trace(p,pathToFileURL(file).href);
   t.chromium=browser.version();
   console.log(JSON.stringify(t,null,2));audit(t);
 }finally{await browser.close();fs.unlinkSync(file);fs.rmdirSync(temp)}
}
run().catch(e=>{console.error(e.stack);process.exitCode=1});
