// Public tower in a disposable browser. Use --record to refresh screenshots.
'use strict';
const {chromium}=require('playwright'),path=require('node:path'),assert=require('node:assert/strict');
const {fixture,start}=require('./minimap-fixture.cjs');
const record=process.argv.includes('--record');
const frame=p=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
async function run(p,temp){
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(!/^(file:|data:|blob:)/.test(r.url()))errors.push('unexpected request')});
 p.setDefaultTimeout(9500);
 const tap=sel=>p.locator(sel).tap();
 const get=()=>p.evaluate(()=>{const s=SquareUI.current.state;return [s.floor,s.arrivals,s.selected,s.positions[s.selected],s.revision]});
 const chart=()=>p.evaluate(()=>window.towerChart());
 const text=()=>p.locator('.cm-root').innerText();
 const settled=async(floor,r)=>{
   await p.waitForFunction(([floor,r])=>{
     const s=SquareUI.current.state;
     return !s.walk&&s.floor===floor&&s.positions[s.selected].r===r;
   },[floor,r]);await frame(p);
 };
 const capture=async name=>{
   if(record)await p.screenshot({path:path.join(__dirname,'../evidence/production/20/minimap35-'+name+'.png')});
 };
 const fit=async()=>{
   const misses=await p.evaluate(()=>{
     const bad=[];
     for(const el of document.querySelectorAll('.cm-root button,.cm-sheet,.cm-chart,.cm-status,.cm-label')){
       const {width,height,left,right,top,bottom}=el.getBoundingClientRect();
       if(!width||!height)continue;
       if(left<-.5||right>innerWidth+.5||top<-.5||bottom>innerHeight+.5||el.scrollWidth>el.clientWidth+1||
         (el.tagName==='BUTTON'&&Math.min(width,height)<43.9))bad.push([el.className,width,height,left,top,el.scrollWidth,el.clientWidth]);
     }
     return bad;
   });
   assert.deepEqual(misses,[]);
 };
 const open=async()=>{await tap('.cm-trigger');await frame(p);await fit();assert.equal(await p.locator('.cm-sheet[open]').count(),1)};
 const watch=async()=>p.evaluate(()=>{
   window.trace=[];
   function sample(){
     const {surface:s,state}=SquareUI.current,rect=document.querySelector('.sq-board').getBoundingClientRect();
     const a=s.cam.xy(s.xy({q:0,r:0})),b=s.cam.xy(s.xy({q:4,r:4}));
     window.trace.push({floor:state.floor,walk:!!state.walk,coords:[rect.x,rect.y,rect.width,rect.height,a.x,a.y,b.x,b.y],
       bad:!!(state.walk&&(!document.querySelector('.cm-trigger').disabled||!document.querySelector('[data-sq=stop]')))});
     window.tracker=requestAnimationFrame(sample);
   }
   sample();
 });
 let count=0,max=0;
 const finish=async(moving=true)=>{
   const trace=await p.evaluate(()=>{cancelAnimationFrame(window.tracker);return window.trace});
   const before=trace[0];
   if(moving)assert(trace.some(x=>x.walk));
   for(const s of trace){
     assert(!s.bad);if(s.floor!==before.floor)break;
     ++count;
     max=Math.max(max,...s.coords.map((n,i)=>Math.abs(n-before.coords[i])));
   }
   assert(max<=.5,'scenery shifted '+max+' CSS pixels');
 };
 const walk=async(q,r)=>{
   const [x,y]=await p.evaluate(({q,r})=>{
     const s=SquareUI.current.surface,pt=s.cam.xy(s.xy({q,r})),rect=document.querySelector('.sq-board').getBoundingClientRect();
     return [pt.x+rect.left,pt.y+rect.top];
   },{q,r});
   await p.touchscreen.tap(x,y);
 };
 await p.addInitScript(()=>{
   // Observe the actual painted mint arrow and a grid edge, independently of the model.
   window.marks=[];
   const C=CanvasRenderingContext2D.prototype;
   for(const prop of ['lineTo','beginPath','fill']){
     const native=C[prop];
     C[prop]=function(...a){
       if(this.canvas.classList.contains('cm-preview')){
         if(prop==='beginPath')this.pathSample=[];
         if(prop==='lineTo')this.pathSample?.push(a);
         if(prop==='fill'&&this.pathSample?.length===4){
           const [[x,y],[a,b],[c,d]]=this.pathSample;
           if(['#668891','#73969d'].includes(this.fillStyle))this.edge=Math.hypot(x-a,y-b);
           if(this.fillStyle==='#79ffd5')window.marks.push({x:x-c,y:y-d,edge:this.edge});
         }
       }
       return native.apply(this,a);
     };
   }
 });
 await p.goto(temp.url);await start(p);await settled('deck0',0);
 const baseline=await get();
 assert.deepEqual((await chart()).floors.map(x=>x.id),['deck0']);
 assert.equal((await chart()).floors[0].links[0].to,undefined);
 const edge=await p.evaluate(()=>marks.at(-1).edge);
 await fit();await capture('room');
 await watch();await open();
 assert.doesNotMatch(await text(),/Deck [23]/i);
 assert.match(await text(),/Facing north/);
 assert.equal(await p.locator('.cm-tab:visible').count(),0);
 assert.equal(await p.locator('.cm-pin').getAttribute('aria-label'),'Stairs up');
 await capture('start');
 await p.keyboard.press('Escape');await frame(p);
 assert(await p.evaluate(()=>document.activeElement.matches('.cm-trigger')));
 await finish(false);
 assert.deepEqual(await get(),baseline);
 await open();await watch();
 await tap('.cm-pin');await tap('[data-sq=stop]');await settled('deck0',0);
 await finish();assert.equal((await get())[1],0);assert.equal((await chart()).floors.length,1);
 await watch();await walk(0,3);await settled('deck0',3);await finish();
 const marks=await p.evaluate(()=>window.marks);
 assert(marks.some(m=>m.x<0&&m.y>0),'south-facing motion on the same projected grid');
 assert(marks.at(-1).edge>edge*1.18,'compact view zooms toward approaching stairs');
 await open();await capture('approach');
 await tap('.cm-route');await settled('deck1',0);
 assert.equal((await get())[1],1);
 const arrived=await chart();
 assert.deepEqual(arrived.floors.map(f=>f.id),['deck0','deck1']);
 assert.equal(arrived.floors[1].links[0].to,'deck0');
 assert.equal(arrived.floors[1].links[1].to,undefined);
 await p.reload();await start(p);await settled('deck1',0);
 assert.deepEqual(await chart(),arrived);
 await watch();await open();await capture('stairs');
 assert.doesNotMatch(await text(),/Deck 3/i);
 assert.equal(await p.locator('.cm-tab[aria-current]').innerText(),'Deck 2');
 await tap('.cm-tab:first-child');
 assert.match(await text(),/Elara is on Deck 2/);assert.equal(await p.locator('.cm-pin,button.cm-route').count(),0);
 await capture('floor');
 assert.equal(await p.evaluate(()=>SquareUI.back()),true);
 assert.equal(await p.locator('.cm-sheet[open]').count(),0);await finish(false);
 assert.deepEqual(await chart(),arrived);
 for(const [width,height,large,shot] of [[320,568,true,'large'],[568,320,false,'wide']]){
   await p.setViewportSize({width,height});
   await p.evaluate(large=>document.querySelector('#areaRoot').classList.toggle('ar-large',large),large);
   await frame(p);await open();await capture(shot);
   assert.equal(await p.locator('.cm-tab[aria-pressed=true]').innerText(),'Deck 2');
   await tap('.cm-close');
 }
 await p.setViewportSize({width:390,height:844});await frame(p);
 await open();await tap('.cm-pin[aria-label="Stairs down · Deck 1"]');
 await settled('deck0',4);assert.equal((await get())[1],2);
 await tap('[data-sq=lead-ally]');await open();assert.match(await text(),/Rowan/);await capture('return');
 await tap('.cm-close');await p.reload();await start(p);
 assert.deepEqual((await get()).slice(0,3),['deck0',2,'ally']);
 await p.evaluate(()=>SquareUI.unmount());
 assert.equal(await p.locator('.cm-root').count(),0);
 assert.deepEqual(errors,[]);
 console.log('PASS public tower • one floor before passage • stop • tap to approach • arrow and automatic stair zoom',
   (marks.at(-1).edge/edge).toFixed(2)+'×');
 console.log('PASS restored observations • floor filter • inactive floor read only • one reverse via pin • leader retained after reload');
 console.log('PASS 390x844, 320x568 large, 568x320 • modal Back and Escape • touch targets ≥44 • no horizontal overflow');
 console.log('PASS fixed landmarks and field •',count,'same-floor animation frames • maximum drift',max,'CSS px • zero page errors or external requests');
}
(async()=>{
 const temp=fixture();
 let browser;
 try{
   browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
   console.log('Public 0.35 shell + current square modules +',temp.observer?'integrated pose':'temporary pose patch','• Chromium',browser.version());
   const p=await browser.newPage({isMobile:true,hasTouch:true,offline:true,viewport:{width:390,height:844}});
   await run(p,temp);
 }finally{await browser?.close();temp.clean()}
})().catch(e=>{console.error(e);process.exitCode=1});
