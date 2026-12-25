// Paired WebView equivalent with the actual two-file desktop mailbox. Private
// projections stay in an isolated browser. Do not emit page contents on error.
'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {DMLink:L}=require('../campaign/game-runtime.cjs');
const {mailbox}=require('../campaign/dm-desktop.cjs');
const api=require('../campaign/session-desktop40.cjs');
const assert=require('node:assert/strict');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-paired40-'));
let browser,server,stage='initialize',count=0,view,drop=false,replayPage='';
function check(ok){if(!ok)throw Error('Assertion failed')}
async function run(){
 const {observed,journey}=require('./production-journeys40.cjs');
 const creator=fs.readFileSync(process.env.SESSION_HTML||'ANDND-Play.html','utf8').includes('function CampaignCreator(');
 const dm=observed(require('../campaign/dm-session40.cjs').open({creator}));
 const world=require('../campaign/room-session40.cjs').open(dm);
 const folder=path.join(tmp,'mail'),file=n=>path.join(folder,'ANDND-'+n+'.txt');
 fs.mkdirSync(folder,{mode:0o700});
 const code='ab'.repeat(16); // Known disposable local fixture only.
 const key=await L.pairing(code);
 function launch(recovery=false){
   const writes=api.open(path.join(tmp,'db'),dm,world);
   const box=mailbox(folder);
   let capture=false;
   server=api.serve({key,box:{read:box.read,write(body){
     if(capture){capture=false;replayPage=body}
     box.write(body);
   }},recover:recovery?writes.bookmarks()[0].id:null,session:{
     longResume(q){return capture=recovery&&q.op==='resume'},
     close:()=>writes.close(),handle(q){count++;return view=writes.handle(q)}
   }});
 }
 launch();
 browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width:390,height:844}});
 const errors=[];
 p.on('pageerror',()=>errors.push('script'));
 p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push('network')});
 p.setDefaultTimeout(8500);
 await p.exposeFunction('toHost',async raw=>{
   fs.writeFileSync(file('ask'),raw,{mode:0o600});await server.poll();
   return !drop;
 });
 await p.exposeFunction('fromHost',()=>{
   if(replayPage){const first=replayPage;replayPage='';return first}
   return fs.readFileSync(file('reply'),'utf8');
 });
 await p.addInitScript(()=>{
   let selected=false;
   globalThis.DMFolder={choose(){selected=true;setTimeout(()=>dmFolderPicked('ok'),1);return true},
     ready:()=>selected,forget:()=>{selected=false},
     write(id,raw){toHost(raw).then(ok=>dmFolderDone(id,ok?'ok':'error',''));return true},
     read(id){fromHost().then(raw=>dmFolderDone(id,'ok',raw));return true}};
 });
 const tap=async s=>{stage=stage.split(' / ')[0]+' / '+s;await p.locator(s).first().tap()};
 const screen=async name=>{await p.waitForFunction(n=>(typeof CampaignApp!=='undefined'?CampaignApp:AreaUI).screen===n,name);check(!errors.length)};
 const book=async()=>{
   await p.goto(pathToFileURL(path.resolve(process.env.SESSION_HTML||'ANDND-Play.html')).href);
   if(await p.evaluate(()=>typeof CampaignApp==='undefined')){
     await p.evaluate(()=>AreaUI.boot(true));await screen('shelf');await tap('#areaCampaign');
   }
   await screen('sessionHome');
 };
 const pair=async()=>{
   await p.locator('.dm-connect input').fill(code);await tap('.dm-connect .link-gold');
   await p.waitForFunction(()=>DMConnect.linked()&&!document.querySelector('.dm-connect'));
 };
 const choose=async verb=>{
   const index=view.actions.findIndex(a=>a.verb===verb);
   check(index>=0);
   const n=count;
   await tap('#session-action-'+index);await screen(drop?'sessionRetry':'sessionPlay');
   check(count===n+1);
 };
 const surface=async()=>{
   await p.waitForSelector('.rv-action');
   check(await p.evaluate(()=>document.querySelector('.ar-page').scrollWidth<=innerWidth&&
      document.querySelector('.rv-board')?.getBoundingClientRect().width>0));
 };
 const rogue=process.argv.includes('--rogue');
 if(process.argv.includes('--visits')||rogue){
   const outcomes=[];
   const routeSet=rogue?[[0,'rogue',320]]:[[0,'fighter',320],[1,'wizard',390]];
   for(const [index,cls,width] of routeSet){
     stage='creating '+cls;
     await p.setViewportSize({width,height:740});
     await book();await tap('#session-new');await tap('#session-'+cls);
     await tap('#session-preview');await tap('#session-pair');await pair();
     await tap('#session-start');await screen('sessionPlay');
     if(rogue)check(view.sheet.skills.filter(s=>s.includes('Expertise')).length===2);
     const result=await journey({dm,view,lead:cls,choose:async i=>{
       stage=cls+' decision '+view.revision;
       const a=view.actions[i];
       if(a.verb==='go'){
         await surface();
         const n=view.frame.portals.findIndex(x=>x.choice===a.id);
         const before=await p.locator('.rv-board').elementHandle();
         check(n>=0);await p.locator('.rv-action').nth(n).tap();
         await before.waitForElementState('hidden');
         await before.dispose();
       }else{
         if(await p.locator('.cp-moves #session-action-'+i).count())await tap('.cp-moves summary');
         await tap('#session-action-'+i);
       }
       await screen('sessionPlay');
       check(await p.evaluate(()=>document.querySelector('.ar-page').scrollWidth<=innerWidth));
       return view;
     },reopen:async()=>{
       stage=cls+' restart '+view.revision;
       server.close();launch();
       await book();await tap('#session-resume-'+index);await pair();await screen('sessionPlay');
       return view;
     }});
     check(view.outcome&&!view.actions.length);
     outcomes.push(view.outcome);
     console.log('PASS encrypted UI visit,',cls,width,'px,',result.decisions,'decisions,',result.restarts,'cold resumes');
   }
   check(new Set(outcomes).size===routeSet.length&&!errors.length);
   return;
 }
 stage='new character';
 await book();await tap('#session-new');await tap('#session-fighter');
 await p.locator('#session-name').fill('Aster');
 await p.selectOption('#session-background','Scholar');await p.selectOption('#session-kit','great');
 await tap('#session-preview');await screen('sessionReview');
 if(creator){
   await tap('#session-edit-ally');
   await p.selectOption('#session-class','rogue');
   await p.locator('#session-name').fill('Bay');
   await tap('#session-preview');await screen('sessionReview');
 }
 stage='pair';
 await tap('#session-pair');await pair();await tap('#session-start');await screen('sessionPlay');
 stage='first scene';
 check(view.name==='Aster'&&view.revision===0&&view.chart);
 await surface();await tap('.cm-trigger');await tap('.cm-close');
 stage='decision';
 await choose('talk');check(view.pending);
 const hash=L.digest([view.stamp,view.actions]);
 stage='cold restart';
 server.close();launch();
 await p.setViewportSize({width:320,height:640});
 await book();await tap('#session-resume-0');await pair();await screen('sessionPlay');
 check(view.pending&&L.digest([view.stamp,view.actions])===hash);
 await choose('cancel');await choose('group');check(view.grouped);
 const entry=view.place,before=view.revision;
 stage='crossing';
 await surface();await tap('.rv-action');await screen('sessionPlay');
 check(view.place!==entry&&view.revision===before+1);
 stage='lost reply';
 drop=true;await choose('switch');drop=false;
 const pushed=view.revision;
 check(view.actor==='ally');await tap('#session-retry');await screen('sessionPlay');
 check(view.revision===pushed&&view.actor==='ally');
 if(creator)check(view.name==='Bay'&&view.role==='rogue'&&view.sheet.skills.some(x=>x.includes('Expertise')));
 await choose('switch');
 stage='return';
 await surface();await tap('.rv-action');await screen('sessionPlay');
 check(view.place===entry);
 await choose('talk');await choose('confirm');check(!view.pending);
 await tap('#session-journal');await screen('sessionJournal');
 check(view.sheet.level===1&&view.sheet.hp===12&&view.sheet.equipment.length>0);
 await tap('#areaBack');await screen('sessionPlay');
 await tap('#session-home');await tap('#session-unlink');
 check(!await p.evaluate(()=>DMConnect.linked()));
 check(await p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('andnd.campaign')).length===1&&
   /^\["[a-f0-9]{32}"\]$/.test(localStorage.getItem('andnd.campaign.bookmarks.1'))));
 stage='lost phone bookmark';
 const prior=view.stamp;
 server.close();launch(true);
 await p.evaluate(()=>localStorage.removeItem('andnd.campaign.bookmarks.1'));
 await book();await tap('#session-link');await pair();
 const restoreCount=count;
 await tap('#session-recover');
 await p.waitForFunction(()=>document.querySelector('#session-wait')?.textContent.includes('long history'));
 await screen('sessionPlay');check(view.stamp===prior&&count===restoreCount+1);
 await tap('#session-home');check(await p.locator('#session-recover').count()===0);
 await tap('#session-unlink');
 check(errors.length===0);
 console.log('PASS current hero sheet, long replay notice and single-bookmark recovery after losing phone storage');
 console.log('PASS encrypted paired folder, level 1 hero, private room, map, two actors, group travel and return, confirmation, lost acknowledgment, cold restart, 390/320 px');
}
run().catch(e=>{console.error('FAIL',stage,e.name,e.stack?.split('\n').find(x=>x.includes('production-session40.cjs'))?.trim()||'');process.exitCode=1})
 .finally(async()=>{await browser?.close();server?.close();fs.rmSync(tmp,{recursive:true,force:true})});
