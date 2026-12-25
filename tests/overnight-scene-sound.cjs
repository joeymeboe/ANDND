'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const S=require('../game/scene-score.js'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'sound-check-'));
const play='e'.repeat(32);
function score(){
 const peaks={},ids=new Set();
 assert.equal(S.cue({place:'Hall',hidden:true}),S.cue({place:'Hall',hidden:false}));
 for(const [name,place] of Object.entries({fire:'Hall',stone:'Cellar',open:'Garden',still:'?',clash:'Hall'})){
   assert.equal(S.cue({place,encounter:name==='clash'}),name);
   const m=S.render(name,'music'),a=S.render(name,'air');
   for(const data of [m,a]){
     assert.equal(data.length,S.length);
     ids.add(require('node:crypto').createHash('sha256').update(data).digest('hex'));
     const max=data.reduce((v,x,i)=>i?Math.max(v,Math.abs(x-data[i-1])):v,0);
     assert(max>0&&Math.abs(data[0]-data.at(-1))<max);
   }
   let peak=0;
   for(let i=0;i<2*S.length;i++)peak=Math.max(peak,Math.abs(m[i%S.length])+Math.abs(a[i%S.length]));
   peaks[name]=+peak.toFixed(4);assert(peak+.17<1);
 }
 assert.equal(ids.size,10);return peaks;
}
async function run(){
 const peaks=score(),file=path.join(tmp,'app.html');
 fs.writeFileSync(file,require('../game/build.cjs').assemble());
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--mute-audio','--disable-background-networking']});
 try{
 const p=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width:320,height:680}});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(4000);
 await p.addInitScript(play=>{
   localStorage.setItem('andnd.campaign.bookmarks.1',JSON.stringify([play]));
   const live=new Set(),trace=window.trace={starts:0,accents:0,max:0,requests:0,releases:0,loops:()=>live.size};
   const proto=AudioContext.prototype,create=proto.createBufferSource,tone=proto.createOscillator;
   proto.createOscillator=function(){trace.accents++;return tone.call(this)};
   proto.createBufferSource=function(){
     const node=create.call(this),start=node.start,disconnect=node.disconnect;
     node.start=function(...args){start.apply(node,args);live.add(node);trace.starts++;trace.max=Math.max(trace.max,live.size)};
     node.disconnect=function(){live.delete(node);disconnect.call(node)};
     return node;
   };
   window.SceneFocus={request(){trace.requests++;return true},release(){trace.releases++}};
   let revision=0;
   window.localAndroid=true;
   window.ZeroLink={ready:()=>true,cancel(){},send(id,s){
     const q=JSON.parse(s);
     if(q.op==='choose')revision++;
     const view={revision,actor:'hero',stamp:'a'.repeat(64),name:'Test',role:'Wizard',sheet:{level:1},
       text:'Offline example',journal:[],place:['Garden','Garden','Crypt','Hall'][revision],
       encounter:revision===1,actions:[{verb:'inspect',id:'b'.repeat(64),label:'Continue'}]};
     setTimeout(()=>andndZeroReply(id,JSON.stringify(q.op==='hello'?{id,status:'ready'}:{id,status:'ok',view})),0);
     return true;
   }};
 },play);
 const start=async()=>{
   await p.goto(pathToFileURL(file).href);await p.waitForFunction(()=>DMConnect.linked());
   await p.evaluate(()=>SceneSound.host(true));
   await p.locator('#session-resume-0').tap();await p.waitForFunction(()=>CampaignApp.screen==='sessionPlay');
 };
 const loops=n=>p.waitForFunction(n=>trace.loops()===n,n);
 const starts=n=>p.waitForFunction(n=>trace.starts===n,n);
 const change=async()=>p.locator('#session-action-0').tap();
 try{
 await start();assert.equal(await p.evaluate(()=>trace.requests),0);
 await p.getByText('Sound settings',{exact:true}).tap();
 const master=p.locator('[data-mix="sound"]');await master.tap();await loops(2);
 await p.locator('[data-mix="air"]').evaluate(el=>{el.value='21';el.dispatchEvent(new Event('input',{bubbles:true}))});
 assert.deepEqual(await p.evaluate(()=>[document.querySelector('#mix-music').textContent,document.querySelector('#mix-air').textContent]),['42%','21%']);
 await change();await starts(4);
 await p.evaluate(play=>{
   SceneSound.commit(play,{place:'Garden',encounter:true,revision:1,actor:'hero'},true);
   SceneSound.commit(play,{place:'Cellar',revision:0,actor:'hero'},true);
   SceneSound.duck(true);SceneSound.duck(false);
 },play);
 assert.equal(await p.evaluate(()=>trace.accents),1);
 await change();await starts(6);await change();await starts(8);await loops(2);
 await p.evaluate(()=>SceneSound.focus(false));await loops(0);
 assert(!await p.evaluate(()=>SceneSound.speechEnabled));
 await p.evaluate(()=>SceneSound.focus(true));await loops(2);
 await p.evaluate(()=>dispatchEvent(new Event('blur')));await loops(0);
 await p.evaluate(()=>dispatchEvent(new Event('focus')));await loops(2);
 await p.evaluate(()=>SceneSound.host(false));await loops(0);
 await p.evaluate(()=>SceneSound.host(true));await loops(2);
 await p.locator('#session-home').tap();await loops(0);
 const trace=await p.evaluate(()=>({...window.trace,loops:trace.loops()}));
 assert(trace.max<=4);assert.equal(trace.requests,trace.releases);assert.equal(trace.accents,1);
 await p.setViewportSize({width:390,height:844});await start();await loops(2);
 await p.getByText('Sound settings',{exact:true}).tap();
 assert.equal(await p.locator('#mix-air').textContent(),'21%');
 await master.tap();await loops(0);
 assert.equal(await p.evaluate(()=>SceneSound.context),null);
 await p.addInitScript(()=>{window.AudioContext=undefined});
 await start();
 await p.getByText('Sound settings',{exact:true}).tap();
 assert(await p.getByText('Music and ambience are unavailable on this device.').isVisible());
 await master.tap();assert.equal(await p.evaluate(()=>trace.requests),0);
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({peaks,trace,reloadMuted:true},null,2));
 }catch(e){console.error(await p.evaluate(()=>[CampaignApp.screen,{...trace,loops:trace.loops()},document.hasFocus()]),errors);throw e}
 }finally{await browser.close()}
}
run().finally(()=>fs.rmSync(tmp,{force:true,recursive:true}));
