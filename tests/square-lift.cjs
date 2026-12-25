// Reproduce a WebView lifting on a label and then changing the coordinate
// and polygon when synthesizing a click. No production instrumentation.
'use strict';
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url'),path=require('node:path'),fs=require('node:fs');
const {createHash}=require('node:crypto'),assert=require('node:assert/strict');
const {tower}=require('./square-handoff.cjs'),{Square:S}=require('./area-lib.cjs');
const file=path.resolve(process.env.DM_HTML||'ANDND-Play.html');
const digest=()=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
(async()=>{
 const initial=digest(),map=tower();
 let state=S.create(map,11,'wizard');
 for(let i=0;i<5;i++){
   const approach=S.step(map,state,{kind:'passage',id:'up'+i});
   state=S.step(map,approach,{kind:'finish'});
 }
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   const p=await browser.newPage({isMobile:true,hasTouch:true,offline:true,viewport:{width:568,height:320}});
   const errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push(r.url())});
   await p.goto(pathToFileURL(file).href);
   await p.evaluate(([map,state])=>{
     const host=document.createElement('div');host.style.cssText='position:fixed;inset:0;z-index:99';
     document.body.append(host);
     window.picked=[];
     window.setup=()=>{
       const mount=Board3D.mount;
       Board3D.mount=(h,opts)=>mount(h,opts,(cell,u)=>picked.push(u?.id||cell.q+','+cell.r));
       try{SquareUI.mount(host,{map,state,save:()=>false,close(){}})}
       finally{Board3D.mount=mount}
     };
     setup();
     window.point=(q,r)=>{
       const sf=SquareUI.current.surface,box=host.querySelector('.sq-board').getBoundingClientRect();
       const p=sf.cam.xy(sf.xy({q,r}));return [Math.round(box.x+p.x),Math.round(box.y+p.y)];
     };
     window.sendLiftEvent=(type,[x,y],kind='touch',pointerId=7,detail=1)=>{
       const el=document.elementFromPoint(x,y);
       const args={clientX:x,clientY:y,bubbles:true,cancelable:true,detail,pointerType:kind,pointerId};
       const event=kind==='compat'?new MouseEvent(type,args):new PointerEvent(type,args);
       el.dispatchEvent(event);
     };
     window.lift=pos=>{sendLiftEvent('pointerdown',pos);sendLiftEvent('pointerup',pos)};
     window.press=pos=>sendLiftEvent('click',pos);
     window.label=name=>{
       const rect=Array.from(host.querySelectorAll('svg text')).find(n=>n.textContent===name).getBoundingClientRect();
       return [Math.round(rect.x+rect.width/2),Math.round(rect.y+rect.height/2)];
     };
   },[map,state]);
   const check=async (name,expected,fn)=>{
     await p.evaluate(()=>window.picked=[]);await p.evaluate(fn);
     assert.deepEqual(await p.evaluate(()=>window.picked),expected,name);
     console.log('PASS',name);
   };
   await check('adjusted label and duplicate click',['ally'],()=>{
     const a=label('Rowan'),b=[a[0]+5,a[1]-5];lift(a);press(b);press(b);
   });
   await check('second polygon reports an adjacent square',['4,4'],()=>{
     const a=point(4,4),b=point(4,5);lift(a);press(b);
   });
   await check('compatibility mouse click after touch',['hero'],()=>{
     const a=label('Elara');lift(a);sendLiftEvent('click',[a[0]+5,a[1]-5],'compat');
   });
   await check('cancelled pointer and drag never activate',[],()=>{
     const a=point(3,4),b=point(4,4);
     sendLiftEvent('pointerdown',a);sendLiftEvent('pointercancel',a);press(a);
     sendLiftEvent('pointerdown',a);sendLiftEvent('pointermove',b);sendLiftEvent('pointerup',b);press(b);
     sendLiftEvent('pointerdown',b);sendLiftEvent('pointerup',a);press(a);
   });
   await check('assistive click after drag',['4,4'],()=>sendLiftEvent('click',point(4,4),'',0,0));
   await check('keyboard after drag',['ally'],()=>{
     document.querySelector('.sq-cell[data-unit=ally]').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
   });
   await check('pinch never activates',[],()=>{
     const a=point(4,4),b=point(4,5);
     sendLiftEvent('pointerdown',a,'touch',7);sendLiftEvent('pointerdown',b,'touch',8);
     sendLiftEvent('pointerup',b,'touch',8);sendLiftEvent('pointerup',a,'touch',7);
     press(a);press(b);
   });
   await check('fresh explicit mouse click',['4,4'],()=>{
     const a=point(4,4);
     for(const t of ['pointerdown','pointerup','click'])sendLiftEvent(t,a,'mouse');
   });
   await check('stale click after remount',[],()=>{
     const a=point(4,4);lift(a);setup();press(a);
   });
   await check('stale delayed click',[],async()=>{
     const a=point(4,4);lift(a);await new Promise(resolve=>setTimeout(resolve,800));press(a);
   });
   assert.deepEqual(await p.evaluate(()=>SquareUI.current.state),state);
   assert.deepEqual(errors,[]);assert.equal(digest(),initial);console.log('HTML SHA-256',initial);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
