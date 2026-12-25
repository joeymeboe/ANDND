'use strict';
// Public Beacon Watch. Reconstruct legal turns up to each choice, then
// activate the offered controls on the real tactical board. No disk saves.
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const input=process.argv[2]||process.env.GAME_HTML;
const html=input?fs.readFileSync(input,'utf8'):require('./pinned-android-html.cjs')('0.29');
function exercise(){
 const map=SquareDemo,host=document.createElement('div');
 host.style.cssText='position:fixed;inset:0;z-index:999';document.body.append(host);
 const view=Board3D.view(),draw=view.drawStage,queue=new Map();
 let now=10000,id=0,actors,writes=0,saved;
 window.requestAnimationFrame=f=>{queue.set(++id,f);return id};
 window.cancelAnimationFrame=i=>queue.delete(i);
 Object.defineProperty(performance,'now',{configurable:true,value:()=>now});
 view.drawStage=function(cam,t,o){actors=o.actors;return draw.call(this,cam,t,o)};
 const state=()=>SquareUI.current.state;
 const mount=state=>SquareUI.mount(host,{map,state,save(s){writes++;saved=Area.copy(s);return true},close(){}});
 function frame(dt,who){
   now+=dt;
   const cbs=[...queue.values()];queue.clear();for(const f of cbs)f(now);
   const actor=id=>actors.find(u=>u.id===id);
   return {crouch:actor('hero').crouch,hit:actor(who).hit,light:actor(who).light,
     badges:[...host.querySelectorAll('.b3-change')].map(e=>e.textContent),
     target:host.querySelector('.t-track [data-id='+who+'] small').innerText,
     message:host.querySelector('.t-message').innerText,live:host.querySelector('.t-live').textContent};
 }
 const tap=id=>host.querySelector('[data-tac="'+id+'"]').click();
 function action(choice,who,interrupted=false){
   const prompt=host.querySelector('.t-message').innerText;
   const promptLive=host.querySelector('.t-live').textContent;
   if(choice!=='strike'){tap(choice==='potion'?'items':'more');tap('choose-'+choice)}
   else tap(choice);
   host.querySelector('.sq-cell[data-unit="'+who+'"]').dispatchEvent(
     new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
   const before=state(),n=writes;
   tap('confirm');
   const start=frame(180,who),end=interrupted?null:frame(720,who);
   if(writes!==n+1||saved.revision!==before.revision+1||Area.canonical(saved)!==Area.canonical(state()))
     throw Error('Expected one applied input '+choice);
   return {prompt,promptLive,before,after:saved,start,end};
 }
 function setup(seed,fallen=false){
   let s=Square.step(map,Square.create(map,seed,'fighter',Characters.defaults('fighter')),{kind:'engage'});
   const step=intent=>s=Square.step(map,s,{kind:'tactic',actorId:s.battle.pending?.actorId||s.battle.active,intent});
   if(!fallen)step({kind:'act',aim:{action:'move',cell:{q:3,r:2}}});
   else for(let i=0;i<30;i++){
     const b=s.battle;
     if(!b.pending&&b.active==='hero'&&!b.units.ally.hp)break;
     if(b.pending)step({kind:'react',accept:false});
     else if(b.active==='guardian'||!b.units[b.active].hp)step({kind:'auto'});
     else step({kind:'act',aim:{action:'end'}});
   }
   mount(s);return s;
 }
 setup(43);
 const miss=action('strike','guardian');
 const down=setup(5,true),stable=action('stabilize','ally');
 mount(down);
 const potion=action('potion','ally');
 setup(4,true);
 const failed=action('stabilize','ally');
 setup(10804);
 const hit=action('strike','guardian',true);
 const n=writes;
 window.motionChanges=[];
 matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',e=>motionChanges.push(e.matches));
 window.probe29=dt=>({writes:writes-n,frame:frame(dt,'guardian'),same:Area.canonical(state())===Area.canonical(hit.after)});
 window.extra29=()=>action('strike','guardian',true);
 return {miss,stable,potion,failed,hit};
}
async function run(browser,url,reduced){
 const p=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width:360,height:780},
   reducedMotion:reduced?'reduce':'no-preference'});
 const errors=[];
 p.on('request',r=>{if(!/^(file|blob|data):/.test(r.url()))errors.push('unexpected request')});
 p.on('pageerror',e=>errors.push(e.message));
 try{
   await p.goto(url);
   const result=await p.evaluate(exercise);
   if(!reduced){
     await p.emulateMedia({reducedMotion:'reduce'});
     await p.waitForFunction(()=>motionChanges[0]===true,null,{polling:30,timeout:3000});
     const paused=await p.evaluate(()=>probe29(0));
     a(paused.same&&!paused.writes&&!paused.frame.hit&&!paused.frame.crouch&&!paused.frame.badges.length);
     await p.emulateMedia({reducedMotion:'no-preference'});
     await p.waitForFunction(()=>motionChanges[1]===false,null,{polling:30,timeout:3000});
     const resumed=await p.evaluate(()=>probe29(0));
     a.deepEqual(resumed,paused);
     a.deepEqual(await p.evaluate(()=>probe29(70)),paused);
     console.log('Mid-hit motion toggle · hit intensity after reduce',paused.frame.hit,'after re-enable',resumed.frame.hit,'· no resumed flash, lunge, badge or save');
   }
   result.extra=await p.evaluate(()=>extra29());
   await p.reload();
   const loaded=await p.evaluate(backup=>{
     const host=document.createElement('div');host.style.cssText='position:fixed;inset:0;z-index:999';document.body.append(host);
     let writes=0;
     return backup.map(state=>{
       SquareUI.mount(host,{map:structuredClone(SquareDemo),state,save(){writes++;return true},close(){}});
       return {board:SquareUI.current.state,badges:host.querySelectorAll('.b3-change').length,writes};
     });
   },Object.values(result).map(x=>x.after));
   a.deepEqual(errors,[]);
   for(const [i,[name,{prompt,promptLive,before,after,start,end}]] of Object.entries(result).entries()){
     const b=before.battle.units,u=after.battle.units;
     const target=['miss','hit','extra'].includes(name)?'guardian':'ally';
     const d=u[target].hp-b[target].hp;
     a.deepEqual(loaded[i],{board:after,writes:0,badges:0});
     a.deepEqual(start.badges,d&&!reduced?[(d>0?'+':'−')+Math.abs(d)+' HP']:[]);
     a.equal(start.crouch>0,!reduced);
     a.equal(start.hit>0,d<0&&!reduced);
     if(end){
       a(!end.hit&&!end.crouch&&!end.badges.length);
       if(reduced)a.deepEqual(start,end);
     }
     if(name==='hit'||name==='miss')a(b.hero.action&&!u.hero.action&&u.hero.extra===1);
     if(name==='extra')a(b.hero.extra===1&&!u.hero.extra&&!u.hero.action);
     if(name==='potion')a(!b.ally.hp&&u.ally.hp>0&&u.hero.potions===b.hero.potions-1&&!u.hero.action);
     if(name==='stable'||name==='failed'){
       a(!b.ally.hp&&!u.ally.hp&&!u.hero.action&&!!u.ally.stable===(name==='stable'));
       a.equal(prompt,'Elara is down. Items → Potion or Actions → Stabilize');
       a(promptLive.includes(prompt));
       a.equal(start.message,after.battle.log[0]);
       a(start.message.endsWith(name==='stable'?'Elara is stable.':'Medicine 8 vs 10'));
       a(start.live.includes(start.message)&&!start.live.includes('Actions → Stabilize'));
     }
     if(name==='miss')a(!d&&after.battle.log[0].includes('miss'));
     if(name==='hit'||name==='extra')a(d<0);
     console.log(reduced?'reduce':'normal',name,'·',after.battle.log[0],'·',start.target,'·',start.message,'·',start.badges.join()||'no badge');
   }
   return result;
 }finally{await p.close()}
}
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-feedback29-')),file=path.join(dir,'play.html');
 fs.writeFileSync(file,html,{flag:'wx',mode:0o600});
 let browser;
 try{
   browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
     args:['--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
   console.log('Offline Chromium',browser.version(),'360×780 ·',input?'source candidate':'pinned 0.29','· HTML SHA-256',require('node:crypto').createHash('sha256').update(html).digest('hex'));
   const url=pathToFileURL(file).href,full=await run(browser,url,false),reduced=await run(browser,url,true);
   for(const name of Object.keys(full)){
     a.deepEqual(full[name].after,reduced[name].after);
     for(const key of ['message','live','target'])a.equal(full[name].start[key],reduced[name].start[key]);
   }
   console.log('PASS in-range new turn reminder ·',full.stable.prompt,'· replaced after success and failure');
   console.log('PASS six outcomes per mode · equal complete boards, visible reports and live text · no duplicate save or badge after cold replay');
 }finally{await browser?.close();fs.unlinkSync(file);fs.rmdirSync(dir)}
})().catch(e=>{console.error(e);process.exitCode=1});
