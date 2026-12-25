'use strict';
// Real assembled app and current reader. Disposable journals only. The phone
// sensor ticket, capability greeting and transportation are in-process doubles.
const assert=require('node:assert/strict'),{isDeepStrictEqual:same}=require('node:util');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{pathToFileURL}=require('node:url');
const frozen=process.argv.includes('--release62b'),complement=process.argv.includes('--complement');
const source=path.resolve(__dirname,'..',frozen?'private/zerotier44/release62b':'.');
const {Characters:C}=require(source+'/campaign/game-runtime.cjs'),K=C.house43.creator;
const {playReply}=require(source+'/campaign/session-zero44.cjs');
const desktop=require(source+'/campaign/session-desktop40.cjs'),journal=require(source+'/campaign/session-journal40.cjs');
const house=require(source+'/campaign/dm-house43.cjs');
const play='e'.repeat(32);
let phase='seed';
async function route(browser,url,dir,width,shake){
 let db,store,v;
 const assisted=complement?!shake:shake;
 const open=()=>{db=desktop.openCampaigns(dir,house.open());store=journal.open(dir)};
 const close=()=>{store.close();db.close()};
 open();
 const page=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width,height:width===320?640:844}});
 const errors=[],calls=[];
 page.on('pageerror',e=>errors.push(e.name));page.setDefaultTimeout(5000);
 try{
   const cleric=K.defaults('cleric');
   cleric.picks['class-cantrips']=['guidance','light','thaumaturgy'];
   const draft=K.party(K.adjust({...cleric,origin:'Elf'}),{...K.defaults('fighter'),name:'Tess'});
   const send=q=>v=JSON.parse(playReply(db,'d'.repeat(32),{play,width,...q})).view;
   send({op:'new',draft});
   let n=0;
   const choose=a=>send({op:'choose',operation:(++n).toString(16).padStart(32,'0'),choice:a.id,stamp:v.stamp});
   for(let i=0;i<3;i++){
     choose(v.actions.find(a=>a.verb==='go'&&a.label.startsWith('Go')));
     choose(v.actions.find(a=>a.verb==='confirm'));
   }
   let drop=false;
   await page.exposeFunction('fixture',(id,q)=>{
     if(q.op==='hello'){
       assert.equal(q.rolls,1);
       return {id,status:'ready',routine:1,rolls:1};
     }
     assert(['resume','choose'].includes(q.op));assert.equal(q.rolls,1);
     calls.push(q);
     const out=JSON.parse(playReply(db,id,q));v=out.view;
     if(drop){drop=false;return null}
     return out;
   });
   await page.addInitScript(play=>{
     localStorage.setItem('andnd.campaign.bookmarks.1',JSON.stringify([play]));
     window.localAndroid=true;
     window.ZeroLink={ready:()=>true,cancel(){},send(id,json){
       fixture(id,JSON.parse(json)).then(r=>{
         if(!r){window.dropped=true;return}
         window.andndZeroReply(id,JSON.stringify(r));
         if(r.view)window.fixtureViews=(window.fixtureViews||0)+1;
       }).catch(e=>window.fixtureError=e.name);return true;
     }};
     window.ShakeRoll={available:()=>true,
       arm(id){window.ticket=id;return true},
       disarm(id){if(ticket===id)window.ticket=null},
       consume(id){return ticket===id}};
   },play);
   const loc=k=>page.locator('#session-'+k);
   const wait=async count=>page.waitForFunction(n=>window.fixtureViews===n&&CampaignApp.screen==='sessionPlay',count);
   const boot=async()=>{
     await page.goto(url);await page.waitForFunction(()=>DMConnect.linked());
     await loc('resume-0').tap();await wait(1);
   };
   const advance=async tap=>{
     const count=await page.evaluate(()=>window.fixtureViews);
     await tap();await wait(count+1);
   };
   const pick=async (verb,prefix='')=>{
     const index=v.actions.findIndex(a=>a.verb===verb&&a.label.startsWith(prefix));
     assert(index>=0);
     const target=loc('action-'+index);
     if(!await target.isVisible())await page.locator('.cp-powers summary').tap();
     await advance(()=>target.tap());
   };
   phase='resume';await boot();
   if(assisted){
     phase='nonroll';await pick('ability','Guidance');
     assert(!v.rollPrompt);assert.equal(await loc('roll').count(),0);await pick('confirm');
   }
   if(!complement){
     phase='cancel';const initial=store.read(play);
     await pick('check');assert(v.rollPrompt);
     await advance(()=>loc('roll').getByRole('button',{name:'Cancel'}).tap());
     assert.equal(store.read(play).snapshot.state.play.dice,initial.snapshot.state.play.dice);
   }
   phase='offer';await pick('check');const pending=store.read(play);
   const choice=v.rollPrompt.choice,control=dir+'-ordinary';
   close();
   fs.cpSync(dir,control,{recursive:true});fs.chmodSync(control,0o700);
   open();assert(same(pending,store.read(play)));
   const roll=loc('roll').getByRole('button',{name:'Roll',exact:true});
   assert(await roll.isVisible());
   if(shake){
     phase='shake';
     await loc('roll').getByRole('button',{name:/Shake to roll/}).tap();
     await page.waitForFunction(()=>!!window.ticket);
     drop=true;
     await page.evaluate(()=>{
       const id=window.ticket,b=document.querySelector('.roll-prompt .ar-main');
       RollPrompt.shake(id);b.click();RollPrompt.shake(id);
     });
     await page.waitForFunction(()=>window.dropped===true);
   }else{
     phase='tap';await advance(()=>roll.tap());
   }
   const committed=store.read(play),result=v.rollResult,last=calls.at(-1);
   assert.equal(last.choice,choice);assert(result&&result.dice.length===(assisted?2:1));
   assert.equal(committed.revision,pending.revision+1);
   assert(db.hasReceipt(play,committed.revision,last.operation));
   phase='ordinary';
   const plain=desktop.openCampaigns(control,house.open()),baseline=journal.open(control);
   try{
     assert(same(pending,baseline.read(play)));
     const {rolls,...q}=last;
     const ordinary=JSON.parse(playReply(plain,'f'.repeat(32),q)).view;
     const {rollResult,...shown}=v;
     assert(!ordinary.rollResult&&same(ordinary,shown));
     const expected=baseline.read(play);
     assert.equal(committed.snapshot.state.play.dice,expected.snapshot.state.play.dice);
     assert(same(committed,expected));
   }finally{baseline.close();plain.close()}
   const count=calls.length;
   if(shake){
     phase='recover';close();open();await boot();
     assert.equal(calls.at(-1).rollOperation,last.operation);assert(same(v.rollResult,result));
     assert.equal(calls.length,count+1);
   }
   phase='present';await loc('dice').waitFor();
   const skip=loc('dice').getByRole('button',{name:'Skip'});
   if(await skip.isVisible())await skip.tap();
   await loc('dice').getByText('Total '+result.total,{exact:true}).waitFor();
   assert.equal(await loc('dice').locator('.rd-face').count(),result.dice.length);
   phase='cold';close();open();await boot();
   assert(!calls.at(-1).rollOperation&&!v.rollResult);
   assert.equal(await loc('dice').count(),0);
   assert(same(store.read(play),committed));
   assert.equal(calls.length,count+1+Number(shake));
   assert.equal(errors.length,0);
   console.log({width,frozen,assisted,ordinaryEqual:true,shake,dropped:shake,commits:1,replayedWrites:0});
 }catch(e){console.error(errors,calls.map(q=>q.op),await page.evaluate(()=>[window.fixtureViews,window.fixtureError,CampaignApp.screen]));throw e}finally{await page.close();close()}
}
(async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'joined-roll-'));let browser;
 try{
   const file=path.join(root,'app.html');
   if(frozen)fs.copyFileSync(path.join(source,'ANDND-Play.html'),file);
   else fs.writeFileSync(file,require('../game/build.cjs').assemble());
   browser=await require('playwright').chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking']});
   for(const width of [390,320])await route(browser,pathToFileURL(file).href,path.join(root,String(width)),width,width===390);
 }finally{await browser?.close();fs.rmSync(root,{force:true,recursive:true})}
})().catch(e=>{console.error('HOLD',phase,e.name,e.stack.match(/overnight-roll-joined\.cjs:\d+/g));process.exitCode=1});
