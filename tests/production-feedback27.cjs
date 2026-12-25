'use strict';
// Public Split Level. Only the serialized in-memory checkpoint crosses reloads.
const a=require('node:assert/strict'),{chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const file=path.resolve(process.argv[2]||'ANDND-Play.html');
const digest=require('node:crypto').createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const version=process.argv.includes('--signed29')?'0.29':'0.27';
a.equal(digest,require('./production-dm-releases.cjs')[version][1]);
if(version==='0.29')a(require('./pinned-android-html.cjs')(version)===fs.readFileSync(file,'utf8'));
const area=fs.readFileSync(path.resolve(__dirname,'../examples/Split-Level.andnd'),'utf8');
function scene({area,resume}){
 const map=Area.read(area).encounter.map,host=document.createElement('div');
 host.style.cssText='position:fixed;inset:0;z-index:999';document.body.append(host);
 const view=Board3D.view(),draw=view.drawStage;
 let now=10000,id=0,actor,writes=0,saved;
 const queue=new Map();
 window.requestAnimationFrame=f=>{queue.set(++id,f);return id};
 window.cancelAnimationFrame=i=>queue.delete(i);
 Object.defineProperty(performance,'now',{configurable:true,value:()=>now});
 view.drawStage=function(cam,t,o){
   actor=o.actors.find(u=>u.id==='hero');
   return draw.call(this,cam,t,o);
 };
 const state=()=>SquareUI.current.state;
 function mount(board){
   SquareUI.mount(host,{map,state:board,save(s){writes++;saved=Area.copy(s);return true},close(){}});
 }
 const sample=ms=>{
   now+=ms;
   const callbacks=[...queue.values()];queue.clear();for(const f of callbacks)f(now);
   const {hit,crouch,light}=actor,chip=host.querySelector('.t-track [data-id=hero] small');
   if(!chip.getBoundingClientRect().width)throw Error('Missing health readout');
   return {hit,crouch,light,hp:chip.innerText,summary:host.querySelector('.t-message')?.innerText,
     badges:[...host.querySelectorAll('.b3-change')].map(el=>el.textContent)};
 };
 if(resume){
   mount(resume);
   const first=host.querySelectorAll('.b3-change').length,still=sample(900);
   return {writes,state:state(),still,first};
 }
 mount(Square.create(map,1,'wizard'));
 const tap=id=>host.querySelector('[data-tac="'+id+'"]').click();
 const cell=selector=>host.querySelector('.sq-cell'+selector)
   .dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
 const event=(choice,interrupt=false)=>{
   const before=state(),n=writes;
   tap(choice);
   const early=sample(180),settled=interrupt?null:sample(720);
   if(writes!==n+1||before.revision+1!==saved.revision||Area.canonical(saved)!==Area.canonical(state()))
     throw Error('Expected exactly one committed choice for '+choice);
   return {before,after:saved,early,settled};
 };
 host.querySelector('[data-sq=engage]').click();tap('end');
 tap('items');tap('choose-pick-up');tap('confirm');
 cell('[data-q="2"][data-r="3"]');tap('confirm');
 if(state().battle.pending?.kind!=='feather-fall')throw Error('Missing fall reaction');
 const checkpoint=Area.copy(state());
 const spell=event('accept');
 mount(checkpoint);
 const impact=event('decline');
 tap('items');tap('choose-potion');cell('[data-unit="hero"]');
 const recovery=event('confirm',true);
 return {spell,impact,recovery};
}
const hero=b=>b.battle.units.hero;
async function check(browser,reducedMotion){
 const p=await browser.newPage({isMobile:true,hasTouch:true,offline:true,reducedMotion,viewport:{width:360,height:780}});
 const errors=[];
 p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push('unexpected network request')});
 p.on('pageerror',e=>errors.push(e.message));
 const reduced=reducedMotion==='reduce';
 try{
   await p.goto(pathToFileURL(file).href);
   a.equal(await p.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),reduced);
   const result=await p.evaluate(scene,{area}),{spell,impact,recovery}=result;
   // Tear down mid-recovery while the animation clock is still at 180 ms.
   await p.reload();
   const resume=await p.evaluate(scene,{area,resume:recovery.after});
   a.deepEqual(errors,[]);
   a.equal(resume.writes,0);a.equal(resume.first,0);
   a.deepEqual(resume.state,recovery.after);
   a.deepEqual(spell.before,impact.before);
   const source=hero(spell.before),safe=hero(spell.after),hurt=hero(impact.after),healed=hero(recovery.after);
   a.deepEqual(safe.slots,[source.slots[0]-1,...source.slots.slice(1)]);
   a.equal(safe.hp,source.hp);a(!safe.reaction&&source.reaction);
   a.deepEqual(hurt.slots,source.slots);a(hurt.hp<source.hp&&hurt.prone);
   a(healed.hp>hurt.hp&&!healed.action&&hurt.action);a.equal(healed.potions,hurt.potions-1);
   a.deepEqual(healed.slots,source.slots);
   for(const [name,{early,after,settled}] of Object.entries(result)){
     const hp=hero(after).hp;
     a.equal(early.hp,hp+' HP');
     if(settled){
       a.equal(settled.hp,early.hp);a.deepEqual(settled.badges,[]);a.equal(settled.hit,0);
       if(reduced)a.deepEqual(early,settled);
     }
     const delta=hp-hero(result[name].before).hp;
     a.deepEqual(early.badges,reduced||!delta?[]:[(delta<0?'−':'+')+Math.abs(delta)+' HP']);
     console.log(reducedMotion,name,'·',early.hp,'·',early.summary,'·',early.badges.join()||'no floating badge',
       '· hit',early.hit.toFixed(2),'crouch',early.crouch.toFixed(2),'light',early.light.toFixed(2));
   }
   a.equal(impact.early.hit>0,!reduced);
   a.equal(recovery.early.light>resume.still.light,!reduced);
   a.deepEqual(resume.still.badges,[]);a.equal(resume.still.hp,healed.hp+' HP');
   return Object.values(result).map(({after})=>after);
 }finally{await p.close()}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   console.log('Offline Chromium',browser.version(),'360×780 ·',version,'HTML SHA-256',digest);
   const full=await check(browser,'no-preference'),reduced=await check(browser,'reduce');
   a.deepEqual(full,reduced);
   console.log('PASS identical committed boards and costs for Feather Fall, a declined reaction with damage and a healing potion.');
   console.log('PASS one save per choice. Both reloads at 180 ms preserved the entire board with no new write or repeated badge.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
