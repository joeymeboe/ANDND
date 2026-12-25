// Actual controls drive an isolated Android WebView or the same packaged page in
// Chromium. The only injected capability is a substitute enrolled transport.
// It forwards the app's unmodified commands to a disposable current reader.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),{createHash}=require('node:crypto');
const base=path.resolve(__dirname,'..'),dir=path.join(base,'private/death-house-playthrough/r1');
const release=path.join(base,'private/zerotier44/release98a/campaign');
const load=id=>require(path.join(release,id+'.cjs'));
const desktop=load('session-desktop40'),wire=load('session-zero44').playReply,C=load('game-runtime').Characters;
const sha=b=>createHash('sha256').update(b).digest('hex');
const pin=JSON.parse(fs.readFileSync(path.join(dir,'1.1/build.json')));
const simple=(b,what)=>{if(!b)throw Error(what)};
function bridge(){
  window.ZeroLink={ready:()=>true,cancel(){},send(id,data){
    window.testExchange(id,data).then(raw=>{
      const r=JSON.parse(raw);
      if(r.view)window.testRevision=r.view.revision;
      window.andndZeroReply(id,raw);
    },()=>{window.testWireFailed=true;window.andndZeroReply(id,'')});
    return true;
  }};
}
const ready=async(p,rev)=>{
 await p.waitForFunction(n=>window.testWireFailed||CampaignApp.screen==='sessionRetry'||
    window.testRevision===n&&CampaignApp.screen==='sessionPlay'&&!document.querySelector('.rv-stop:not([hidden])'),rev,{timeout:20000});
 simple(await p.evaluate(()=>!window.testWireFailed&&CampaignApp.screen==='sessionPlay'),'Reader rejected decision');
};
function fileMode(name){
 const dest=path.join(dir,'runs',name);
 fs.mkdirSync(dest,{mode:0o700,recursive:true});return dest;
}
async function run(route,android,runKey){
 const {draft,seed,commands,play:fixture}=require('./house41-routes.cjs').route(route);
 const {create}=require('./house41-create.cjs');
 const key=route+'-'+(android?'android':'browser')+'-'+runKey;
 const where=fileMode(key),session=path.join(where,'journal'),report=path.join(where,'events.jsonl');
 const file=process.env.HOUSE41_HTML||path.join(base,'ANDND-Play.html');
 const build=sha(fs.readFileSync(file));
 simple(pin.versions.some(v=>v.html===build),'Check APK input');
 const dm=load('dm-house43').open(),reader={...dm,start:q=>dm.start({...q,seed})};
 simple(reader.revision===pin.revision&&dm.rules===pin.rules,'Reader pin mismatch');
 const width=route==='A'?320:390,host=desktop.openCampaigns(session,reader,C.house43);
 const saved=load('session-journal40').open(session);
 const event=row=>fs.appendFileSync(report,JSON.stringify(row)+'\n',{mode:0o600});
 let current,slot,device,page,tap,errors=[],seq=0,captures=0,started,first,phase='start';
 let total=0,resumes=0;
 const record=path.join(where,'run.json');
 const write=()=>fs.writeFileSync(record,JSON.stringify({key,build,width,android,total,seq,resumes,captures,phase,errors,slot},null,2),{mode:0o600});
 const transport=(id,data)=>{
   const q=JSON.parse(data);
   if(q.op==='hello')return JSON.stringify({id,status:'ready',rules:1,ruleEffects:1,magic:1,magicMap:1,magicBattle:1,orbit:1,floor:1,stride:1,rolls:1,routine:1});
   simple(['new','choose','resume','rules'].includes(q.op),'Unexpected wire command');
   if(q.op==='new'){
     simple(!slot,'Duplicate creation');
     slot=q.play;
     if(JSON.stringify(q.draft)!==JSON.stringify(draft)){
       fs.writeFileSync(path.join(where,'draft-diff.json'),JSON.stringify([q.draft,draft]),{mode:0o600});
       assert.deepStrictEqual(q.draft,draft);
     }
   }
   simple(slot===q.play,'Wrong slot');
   // The reader binds random results to both ID and seed. Map the fresh
   // disposable bookmark to the reference ID in this isolated host only.
   const raw=wire(host,id,{...q,play:fixture}),r=JSON.parse(raw);simple(r.status==='ok','No view');
   current=r.view;
   if(q.op!=='resume'){first??=Date.now();total++}
   return raw;
 };
 async function start(reset){
   if(android)device=await require('./house41-android.cjs').open({width,reset});
   else{
     const {chromium}=require('playwright');
     const context=await chromium.launchPersistentContext(path.join(where,'browser'),{executablePath:process.env.CHROME||'/tmp/chromium',
       offline:true,isMobile:true,hasTouch:true,viewport:{width,height:width===320?700:844},
       args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
     const p=context.pages()[0]||await context.newPage();
     device={page:p,tap:node=>(typeof node==='string'?p.locator(node):node).tap(),screenshot:()=>p.screenshot(),close:()=>context.close()};
   }
   page=device.page;tap=device.tap;
   page.setDefaultTimeout(10000);
   page.on('pageerror',e=>errors.push(e.name));
   await page.exposeFunction('testExchange',transport);
   await page.addInitScript(bridge);
   if(android)await page.reload();
   else await page.goto(pathToFileURL(file).href);
   await page.waitForFunction(()=>DMConnect.linked());
 }
 async function capture(name){
   fs.writeFileSync(path.join(where,name+'.png'),await device.screenshot(),{mode:0o600});captures++;
 }
 async function reopen(){
   const before=saved.read(fixture),rev=before.revision;
   await device.close(); await start(false);
   await tap('#session-resume-0');await ready(page,rev);
   assert.deepStrictEqual(saved.read(fixture),before);
   resumes++;event({resume:true,rev,width,actor:current.actor});
 }
 async function select(c){
   const v=current,matches=v.actions.filter(a=>a.verb===c.verb&&a.label===c.label);
   simple(v.actor===c.actor&&matches.length===c.count,'Visible offer mismatch');
   const a=matches[c.index],i=v.actions.indexOf(a);
   let node=page.locator('#session-action-'+i);
   if(await node.count()&&await node.evaluate(n=>n.hidden)){
     if(c.verb==='confirm'&&await page.locator('.roll-prompt .ar-main').isVisible())node=page.locator('.roll-prompt .ar-main');
     else{
       const at=v.frame?.portals.findIndex(row=>row.choice===a.id);
       simple(at>=0,'Missing action label');node=page.locator('.rv-actions button').nth(at);
     }
   }else{
     const parent=node.locator('xpath=ancestor::details[not(@open)]/summary');
     if(await parent.count())await tap(parent.first());
   }
   await tap(node);
   if(c.roller)await tap('#session-roller-current');
   if(c.advance){
     await tap('#session-growth-review');
     await page.locator('#session-growth-confirm').waitFor();
     await capture(c.checkpoint+'-review');
     await tap('#session-growth-confirm');
   }
 }
 try{
   if(fs.existsSync(record)){
     const prev=JSON.parse(fs.readFileSync(record));
     simple(prev.build===build&&prev.slot&&prev.phase!=='done','Unusable previous run');
     ({slot,seq,total,resumes,captures}=prev);const rev=saved.read(fixture).revision;
     await start(false);await tap('#session-resume-0');await ready(page,rev);
     seq=commands.findIndex(c=>c.expected.revision>rev);simple(seq>=0,'No unfinished step');
     resumes++;
   }else{
     await start(true); await create(page,draft,tap);await ready(page,0);await capture('start');
   }
   const visited=new Set(),observed=new Set();
   for(;seq<commands.length;seq++){
     const c=commands[seq];phase=c.checkpoint;
     if(c.auto&&c.expected.revision===current.revision)continue;
     simple(!c.auto||c.auto!=='passage','Extra confirmation');
     const following=commands[seq+1],cross=following?.auto==='passage',end=cross?following:c;
     const e=end.expected,rev=e.revision,actor=current.actor;
     started=Date.now();first=null;
     await select(c);
     await ready(page,rev);
     const elapsed=Date.now()-started;
     simple(!errors.length&&current.actor===e.actor&&current.pending===e.pending&&current.place===e.place&&
       current.sheet.level===e.level&&!!current.outcome===e.complete,'Checkpoint mismatch');
     const newPlace=!visited.has(current.place);visited.add(current.place);
     const visual=current.encounter?'battle':c.advance?'level':c.roll?'roll':c.verb;
     const shot=newPlace||c.milestone||e.complete||!observed.has(visual);
     if(shot){await capture(c.checkpoint);observed.add(visual)}
     event({checkpoint:c.checkpoint,rev,width,actor,verb:c.verb,elapsed,first:first-started,shot:!!shot,place:sha(current.place),
       battle:current.encounter,level:current.sheet.level,pending:current.pending,ended:e.complete,passage:cross});
     if(seq%10===0||e.complete){write();console.log('Step',phase,rev,'captures',captures)}
     if(route==='B'&&(c.milestone==='pending'||c.milestone==='decision'||c.advance&&current.sheet.level===2))await reopen();
     if(process.env.HOUSE41_LIMIT&&rev>=Number(process.env.HOUSE41_LIMIT)){write();return}
   }
   simple(current.outcome&&!current.actions.length,'Conclusion missing');
   await reopen();simple(!!current.outcome,'Conclusion lost');phase='done';write();
   console.log('PASS',key,'decisions',total,'reopens',resumes,'captures',captures);
 }catch(e){
   write();if(page)await capture('blocked-'+phase).catch(()=>{});
   fs.writeFileSync(path.join(where,'blocked.txt'),String(e.stack).slice(0,2400),{mode:0o600});
   console.error('Held at',phase,'rev',current?.revision,'UI errors',errors.length,e.name,e.stack?.match(/house41-play.cjs:\d+/g)?.slice(0,3));process.exitCode=1;
 }finally{await device?.close();saved.close();host.close()}
}
module.exports={bridge,run};
if(require.main===module){
 const [r,mode,id]=process.argv.slice(2);
 simple(['A','B'].includes(r)&&['android','browser'].includes(mode)&&/^[a-z0-9]+$/.test(id),'Use A or B, android or browser, unique run key');
 run(r,mode==='android',id).catch(e=>{console.error(e.name,e.stack?.match(/house41-[a-z]+.cjs:\d+/g));process.exitCode=1});
}
