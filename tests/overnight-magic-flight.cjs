'use strict';
// Real public replies and assembled page. The only setup is a disposable
// reader seeded at an otherwise hard-to-reach moment in a battle.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const {registerHooks}=require('node:module');
const {assemble}=require('../game/build.cjs');
const wire=require('../campaign/session-zero44.cjs').playReply;
const desktop=require('../campaign/session-desktop40.cjs'),room=require('../campaign/room-house43.cjs');
const fixture=require.resolve('./overnight-magic-stage.cjs');
const hooks=registerHooks({load(url,context,next){
 if(url!==pathToFileURL(fixture).href)return next(url,context);
 const test=fs.readFileSync(fixture,'utf8');
 return {format:'commonjs',source:test.slice(0,test.indexOf('function run(){')).replace(
   "const work=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-stage-'));",'')+'module.exports={scenario,draft};',shortCircuit:true};
}});
const {scenario,draft}=require(fixture);hooks.deregister();
async function flight(browser,root,width,still){
 const play='2'.repeat(32),id='c'.repeat(32);
 const dm=scenario(true),db=desktop.open(path.join(root,'session'+width),dm,room.open(dm));
 const p=await browser.newPage({viewport:{width,height:width===320?568:844},isMobile:true,hasTouch:true,offline:true,
   reducedMotion:still?'reduce':'no-preference'});
 const errors=[],ops=[];let hit;
 p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(4500);
 try{
   const start=JSON.parse(wire(db,id,{op:'new',play,draft:draft(),width})).view;
   assert(start.pending);
   await p.exposeFunction('fixture',q=>{
     if(q.op==='hello')return {status:'ready',magic:1,magicMap:1,magicBattle:1,orbit:1,floor:1,routine:1};
     ops.push(q.op);
     const r=JSON.parse(wire(db,id,q));
     if(q.op==='choose')hit=r.view;
     return {status:r.status,view:r.view};
   });
   await p.addInitScript(play=>{
     localStorage.setItem('andnd.campaign.bookmarks.1',JSON.stringify([play]));
     window.localAndroid=true;
     window.ZeroLink={ready:()=>true,cancel(){},send(id,json){
       fixture(JSON.parse(json)).then(r=>window.andndZeroReply(id,JSON.stringify({id,...r})));return true;
     }};
   },play);
   await p.goto(pathToFileURL(path.join(root,'app.html')).href);
   await p.waitForFunction(()=>DMConnect.linked());
   await p.locator('#session-resume-0').tap();await p.locator('#session-action-0').tap();
   await p.locator('.magic-on-map').waitFor({state:'attached'});
   assert(hit.frame.battle&&!hit.frame.walk&&!hit.frame.portals.length);
   assert.equal(hit.magicMap.items[0].legs.length,3);
   assert.equal(hit.sheet.slots[0],start.sheet.slots[0]-1);
   const board=p.locator('#session-room .rv-board');await board.waitFor();
   assert(await board.evaluate(c=>c.width>0&&c.height>0));
   const box=await board.boundingBox();
   await p.mouse.move(box.x+35,box.y+32);await p.mouse.down();
   await p.mouse.move(box.x+105,box.y+38,{steps:4});await p.mouse.up();
   assert.deepEqual(ops,['resume','choose']);assert.deepEqual(errors,[]);
   console.log('PASS',width,still?'reduced':'motion','ongoing hit on canvas, 3 legs, one debit, rotation without travel');
 }catch(e){console.error({errors,ops,attached:!!hit?.frame?.battle,screen:await p.evaluate(()=>CampaignApp.screen)});throw e}
 finally{await p.close();db.close()}
}
(async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-magic-'));let browser;
 try{
   fs.writeFileSync(path.join(root,'app.html'),assemble());
   browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking','--enable-unsafe-swiftshader']});
   await flight(browser,root,320,false);await flight(browser,root,390,true);
 }finally{await browser?.close();fs.rmSync(root,{force:true,recursive:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
