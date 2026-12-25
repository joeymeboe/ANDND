'use strict';
// Real public wire views, generated once per width. Replay them into a
// fresh offline assembled client for the appearance matrix. No model hints
// travel to the desktop and no repeated gameplay command reaches the host.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const {registerHooks}=require('node:module'),{assemble}=require('../game/build.cjs');
const desktop=require('../campaign/session-desktop40.cjs'),room=require('../campaign/room-house43.cjs');
const {playReply}=require('../campaign/session-zero44.cjs');
const fixture=require.resolve('./overnight-magic-stage.cjs');
const hooks=registerHooks({load(url,context,next){
 if(url!==pathToFileURL(fixture).href)return next(url,context);
 const source=fs.readFileSync(fixture,'utf8');
 return {format:'commonjs',source:source.slice(0,source.indexOf('function run(){')).replace(
   "const work=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-stage-'));",'')+'module.exports={scenario,draft};',shortCircuit:true};
}});
const battle=require(fixture);hooks.deregister();
const styles=require('../game/hero-styles.js').build().styles;
const ids=['rogue','warrior','cleric','wizard','ranger','barbarian','monk','bard'];
const offsets=Object.fromEntries(ids.map(id=>[28896+579+styles[id].start+':'+styles[id].count,id]));
const capabilities={magic:1,magicMap:1,magicBattle:1,orbit:1,floor:1,routine:1};
let stage='fixture';
function views(root,width,combat){
 const K=require('../campaign/game-runtime.cjs').Characters.house43.creator;
 const elf=cls=>K.adjust({...K.defaults(cls),origin:'Elf'});
 const draft=combat?battle.draft():K.party(elf('fighter'),{...elf('cleric'),name:'Sky'});
 const dir=path.join(root,String(width)+combat),dm=combat?battle.scenario(true):null;
 const db=combat?desktop.open(dir,dm,room.open(dm)):desktop.openPlaytest(dir);
 const play=(combat?'2':'d').repeat(32);
 const wire=q=>JSON.parse(playReply(db,'a'.repeat(32),{play,width,...capabilities,...q})).view;
 try{
   let v=wire({op:'new',draft}),n=0;
   function tap(verb){
     const a=v.actions.find(a=>a.verb===verb&&(verb!=='go'||a.label.startsWith('Go')));
     v=wire({op:'choose',stamp:v.stamp,choice:a.id,operation:String(++n).padStart(32,'0')});
   }
   if(!combat){tap('group');tap('go');tap('confirm')}
   const initial=v,verb=combat?'confirm':'switch';
   tap(verb);
   assert(v.frame?.orbit);
   if(combat)assert(v.encounter&&v.frame.battle&&!v.frame.walk&&v.frame.actors.length===1);
   else{
     assert(initial.frame?.orbit&&initial.actor==='hero'&&v.actor==='ally');
     for(const x of [initial,v]){
       assert(x.frame.actors.length===2&&x.frame.actors.every(Number.isInteger));
       assert.equal(x.frame.walk.party[0].slot,x.actor);
     }
   }
   return {play,initial,final:v,index:initial.actions.findIndex(a=>a.verb===verb)};
 }finally{db.close()}
}
async function scene(browser,url,width,combat,source,i){
 const {initial,final,play,index}=source,hero=ids[i],ally=ids[(i+1)%8];
 const p=await browser.newPage({offline:true,viewport:{width,height:width===320?640:844},hasTouch:true,isMobile:true,
   reducedMotion:'reduce'});
 const calls=[],errors=[];p.on('pageerror',()=>errors.push('client'));
 p.setDefaultTimeout(5000);
 try{
   await p.exposeFunction('reply',q=>{
     if(q.op==='hello')return {status:'ready',...capabilities};
     calls.push(q.op);
     assert.equal(q.play,play);assert(!/model|appearance/.test(JSON.stringify(q)));
     if(q.op==='resume')return {status:'ok',view:initial};
     assert(q.op==='choose'&&q.stamp===initial.stamp&&q.choice===initial.actions[index].id);
     return {status:'ok',view:final};
   });
   await p.addInitScript(({play,hero,ally,offsets})=>{
     localStorage.setItem('andnd.campaign.bookmarks.1',JSON.stringify([play]));
     localStorage.setItem('andnd.appearance.1.'+play,JSON.stringify({hero:{pick:hero},ally:{pick:ally}}));
     window.localAndroid=true;window.framesSeen=[];
     const proto=WebGLRenderingContext.prototype,draw=proto.drawArrays,clear=proto.clear;
     let trace=[];
     proto.clear=function(...args){trace=[];return clear.apply(this,args)};
     proto.drawArrays=function(mode,at,count){
       const result=draw.call(this,mode,at,count);
       const key=at+':'+count;
       if(key==='0:28896'){
         if(!trace.length)framesSeen.push(trace);
         trace.push('body');
       }else if(key==='28896:579')trace.push('ring');
       else if(offsets[key])trace.push(offsets[key]);
       return result;
     };
     window.ZeroLink={ready:()=>true,cancel(){},send(id,s){
       const q=JSON.parse(s);
       reply(q).then(r=>{
         if(q.op==='choose')framesSeen.length=0;
         window.andndZeroReply(id,JSON.stringify({id,...r}));
       });
       return true;
     }};
   },{play,hero,ally,offsets});
   stage='open';await p.goto(url);await p.waitForFunction(()=>DMConnect.linked());
   await p.locator('#session-resume-0').tap();
   const verify=async expected=>{
     await p.waitForFunction(()=>framesSeen.length>0);
     const trace=await p.evaluate(()=>framesSeen[0]);
     assert.deepEqual(trace,expected);
   };
   if(!combat){stage='exploration';await verify(['body',hero,'ring','body',ally])}
   stage=combat?'combat':'switch';
   await p.locator('#session-action-'+index).tap();
   await verify(combat?['body',hero,'ring']:['body',ally,'ring','body',hero]);
   assert.deepEqual(calls,['resume','choose']);assert.equal(errors.length,0);
 }finally{await p.close()}
}
(async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'models-scenes-'));
 let browser;
 try{
   const file=path.join(root,'client.html');fs.writeFileSync(file,assemble());
   browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking',
     '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
   for(const width of [320,390])for(const combat of [false,true]){
     stage='public fixture '+width+' '+combat;
     const source=views(root,width,combat);
     for(let i=0;i<8;i+=combat?1:2)await scene(browser,pathToFileURL(file).href,width,combat,source,i);
     console.log('PASS',width,combat?'combat · 8 current actors':'exploration · 4 pairs before and after switch');
   }
 }finally{await browser?.close();fs.rmSync(root,{recursive:true,force:true})}
})().catch(e=>{console.error('HOLD',stage,e.name,e.stack?.match(/overnight-appearance-scenes.cjs:\d+/g),e.actual,e.expected);process.exitCode=1});
