'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const {sample,manual}=require('./overnight-import-source.cjs');
const {open}=require('../campaign/session-desktop40.cjs'),House=require('../campaign/dm-house43.cjs'),World=require('../campaign/room-house43.cjs');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'n50-import-'));
const storage='andnd.campaign.creator.draft.2';
let stage='assembly';
async function exercise(browser,url){
 const p=await browser.newPage({isMobile:true,hasTouch:true,offline:true,viewport:{width:320,height:568}});
 const errors=[];
 p.on('request',r=>{if(![url].includes(r.url())&&!/^(data:|blob:)/.test(r.url()))errors.push('network')});
 p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(4000);
 await p.addInitScript(()=>{window.AreaDisk={pick(id){window.testReply=(value,status='ok')=>window.areaDocument(id,status,value);return true}}});
 await p.goto(url);
 let submitted=null;
 await p.exposeFunction('sendTest',q=>{
   if(q.op!=='new'||submitted)throw Error('Unexpected message');
   submitted=q;
   return {actor:'hero',revision:0,stamp:'1'.repeat(64),actions:[],name:'Test',role:'fighter',
     sheet:{level:1},journal:[],bag:[],facts:[],place:'Room',text:'Ready'};
 });
 await p.evaluate(()=>Object.assign(DMConnect,{linked:()=>true,play:q=>sendTest(q)}));
 const get=k=>p.locator('#session-'+k),tap=k=>get(k).tap();
 const file=async cls=>{
   await tap('pick-build');await p.evaluate(data=>testReply(data),sample(cls));
   await get('apply-build').waitFor();
   assert(await get('apply-build').isDisabled());
   assert(await p.evaluate(()=>document.querySelector('.ar-page').scrollWidth<=innerWidth+1));
 };
 const accept=async cls=>{
   await tap('accept-build-0');assert(await get('apply-build').isDisabled());
   await tap('accept-build-1');
   if(cls==='wizard'){assert(await get('apply-build').isDisabled());await tap('accept-build-2')}
   await tap('apply-build');await get('name').waitFor();
 };
 const stored=()=>p.evaluate(key=>localStorage.getItem(key),storage);
 stage='retain prior draft';
 await tap('new');await tap('fighter');await get('name').fill('Retained');await tap('save-draft');
 const old=await stored();assert(old);
 stage='cross-system refusal';
 await tap('check-build');await tap('pick-build');
 await p.evaluate(()=>testReply(JSON.stringify({success:true,build:{ancestry:'Human',class:'Fighter'}})));
 await p.getByText(/Pathfinder 2e uses different character rules/).waitFor();
 assert.equal(await get('apply-build').count(),0);
 assert.equal(await stored(),old);assert.equal(submitted,null);
 await p.evaluate(()=>window.briarBack());assert.equal(await get('name').inputValue(),'Retained');
 stage='fighter preview and back';
 await tap('check-build');await file('fighter');await tap('accept-build-0');
 await p.evaluate(()=>window.briarBack());assert.equal(await get('name').inputValue(),'Retained');
 stage='fighter apply';
 await tap('check-build');await file('fighter');await accept('fighter');assert.equal(await get('name').inputValue(),'Brynn');
 stage='companion review';
 await tap('switch-ally');await tap('check-build');await file('wizard');
 assert.match(await p.locator('.cr-shell').innerText(),/dancing lights, illusory script/);
 assert.equal(submitted,null);assert.equal(await stored(),old);
 await accept('wizard');assert.equal(await get('name').inputValue(),'Lyra');
 assert.equal(await stored(),old);
 stage='decline draft overwrite';
 await tap('save-draft');await tap('cancel-save');assert.equal(await stored(),old);
 stage='review and submit';
 await tap('preview');await tap('start');await get('home').waitFor();
 assert.equal(await stored(),old);assert.equal(submitted.op,'new');
 assert.equal(JSON.stringify(submitted.draft),JSON.stringify(manual()));
 assert(!/featureEntries|racialBonuses|spellsKnownLimit|sessionNotes|schemaVersion/.test(JSON.stringify(submitted)));
 assert.deepEqual(errors,[]);
 await p.close();
 return submitted;
}
function verify(q){
 stage='desktop retention';
 const dm=House.open(),dir=path.join(tmp,'journal'),world=World.open(dm);
 let db=open(dir,dm,world);
 try{
   const bad=structuredClone(q);bad.draft.ally.picks['class-book'][0]='nonexistent';
   assert.throws(()=>db.handle(bad));assert.equal(db.bookmarks().length,0);
   const accepted=db.handle(q);
   assert.throws(()=>db.handle(q));assert.equal(db.bookmarks().length,1);
   db.close();db=open(dir,dm,world);
   const resume=db.handle({op:'resume',play:q.play,width:320});
   assert.equal(resume.stamp,accepted.stamp);assert.equal(db.bookmarks().length,1);
   db.close();db=null;
   const store=require('../campaign/session-journal40.cjs').open(dir);
   try{
     const saved=store.read(q.play).snapshot;
     assert.deepEqual(saved.draft,manual());
     const expected=require('../campaign/game-runtime.cjs').Characters.house43.creator.members(manual());
     for(const k of ['hero','ally'])for(const f of ['level','scores','hp','inventory','prepared','learned','slots'])
       assert.deepEqual(saved.state.play.sheets[k][f],expected[k][f]);
   }finally{store.close()}
 }finally{db?.close()}
}
(async()=>{
 let browser;
 try{
   const file=path.join(tmp,'app.html');
   if(process.argv[2]){
     const frozen=require('../campaign/mapmaking/v2/release/manage.cjs').release(process.argv[2]);
     fs.copyFileSync(path.join(frozen,'ANDND-Play.html'),file);
   }else fs.writeFileSync(file,require('../game/build.cjs').assemble());
   browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-gpu']});
   const q=await exercise(browser,pathToFileURL(file).href);
   verify(q);
   console.log('PASS Pathfinder refusal, 320, 2 seats, cancel, incomplete blocked, confirmed party matches manual, prior draft retained, bad book refused, one new campaign, cold resume');
 }finally{await browser?.close();fs.rmSync(tmp,{recursive:true,force:true})}
})().catch(e=>{console.error('Held',stage,e.name,[...String(e.stack).matchAll(/overnight-import-source-ui\.cjs:(\d+)/g)].map(m=>m[1]));process.exitCode=1});
