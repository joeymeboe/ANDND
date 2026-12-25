'use strict';
// Current reader plus phone, ephemeral synthetic party, no network.
require('./overnight-suggestions-stage.cjs');
const x=require('../campaign/dm-house-sources43.cjs').sources();
const {rank,score}=require('../campaign/skill-suggestions10.cjs');
const assert=require('node:assert/strict'),{isDeepStrictEqual:same}=require('node:util');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{pathToFileURL}=require('node:url');
const source=path.resolve(__dirname,'..');
const {Characters:C}=require(source+'/campaign/game-runtime.cjs'),K=C.house43.creator;
const {playReply}=require(source+'/campaign/session-zero44.cjs');
const desktop=require(source+'/campaign/session-desktop40.cjs'),journal=require(source+'/campaign/session-journal40.cjs');
const house=require(source+'/campaign/dm-house43.cjs');
const play='e'.repeat(32);
let phase='seed';
async function route(browser,url,dir,width,delegate){
 let db,store,v;
 const dm=house.open();
 const open=()=>{db=desktop.openCampaigns(dir,dm);store=journal.open(dir)};
 const close=()=>{store.close();db.close()};
 open();
 const page=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width,height:width===320?640:844}});
 const errors=[],calls=[];
 page.on('pageerror',e=>errors.push(e.name));page.setDefaultTimeout(5000);
 try{
   function rogue(name,dex){
     const d=K.defaults('rogue');d.name=name;d.origin='Elf';d.ability.method='manual';d.ability.base.dex=dex;
     return K.adjust(d);
   }
   const draft=K.party(rogue('Finn',12),rogue('Tess',16));
   const send=q=>v=JSON.parse(playReply(db,'d'.repeat(32),{play,width,...q})).view;
   send({op:'new',draft});
   let n=0;
   const choose=a=>send({op:'choose',operation:(++n).toString(16).padStart(32,'0'),choice:a.id,stamp:v.stamp});
   const saved=()=>store.read(play).snapshot;
   const state=()=>dm.restore(saved().state,saved().head);
   const act=fn=>{
     choose(dm.scene(state()).actions.find(fn));
     if(v.pending)choose(v.actions.find(a=>a.verb==='confirm'));
   };
   act(a=>a.op==='group');
   for(let i=0;i<4;i++){
     act(a=>a.op==='go'&&(i<3?a.label.startsWith('Go'):a.destination===x.rules.actions['cabinet-check'].at));
     assert.equal(dm.rollers(state()).length,0);
   }
   act(a=>a.target==='cabinet');
   const before=saved(),s=state(),pair=dm.rollers(s)[0];
   assert(pair&&!v.actions.some(a=>a.rollers));
   assert.deepEqual(pair.display.first,{bonus:4,mode:'normal'});
   assert.deepEqual(pair.display.second,{bonus:6,mode:'normal'});
   assert.equal(pair.display.rank,1);
   const m=structuredClone(s.play);
   m.members.hero.exhaustion=1;
   const exhausted=score(m,'hero','tool');
   assert.equal(exhausted.mode,'disadvantage');
   assert.equal(rank(exhausted,pair.display.first),1);
   assert.equal(rank(exhausted,exhausted),0);
   m.members.hero.useInspiration=true;
   assert(!score(m,'hero','tool'));
   assert.throws(()=>dm.choose(s,{head:dm.head(s),id:'e'.repeat(64)}));
   assert.throws(()=>send({op:'choose',stamp:v.stamp,choice:pair.display.choice,operation:'6'.repeat(32)}));
   assert(same(saved(),before));
   await page.exposeFunction('fixture',(id,q)=>{
     if(q.op==='hello'){
       assert.equal(q.rolls,1);
       return {id,status:'ready',routine:1,rolls:1};
     }
     assert(['resume','choose'].includes(q.op));assert.equal(q.rolls,1);
     calls.push(q);
     const out=JSON.parse(playReply(db,id,q));v=out.view;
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
   phase='resume';await boot();
   const openPicker=async()=>{
     const i=v.actions.findIndex(a=>a.rollers);
     assert(i>=0);await loc('action-'+i).locator('span').tap();
     await loc('roller-other').waitFor();
     assert.match(await loc('roller-other').textContent(),/Tess.*\+6.*Suggested/);
     assert.match(await loc('roller-current').textContent(),/Finn.*\+4/);
     assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   };
   phase='back';await openPicker();await page.locator('#areaBack').tap();
   assert.equal(calls.length,1);assert(same(saved(),before));
   phase='cancel';await openPicker();await advance(()=>loc('roller-other').tap());
   assert(v.pending&&!v.rollPrompt&&v.actions.some(a=>a.label.includes('Tess')));
   const stale=calls.at(-1);
   await advance(()=>loc('action-'+v.actions.findIndex(a=>a.verb==='cancel')).tap());
   assert.equal(saved().state.play.dice,s.play.dice);
   assert.throws(()=>playReply(db,'b'.repeat(32),{...stale,operation:'a'.repeat(32)}));
   phase='commit';await openPicker();await advance(()=>loc(delegate?'roller-other':'roller-current').tap());
   const held=saved();assert(v.pending);
   close();open();await boot();assert(v.pending&&same(held,saved()));
   await advance(()=>delegate?loc('action-'+v.actions.findIndex(a=>a.verb==='confirm')).tap():
     loc('roll').getByRole('button',{name:'Roll',exact:true}).tap());
   const next=state().play,who=delegate?'ally':'hero',other=delegate?'hero':'ally';
   assert.equal(next.actor,'hero');
   assert(next.members[who].attempts.includes('cabinet-check'));
   assert(!next.members[other].attempts.includes('cabinet-check'));
   assert.deepEqual(next.npc,s.play.npc);
   assert.equal(!!v.rollResult,!delegate);
   assert(!v.actions.some(a=>a.rollers));
   const end=saved(),repeat=calls.at(-1);
   try{playReply(db,'d'.repeat(32),repeat)}catch{}
   close();open();await boot();assert(same(end,saved()));
   assert.equal(errors.length,0);
   console.log({width,roller:who,controlled:next.actor,attempts:1,replayedWrites:0});
 }catch(e){console.error(errors,calls.map(q=>q.op),await page.evaluate(()=>[window.fixtureViews,window.fixtureError,CampaignApp.screen]));throw e}finally{await page.close();close()}
}
(async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'suggestions-'));let browser;
 try{
   const file=path.join(root,'app.html');
   fs.writeFileSync(file,require('../game/build.cjs').assemble());
   browser=await require('playwright').chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking']});
   for(const width of [390,320])await route(browser,pathToFileURL(file).href,path.join(root,String(width)),width,width===390);
 }finally{await browser?.close();fs.rmSync(root,{force:true,recursive:true})}
})().catch(e=>{console.error('HOLD',phase,e.name,e.stack.match(/overnight-suggestions\.cjs:\d+/g));process.exitCode=1});
