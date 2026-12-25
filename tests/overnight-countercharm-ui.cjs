'use strict';
// Render only the added ability and review through the existing session shell.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-song-ui-'));
const song=require('../campaign/countercharm10.cjs');
const {attach}=require('../campaign/spell-world/encounter.cjs'),timing=require('../game/spell-timing.js');
const {derive}=require('../campaign/spell-access.cjs'),library=require('./spell-source-join.cjs');
const seats=['hero','ally'],pos={q:0,r:0};
const play='1'.repeat(32);
async function check(browser,url,width,mode,actor){
 const unit={hp:8,place:'hall',team:'ally',position:pos,conditions:[{kind:'charmed',id:'status',magical:false}]};
 const proof={v:1,reviewed:true,stamp:'test',revision:0,actor,ruleEffects:1,party:[actor],place:'hall',
   paths:{[actor]:[pos]},rulePreferences:{v:1,revision:1,values:{countercharm:true}}};
 const handler=song.bind(()=>proof),cls=actor==='hero'?'bard':'paladin';
 let s=attach({casters:{[actor]:derive(library,{actor,cls,level:6,mods:{cha:2}})},units:{[actor]:unit},
   clock:0,revision:0,turn:timing.start(actor),effects:[],context:mode,sceneStamp:'test',
   places:{hall:{authorized:true,cells:[pos],links:[]}}},{mode,actions:1,actor,units:{[actor]:unit}});
 let revision=0;
 const p=await browser.newPage({viewport:{width,height:width===320?568:844},hasTouch:true,isMobile:true,offline:true});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.setDefaultTimeout(4000);
 await p.addInitScript(id=>localStorage.setItem('andnd.campaign.bookmarks.1',JSON.stringify([id])),play);
 await p.exposeFunction('fixture',q=>{
   if(q.op==='choose'){
     assert.equal(q.stamp,String(revision).padStart(64,'0'));
     const choice=handler.rows(s)[Number(q.choice)];
     s=handler.execute(s,choice.command);revision++;
   }else assert.equal(q.op,'resume');
   return {actor,role:cls,name:'Test',revision,stamp:String(revision).padStart(64,'0'),sheet:{creator:2,level:6},
     place:'Practice',encounter:mode==='board',text:'Training',facts:[],bag:[],journal:[],pending:!!s.review,
     actions:handler.rows(s).map(({verb,label},i)=>({verb,label,id:String(i)})),ruleEffects:1,rulePreferences:proof.rulePreferences};
 });
 await p.goto(url);
 await p.evaluate(()=>{Object.assign(DMConnect,{linked:()=>true,recovery:()=>null,available:true,play:q=>fixture(q)})});
 // Return home once so the synthetic connection and bookmark are projected.
 const tap=id=>p.locator('#session-'+id).tap();
 await tap('new');await p.evaluate(()=>window.briarBack());
 await tap('resume-0');await p.locator('.cp-powers summary').tap();
 const button=p.locator('#session-action-0');
 const title=await button.textContent();assert.match(title,/1 action/);
 await button.tap();await p.locator('#session-action-1').waitFor();
 assert.equal(await button.textContent(),'Confirm · '+title);
 assert(await p.evaluate(()=>document.querySelector('.ar-page').scrollWidth<=innerWidth+1));
 await button.tap();await p.locator('#session-home').waitFor();
 assert.equal(revision,2);assert.equal(s.turn.actions,0);assert.deepEqual(errors,[]);
 await p.close();console.log('PASS '+width+' '+mode+' '+actor+' review & confirm');
}
(async()=>{
 let browser;
 try{
   const file=path.join(tmp,'client.html');
   fs.writeFileSync(file,require('../game/build.cjs').assemble());
   browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-gpu']});
   for(const [i,width] of [320,390].entries())if(!process.argv[2]||Number(process.argv[2])===width)
      await check(browser,pathToFileURL(file).href,width,i?'board':'room',seats[i]);
 }finally{await browser?.close();fs.rmSync(tmp,{recursive:true,force:true})}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
