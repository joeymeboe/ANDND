'use strict';
// Two identical disposable starts through the assembled client and actual host.
// Only ZeroLink transport, capability greeting and model selection are simulated.
const assert=require('node:assert/strict'),{isDeepStrictEqual:same}=require('node:util');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{pathToFileURL}=require('node:url');
const {seed,play,label}=require('./overnight-routine-host-seed.cjs');
const {playReply}=require('../campaign/session-zero44.cjs');
const {openCampaigns}=require('../campaign/session-desktop40.cjs');
const house=require('../campaign/dm-house43.cjs');
const journal=require('../campaign/session-journal40.cjs'),ask=require('../campaign/ask-dm47.cjs');
const source=require('../campaign/dm-house-sources43.cjs').sources();
const grant=Object.values(source.rules.actions).find(a=>a.label===label).grant;
let phase='setup';
async function route(browser,url,dir,viaDM){
 const db=openCampaigns(dir,house.open()),store=journal.open(dir);
 const before=store.read(play),calls=[],errors=[];
 let dispatch=0,offer,after;
 const chat=ask.create(db,{status:()=>({state:'ready',binding:'fixture'}),send({packet,current}){
   assert(current());dispatch++;
   const index=packet.actions.indexOf(label);assert(index>=0);
   return {state:'complete',used:true,result:{kind:'action',index}};
 }});
 const page=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width:320,height:640}});
 page.on('pageerror',()=>errors.push('client'));page.setDefaultTimeout(5500);
 try{
   await page.exposeFunction('fixture',(id,q)=>{
     if(q.op==='hello'){
       assert.equal(q.routine,1);
       return {id,status:'ready',dm:48,reasoning:chat.reasoning,routine:1,plan:'ready'};
     }
     calls.push(q.op);
     if(ask.commands.includes(q.op))return {id,status:'dm',dm:chat.handle('synthetic',q)};
     assert(['resume','choose'].includes(q.op));
     assert.equal(q.routine,1);
     if(q.op==='choose'){
       assert(q.choice===offer.id&&q.stamp===offer.stamp);
       assert(same(before,store.read(play)));
     }
     const out=JSON.parse(playReply(db,id,q)),v=out.view;
     if(q.op==='resume'){
       const a=v.actions.find(a=>a.label===label);
       assert(a.routine);
       offer={id:a.id,stamp:v.stamp,actor:v.actor};
     }else{
       after=store.read(play);
       assert(!v.pending&&!v.actions.some(a=>a.label===label||a.verb==='confirm'));
       assert(db.hasReceipt(play,after.revision,q.operation));
     }
     return out;
   });
   await page.addInitScript(play=>{
     localStorage.setItem('andnd.campaign.bookmarks.1',JSON.stringify([play]));
     window.localAndroid=true;
     window.ZeroLink={ready:()=>true,cancel(){},send(id,json){
       const q=JSON.parse(json);
       fixture(id,q).then(r=>{
         window.andndZeroReply(id,JSON.stringify(r));
         if(q.op==='choose')window.choiceReturned=true;
       });return true;
     }};
   },play);
   const tap=k=>page.locator('#session-'+k).tap();
   phase='resume';
   await page.goto(url);await page.waitForFunction(()=>DMConnect.linked());
   await tap('resume-0');await page.waitForFunction(()=>CampaignApp.screen==='sessionPlay');
   if(viaDM){
     phase='suggest';
     await tap('dm-open');
     await page.fill('#session-dm-text','Can I take the wine glasses?');
     await tap('dm-send');
     await page.waitForFunction(()=>CampaignApp.screen==='sessionDMReply');
     assert.deepEqual(calls,['resume','dm-review','dm-send']);
     assert.equal(await page.innerText('#session-dm-action'),label);
     assert(same(before,store.read(play)));
     phase='accept';await tap('dm-action');
   }else{
     phase='direct';await page.getByRole('button',{name:label,exact:true}).tap();
   }
   await page.waitForFunction(()=>window.choiceReturned&&CampaignApp.screen==='sessionPlay');
   assert.equal(await page.getByRole('button',{name:label,exact:true}).count(),0);
   assert.deepEqual(calls,viaDM?['resume','dm-review','dm-send','dm-status','choose']:['resume','choose']);
   assert.equal(dispatch,Number(viaDM));assert.equal(errors.length,0);
   assert.equal(after.revision,before.revision+1);
   const s=after.snapshot.state.play;
   assert(!s.pending&&s.owners[grant]===offer.actor&&s.counts[grant]===source.rules.items[grant].units);
   assert(same(s.history.at(-1),{id:offer.id,routine:1}));
   assert(same(after,store.read(play)));
   return after;
 }finally{await page.close();chat.close();db.close();store.close()}
}
(async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'routine-join-'));
 let browser;
 try{
   const file=path.join(root,'app.html'),url=pathToFileURL(file).href;
   fs.writeFileSync(file,require('../game/build.cjs').assemble());
   const a=path.join(root,'a'),b=path.join(root,'b');
   fs.mkdirSync(a,{mode:0o700});seed(a);
   fs.cpSync(a,b,{recursive:true});fs.chmodSync(b,0o700);
   browser=await require('playwright').chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking']});
   const direct=await route(browser,url,a,false),suggested=await route(browser,url,b,true);
   phase='comparison';assert(same(direct,suggested));
   console.log('PASS two single choices, one explicit synthetic DM dispatch, identical journal rows and one grant per route.');
 }finally{await browser?.close();fs.rmSync(root,{recursive:true,force:true})}
})().catch(e=>{console.error('Failed',phase,e.name,e.stack.match(/overnight-routine-joined\.cjs:\d+/)?.[0]);process.exitCode=1});
