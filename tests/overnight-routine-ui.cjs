// A fresh synthetic room per route, using the assembled phone runtime and
// an in-memory desktop. Apply the review patch to temporary copies only.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
function client(dir){
 let html=require('../game/build.cjs').assemble();
 if(html.includes('get routine()')&&html.includes("button('dismiss','Decline suggestion')"))return html;
 const files=['game/session-ui.js','game/zero-link44.js'];
 fs.mkdirSync(path.join(dir,'game'));
 for(const f of files)fs.copyFileSync(path.join(root,f),path.join(dir,f));
 execFileSync('patch',['-p1','--batch','--forward','-i',path.join(root,'evidence/production/spells/overnight/routine-ui/phone.patch')],{cwd:dir});
 for(const f of files){
   const original=fs.readFileSync(path.join(root,f),'utf8'),changed=fs.readFileSync(path.join(dir,f),'utf8');
   assert(html.includes(original));html=html.replace(original,()=>changed);
 }
 return html;
}
const label='Take wine glasses';
async function check(browser,url,width){
 const p=await browser.newPage({viewport:{width,height:width===320?640:844},offline:true,isMobile:true,hasTouch:true});
 const errors=[];p.on('pageerror',e=>errors.push(e));p.setDefaultTimeout(3500);
 await p.addInitScript(label=>{
   const mode=location.hash.slice(1),legacy=mode==='legacy',play='a'.repeat(32),stamp='b'.repeat(64);
   localStorage.clear();localStorage.setItem('andnd.campaign.bookmarks.1',JSON.stringify([play]));
   const pickup={id:'pickup',label,verb:'take',...(!legacy?{routine:true}:{})};
   const spell={id:'spell',label:'Guidance · Choose a target',verb:'ability'};
   const env=window.fx={calls:[],items:0,spent:0,stale:false};
   function scene(){
     const view={stamp,revision:1,actor:'ally',name:'Ada',role:'wizard',place:'Den',text:'Two glasses rest on a table.',
       sheet:{creator:2,level:1,effects:['Resistance · concentrating · 30s left']},facts:[],journal:[],
       actions:[pickup,spell,{id:'switch',verb:'switch',label:'Switch character'}]};
     if(env.items)return {...view,actions:[],text:'Glasses acquired',revision:2,stamp:'c'.repeat(64)};
     if(['marker','tray','stop','ambiguous'].includes(mode)){
       const c=document.createElement('canvas');c.width=240;c.height=152;
       const pen=c.getContext('2d');pen.fillStyle='#193d48';pen.fillRect(0,0,240,152);
       const image=c.toDataURL(),points=[[12,18],[120,76],[40,30]];
       const steps=mode==='stop'?[{actor:0,point:2},{actor:0,point:1}]:[];
       const portals=[{point:1,at:null,steps,choice:pickup.id,label,available:true}];
       if(mode==='ambiguous'){
         const inspect={id:'look',label:'Inspect table',verb:'inspect'};view.actions.push(inspect);
         portals.push({...portals[0],choice:inspect.id,label:inspect.label});
       }
       view.frame={width:240,height:152,actors:[0],portals,views:[{image,points},{image,points}]};
     }
     return view;
   }
   function respond(q){
     env.calls.push(q);
     if(q.op==='hello')return {status:'ready',dm:48,plan:'ready',reasoning:1,...(legacy?{}:{routine:1})};
     if(q.op==='resume')return {status:'ok',view:scene()};
     if(q.op==='dm-review')return {status:'dm',dm:{state:'reviewed',used:false,operation:'3'.repeat(32),
       review:'4'.repeat(64),packet:{question:q.question,facts:[],actions:[label]}}};
     if(q.op==='dm-cancel')return {status:'dm',dm:{state:'cancelled',used:true}};
     if(q.op==='dm-send'&&mode==='cancel')return {status:'dm',dm:{state:'pending',used:true}};
     if(['dm-send','dm-status'].includes(q.op)){
       const a=mode==='target'?spell:pickup;
       return {status:'dm',dm:{state:'complete',used:true,result:{kind:'explain',text:'A suggestion.',
         choice:a.id,label:env.stale?'Changed terms':a.label}}};
     }
     if(q.op!=='choose')throw Error('unexpected op');
     if(q.choice==='pickup'&&q.routine===1){
       env.items++;
       if(mode==='lost')return null;
       return {status:'ok',view:scene()};
     }
     const view={...scene(),revision:2,stamp:'d'.repeat(64),pending:true};
     if(q.choice==='spell')view.actions=[{id:'target',verb:'inspect',label:'Choose Ada as target'}];
     else if(q.choice==='switch')return {status:'ok',view:{...view,actor:'hero',actions:[],pending:false,text:'New actor'}};
     else if(q.choice==='cancel')return {status:'ok',view:scene()};
     else{
       if(q.choice==='confirm')env.spent++;
       view.actions=[{id:'confirm',verb:'confirm',label:'Confirm · '+(legacy?label:'Guidance · Ada · Action · Ends current concentration')},
         {id:'cancel',verb:'cancel',label:'Cancel'}];
     }
     return {status:'ok',view};
   }
   window.localAndroid=true;
   window.ZeroLink={ready:()=>true,cancel(){},send(id,json){
     const reply=respond(JSON.parse(json));
     setTimeout(()=>window.andndZeroReply(id,reply?JSON.stringify({id,...reply}):''),10);
     return true;
   }};
 },label);
 const tap=id=>p.locator('#session-'+id).tap();
 const back=()=>p.locator('#areaBack').tap();
 const screen=s=>p.waitForFunction(s=>CampaignApp.screen==='session'+s,s);
 const fx=()=>p.evaluate(()=>window.fx);
 const chosen=async()=> (await fx()).calls.filter(q=>q.op==='choose');
 async function start(mode){
   await p.goto(url+'?case='+mode+'#'+mode);
   await p.waitForFunction(()=>DMConnect.linked());
   await tap('resume-0');await screen('Play');
   assert.equal((await fx()).calls[0].routine,1);
   const request=(await fx()).calls.find(c=>c.op==='resume');
   assert.equal(request.routine,mode==='legacy'?undefined:1);
 }
 async function marker(){
   const b=await p.locator('.rv-board').boundingBox();
   await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
 }
 async function ask(mode){
   await tap('dm-open');await screen('DMEdit');
   const box=p.locator('#session-dm-text');await box.fill('What now?');
   await tap('dm-quick-1');await back();assert.equal(await box.inputValue(),'What now?');
   assert(!(await fx()).calls.some(q=>q.op.startsWith('dm-')));
   await p.locator('#session-dm-send').evaluate(b=>{b.click();b.click()});
   await screen(mode==='cancel'?'DMWait':'DMReply');
   const dm=(await fx()).calls.filter(q=>q.op.startsWith('dm-'));
   assert.deepEqual(dm.map(q=>q.op),['dm-review','dm-send']);
   assert.equal(dm[0].routine,1);assert.equal(dm[0].reasoning,1);
   assert(!('routine' in dm[1]));assert.deepEqual(await chosen(),[]);
   assert(await p.locator('main').evaluate(m=>m.scrollWidth<=m.clientWidth));
 }
 const paths=[];
 for(const mode of ['marker','tray','list','suggestion','lost']){
   await start(mode);
   if(mode==='marker'||mode==='tray'){
     await p.locator('.rv-actions button').waitFor();
     if(mode==='marker'){
       const b=await p.locator('.rv-board').boundingBox();
       await p.mouse.move(b.x+25,b.y+25);await p.mouse.down();
       await p.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:4});await p.mouse.up();
       assert.deepEqual(await chosen(),[]);await marker();
     }else await p.locator('.rv-actions .rv-label').tap();
   }else if(mode==='suggestion'){
     await ask(mode);assert.equal(await p.locator('#session-dm-action').innerText(),label);
     await tap('dm-action');
   }else await tap('action-0');
   await p.getByText('Glasses acquired').waitFor();
   const requests=await chosen();assert.equal(requests.length,1);
   assert.equal((await fx()).items,1);
   const {choice,stamp,routine,operation}=requests[0];
   assert.equal(choice,'pickup');assert.equal(stamp,'b'.repeat(64));assert.equal(routine,1);
   assert.match(operation,/^[0-9a-f]{32}$/);paths.push(mode);
 }
 await start('stop');await p.locator('.rv-actions button').tap();await p.locator('.rv-stop').tap();
 await p.locator('.rv-actions button').waitFor();assert.deepEqual(await chosen(),[]);
 await start('ambiguous');await p.locator('.rv-actions button').first().waitFor();await marker();
 await p.locator('dialog[open]').getByText('Back').tap();assert.deepEqual(await chosen(),[]);
 for(const mode of ['cancel','stale','decline','target']){
   await start(mode);await ask(mode);
   if(mode==='cancel'){await tap('dm-cancel');await screen('DMNotice')}
   if(mode==='stale'){await p.evaluate(()=>fx.stale=true);await tap('dm-action');await screen('DMNotice')}
   if(mode==='decline'){await tap('dm-dismiss');await screen('DMReply');await back();await screen('Play')}
   if(mode==='target'){
     await tap('dm-action');await p.getByText('Choose Ada as target').waitFor();
     assert.deepEqual((await chosen()).map(c=>c.choice),['spell']);
     await tap('action-0');await p.getByText('Keep Resistance').waitFor();
     await p.getByText('Replace Resistance · Cast Guidance · Ada · Action').waitFor();
     await back();await p.getByText(label).waitFor();
     assert.deepEqual((await chosen()).map(c=>c.choice),['spell','target','cancel']);
   }else assert.deepEqual(await chosen(),[]);
   assert.equal((await fx()).spent,0);
 }
 await start('switch');await tap('action-2');await p.getByText('New actor').waitFor();
 assert.deepEqual((await chosen()).map(q=>q.choice),['switch']);
 await start('legacy');await tap('action-0');await p.getByText('Confirm · '+label).waitFor();
 assert.equal((await chosen())[0].routine,undefined);await back();await p.getByText(label).waitFor();
 assert.equal((await fx()).items,0);assert.deepEqual(errors,[]);
 console.log(JSON.stringify({width,paths,protected:['stop','ambiguous','stale','decline','cancel','target','focus','switch','legacy']}));
 await p.close();
}
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'routine-ui-'));let browser;
 try{
   const html=path.join(dir,'app.html');fs.writeFileSync(html,client(dir));
   browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking']});
   for(const width of [320,390])await check(browser,pathToFileURL(html).href,width);
 }finally{await browser?.close();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
