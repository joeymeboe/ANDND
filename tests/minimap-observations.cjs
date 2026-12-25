// Only the disclosed public tower projection reaches this isolated page.
// Compare visible output as well as text, controls and retained resources.
'use strict';
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict'),{tower}=require('./square-handoff.cjs');
const {Square:S}=require('../campaign/game-runtime.cjs');
const read=f=>fs.readFileSync(path.resolve(__dirname,'../game',f),'utf8');
const initial=tower(3),base=S.chart(initial,S.create(initial,41,'wizard'));
const tick=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
async function test(browser){
 const page=await browser.newPage({offline:true,hasTouch:true,isMobile:true,deviceScaleFactor:3,viewport:{width:320,height:568}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',()=>errors.push('unexpected request'));
 await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><div id="mount" style="width:150px"></div>');
 await page.addStyleTag({content:read('minimap.css')});
 await page.addScriptTag({content:read('minimap.js')});
 await page.evaluate(given=>{
   window.events=[];window.paints=[];
   const C=CanvasRenderingContext2D.prototype,scale=C.scale;
   C.scale=function(...args){paints.push(this.canvas.className);return scale.apply(this,args)};
   window.host=document.querySelector('#mount');
   window.select=s=>host.querySelector('.cm-'+s);
   window.loadView=()=>{window.mini=ContextMap.mount(host,{onPassage:(id,rev)=>events.push([id,rev])})};
   loadView();
   window.clean=given;
   window.track=(f)=>{
     const then=performance.now();f();return performance.now()-then;
   };
   window.first=track(()=>mini.update(clean));
   window.readout=()=>[host.textContent,select('trigger').getAttribute('aria-label'),
     ...['preview','map'].map(key=>select(key).toDataURL()),
     ...[...host.querySelectorAll('[aria-label]')].map(n=>n.getAttribute('aria-label'))];
   window.openMap=()=>select('trigger').click();
 },base);
 await tick(page);
 const trigger=page.locator('.cm-trigger');
 await trigger.focus();await page.keyboard.press('Enter');await tick(page);
 assert(await page.evaluate(()=>mini.expanded&&document.activeElement===select('close')));
 const before=await page.evaluate(()=>{
   const [small,big]=['preview','map'].map(key=>select(key));
   window.record=readout();
   return {first:first.toFixed(1),paints:paints.slice(),canvas:[small.width,small.height,big.width,big.height],
      bytes:4*(small.width*small.height+big.width*big.height)};
 });
 console.log('Preview update ms, initial paints, scaled canvas pixels and raw RGBA bytes',JSON.stringify(before));
 assert(before.canvas[0]<=300&&before.canvas[1]===84);
 assert.deepEqual(before.paints,['cm-preview','cm-map']);
 const pin=page.locator('.cm-pin');
 await pin.focus();
 await page.setViewportSize({width:390,height:844});
 await tick(page);
 assert(await page.evaluate(()=>document.activeElement===select('pin')));
 await page.setViewportSize({width:320,height:568});await tick(page);
 assert(await page.evaluate(()=>document.activeElement===select('pin')&&readout()[3]===record[3]));
 const result=await page.evaluate(()=>{
   const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),check=ok=>{if(!ok)throw Error('Observation boundary')};
   const noisy=structuredClone(clean),floor=noisy.floors[0];
   const flags=[{hidden:true},{secret:true},{discovered:false},{visible:false},{disabled:true}];
   for(const [i,flag] of flags.entries()){
     floor.cells.push({q:100+i,r:0,wall:true,...flag});
     floor.links.push({q:0,r:0,id:'excluded'+i,kind:'door',...flag});
     noisy.floors.push({id:'sealed'+i,name:'Not known '+i,cells:[{q:9,r:9}],links:[],...flag});
   }
   floor.links.push({q:80,r:1,id:'unseen',kind:'door'},{q:2,r:2,id:'wall',kind:'door'});
   Object.assign(floor.links[0],{to:'sealed0',label:'Not known 0'});
   mini.update(noisy);openMap();
   check(eq(readout(),record));
   const old=select('route');
   mini.update({...clean,revision:1});openMap();old.click();
   check(!events.length&&mini.expanded);
   const locked=structuredClone(clean);locked.floors[0].links[0].locked=true;
   mini.update(locked);openMap();
   check(!select('pin')&&!host.querySelector('button.cm-route')&&select('route').textContent.includes('Locked'));
   mini.update(clean);openMap();
   const action=select('route');action.click();action.click();
   check(eq(events,[['up0',0]])&&!mini.expanded);
   const after=select('preview').toDataURL();
   for(const pose of [[1,0,1,0],[0,2,2,45],[0,18,1,45],[0,0,1,Infinity]])mini.pose(...pose);
   check(select('preview').toDataURL()===after);
   mini.pose(0,0,1,90);const turn=select('preview').toDataURL();
   check(turn!==after);
   mini.pose(0,0,1,270);check(select('preview').toDataURL()!==turn);
   const literal=structuredClone(clean);literal.active.name='<svg onload="bad()">';
   literal.active.facing=null;
   mini.update(literal);openMap();
   check(!host.querySelector('svg')&&select('status').innerText===literal.active.name);
   let refused=0;
   for(const mutate of [
     v=>v.floors.push(v.floors[0]),v=>v.active.q=2.5,v=>v.active.hidden=true,
     v=>v.active.q=41,v=>v.active.facing=NaN,v=>v.revision=-1,
     v=>v.floors[0].cells.push(v.floors[0].cells[0]),v=>v.floors[0].links[0].kind='unknown',
     v=>v.floors[0].links.push(v.floors[0].links[0]),v=>v.floors[0].cells[0].height=Infinity,
     v=>v.floors[0].cells=Array(4097).fill({q:0,r:0}),v=>v.floors=Array(65).fill(null)]){
     mini.update(clean);openMap();
     const value=structuredClone(clean);mutate(value);
     try{mini.update(value)}catch(e){if(e instanceof TypeError)refused++}
     check(!mini.expanded&&select('root').hidden&&!select('title').textContent&&!select('route')&&
       select('preview').width===1&&select('map').width===1);
   }
   const oldInstance=mini;
   window.mini=ContextMap.mount(host);
   oldInstance.update(clean);
   check(host.children.length===1&&select('root').hidden);
   mini.update(clean);openMap();
   check(!select('pin')&&!host.querySelector('button.cm-route'));
   mini.update(null);check(!mini.back()&&!mini.expanded&&select('root').hidden);
   loadView();mini.update(clean);return refused;
 });
 assert.equal(result,12);
 console.log('PASS pixel and accessible-name equality after filtering • blocked, read-only and stale actions • one command •',result,'invalid inputs cleared');
 await tick(page);
 const idle=await page.evaluate(()=>{paints.length=0;for(let i=0;i<40;i++)mini.pose(clean.revision,0,0,clean.active.facing);return paints.length});
 assert.equal(idle,0);await tick(page);
 assert.equal(await page.evaluate(()=>paints.length),0);
 await page.evaluate(()=>{
   window.weak=[];
   for(let i=0;i<4;i++){
     openMap();weak.push(new WeakRef(select('route')),new WeakRef(select('pin')));
     mini.back();
   }
   const c=select('map');window.rgbaAfterClose=c.width*c.height*4;
 });
 await tick(page);
 const client=await page.context().newCDPSession(page);
 await client.send('HeapProfiler.collectGarbage');
 const remaining=await page.evaluate(()=>[weak.filter(r=>r.deref()).length,rgbaAfterClose]);
 assert.deepEqual(remaining,[0,4]);
 const perf=await page.evaluate(()=>{
   const ms=[];
   const t=paints.length;
   for(let r=0;r<5;r++)ms.push(track(()=>mini.pose(0,0,r,180)));
   const after=paints.length-t;
   const deactivated=select('root');
   mini.destroy();mini.destroy();mini.update(clean);
   return {after,elapsedMs:+ms.reduce((a,b)=>a+b).toFixed(2),removed:!deactivated.isConnected&&!host.children.length};
 });
 assert(perf.removed&&perf.after===5);
 console.log('PASS unchanged heading 0 repaints • 5 distinct poses',perf.elapsedMs,'ms total • released 8 of 8 removed targets • closed chart 1×1 • idempotent teardown');
 assert.deepEqual(errors,[]);
 await page.close();
}
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium'});
 try{await test(b)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
