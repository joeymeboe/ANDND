// Public multi-floor integration. The retained public board boots in a new
// temporary directory. Only its observation adapter is replaced at runtime.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const {fixture,start}=require('./minimap-fixture.cjs');
const {observation,project}=require('./house-map-tower.cjs');
const frames=p=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
const record=process.argv.includes('--record');
const evidence=path.resolve(__dirname,'../evidence/production/death-house');
const modes=[[320,568,false],[320,568,true],[390,844,false],[390,844,true]];
let stage='';
function install(){
 const raw=Square.chart,whole=Square.view;
 Square.chart=(map,state)=>{
   const input=raw(map,state);
   return input&&project(observation(input,state),state.selected,state.revision);
 };
 // The legacy tower labels expose the next deck even before crossing. Give
 // the disposable board the same known exits and labels as its personal map.
 Square.view=(m,s)=>{
   const view=whole(m,s),packet=Square.chart(m.doc,s);
   const level=packet.chart.floors.find(f=>f.id===s.floor);
   return {...view,links:view.links.flatMap(l=>{
     const i=level.links.findIndex(e=>e.id===l.id);
     return i===-1?[]:[{...l,label:packet.trail.exits[i]}];
   })};
 };
 const set=Storage.prototype.setItem;
 window.writes=0;
 Storage.prototype.setItem=function(key,value){
   if(key==='public-tower')writes++;
   return set.call(this,key,value);
 };
 // Check actual canvas coordinates and opacity, independently of the zoom
 // algorithm. Measure a tile's projected top edge and the visible marker.
 const proto=CanvasRenderingContext2D.prototype;
 for(const k of ['beginPath','lineTo','fill','clearRect','resetTransform']){
   const native=proto[k];
   proto[k]=function(...args){
     const c=this.canvas;
     if(c.matches('.cm-preview,.cm-map')){
       const s=c.measured??={};
       if(k==='clearRect'||k==='resetTransform')c.measured={};
       if(k==='beginPath')s.points=[];
       if(k==='lineTo')s.points?.push(args);
       if(k==='fill'){
         if(['#668891','#73969d'].includes(this.fillStyle)){
           const [[x,y],[u,v]]=s.points;
           s.edge=Math.hypot(u-x,v-y);
         }
         if(this.fillStyle==='#a38e6e')s.wall=this.globalAlpha;
         if(this.fillStyle==='#79ffd5')s.direction='arrow';
         if(this.fillStyle==='#80f8d1')s.direction='dot';
       }
     }
     return native.apply(this,args);
   };
 }
 window.measure=()=>{
   const mint=selector=>{
     const canvas=document.querySelector(selector),ctx=canvas.getContext('2d');
     const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;
     let n=0;
     for(let i=0;i<data.length;i+=4){
       if(data[i]>=108&&data[i]<134&&data[i+1]>=240&&data[i+2]>=198&&data[i+2]<228&&data[i+3]>245)n++;
     }
     return {edge:canvas.measured.edge,mint:n,wall:canvas.measured.wall,direction:canvas.measured.direction};
   };
   return {preview:mint('.cm-preview'),expanded:mint('.cm-map')};
 };
 window.watch=()=>{
   if(window.steady)throw Error('Overlapping camera check');
   const stats={frames:0,drift:0,unsafe:0,walking:0};
   let baseline;
   const frame=()=>{
     const {surface:s,state}=SquareUI.current;
     const box=document.querySelector('.sq-board').getBoundingClientRect();
     const points=[[0,0],[4,4],[2,1]].map(([q,r])=>s.cam.xy(s.xy({q,r})));
     const coords=[box.x,box.y,box.width,box.height,...points.flatMap(p=>[p.x,p.y])];
     if(!baseline)baseline={floor:state.floor,coords};
     if(baseline.floor!==state.floor)return;
     stats.frames++;
     stats.drift=Math.max(stats.drift,...coords.map((u,i)=>Math.abs(u-baseline.coords[i])));
     if(state.walk){
       stats.walking++;
       if(!document.querySelector('.cm-trigger:disabled')||document.querySelector('.cm-sheet[open]')||
           !document.querySelector('[data-sq=stop]'))stats.unsafe++;
     }
     stats.timer=requestAnimationFrame(frame);
   };
   window.steady=stats;frame();
 };
 window.finishWatch=()=>{
   const result=window.steady;
   cancelAnimationFrame(result.timer);delete result.timer;window.steady=null;
   return result;
 };
 window.fit=()=>{
   const root=document.querySelector('.cm-root'),dialog=root.querySelector('dialog');
   const nodes=[...root.querySelectorAll('button,.cm-status,.cm-title,.cm-position,.cm-label,.cm-name,.cm-chart,.cm-hint,.cm-tab,.cm-room,.cm-visit,.cm-exit')];
   const shown=nodes.filter(n=>n.getClientRects().length&&(!!n.closest('dialog')===dialog.open));
   const failures=[];
   for(const n of shown){
     const {x,width,height}=n.getBoundingClientRect();
     if(x<-.6||x+width>innerWidth+.6||n.scrollWidth>n.clientWidth+1||
       (n.tagName==='BUTTON'&&(width<43.9||height<43.9)))failures.push([n.className,width,height,n.scrollWidth,n.clientWidth]);
   }
   const buttons=shown.filter(n=>n.tagName==='BUTTON');
   for(const [i,a] of buttons.entries())for(const b of buttons.slice(i+1)){
     const x=a.getBoundingClientRect(),y=b.getBoundingClientRect();
     if(Math.min(x.right,y.right)>Math.max(x.left,y.left)+.5&&Math.min(x.bottom,y.bottom)>Math.max(x.top,y.top)+.5)
       failures.push(['overlap',a.className,b.className]);
   }
   if(dialog.open&&(dialog.scrollWidth>dialog.clientWidth+1||dialog.getBoundingClientRect().bottom>innerHeight+.5))
     failures.push(['sheet bounds']);
   return failures;
 };
}
async function run(browser,temp,width,height,large){
 const tag=width+'x'+height+' '+(large?'large':'regular');
 const p=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,offline:true,
   reducedMotion:large?'reduce':'no-preference'});
 p.setDefaultTimeout(5500);
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(!/^(file:|data:|blob:)/.test(r.url()))errors.push('external request')});
 const tap=sel=>p.locator(sel).tap(),focus=sel=>p.evaluate(s=>document.activeElement.matches(s),sel);
 const capture=async name=>{
   if(record)await p.screenshot({path:path.join(evidence,'map-ui-'+name+'.png')});
 };
 const fit=async()=>assert.deepEqual(await p.evaluate(()=>fit()),[]);
 const mark=s=>{stage=tag+' '+s};
 const state=()=>p.evaluate(()=>{
   const s=SquareUI.current.state;
   return {floor:s.floor,revision:s.revision,selected:s.selected,arrivals:s.arrivals,writes,projection:towerChart()};
 });
 const watch=()=>p.evaluate(()=>watch());
 let count=0,drift=0,moving=0;
 const finish=async travel=>{
   await frames(p);
   const stats=await p.evaluate(()=>finishWatch());
   count+=stats.frames;drift=Math.max(drift,stats.drift);moving+=stats.walking;
   assert(stats.frames>=1&&stats.drift<=.5&&!stats.unsafe,JSON.stringify(stats));
   if(travel)assert(stats.walking);
 };
 const settle=async(floor,arrivals)=>{
   await p.waitForFunction(([f,n])=>{
     const s=SquareUI.current?.state;return s&&!s.walk&&s.floor===f&&s.arrivals===n;
   },[floor,arrivals]);await frames(p);
 };
 const boot=async()=>{
   await p.goto(temp.url);
   await p.addScriptTag({content:observation.toString()+'\n'+project.toString()+'\n('+install.toString()+')();'});
   await p.evaluate(large=>document.getElementById('areaRoot').classList.toggle('ar-large',large),large);
   await start(p);await frames(p);
   assert.equal(await p.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),large);
   await fit();
 };
 const open=async()=>{
   await tap('.cm-trigger');await frames(p);await fit();
   assert(await focus('.cm-close:enabled'));
   assert.equal(await p.locator('.cm-trigger').getAttribute('aria-expanded'),'true');
 };
 const back=async selector=>{
   assert(await p.evaluate(()=>SquareUI.back()));
   assert(await focus(selector));
 };
 const meter=async heading=>{
   const result=await p.evaluate(()=>measure());
   for(const m of Object.values(result)){
     assert(m.mint>=12&&m.edge>0,JSON.stringify(m));assert.equal(m.direction,heading);
   }
   return result;
 };
 const select=async id=>{await tap('[data-sq=lead-'+id+']');await frames(p)};
 const verify=async(previous)=>{
   const after=await state();
   assert.equal(after.writes,0);
   assert.deepEqual(after,{...previous,writes:0});
 };
 try{
   mark('fresh corridor');await boot();await settle('deck0',0);
   const initial=await state();
   assert.equal(initial.selected,'hero');assert.equal(initial.projection.chart.floors.length,1);
   await watch();await open();
   const corridor=await meter('arrow');
   assert.match(await p.locator('.cm-status').innerText(),/Elara · Facing north/);
   assert.equal(await p.locator('.cm-pin').getAttribute('aria-label'),'Stairs up');
   assert.equal(await p.locator('.cm-trigger').getAttribute('aria-description'),'Square 0, 0');
   assert.equal(await p.locator('button.cm-route').count(),1);
   assert.equal(await p.locator('div.cm-route').count(),1);
   assert.doesNotMatch(await p.locator('.cm-root').innerText(),/Deck [23]|annex|concealed/);
   if(width===390&&!large)await capture('corridor');
   await tap('div.cm-route');await tap('.cm-mode');await fit();
   assert(await focus('.cm-mode'));
   assert.equal(await p.locator('.cm-visit[aria-current]').count(),1);
   assert.equal(await p.locator('.cm-map:visible,.cm-routes button').count(),0);
   await back('.cm-mode');await fit();
   await tap('.cm-close');assert(await focus('.cm-trigger'));
   await p.keyboard.press('Enter');assert(await focus('.cm-close'));
   await p.keyboard.press('Shift+Tab');assert(await focus('.cm-mode'));
   await p.keyboard.press('Enter');await p.keyboard.press('Escape');assert(await focus('.cm-mode'));
   await p.keyboard.press('Escape');assert(await focus('.cm-trigger'));
   assert.deepEqual(await state(),initial);await finish(false);
   mark('different observations');await select('ally');
   const ally=await state();
   await watch();await open();
   const broad=await meter('dot');
   assert(broad.expanded.wall>0&&broad.expanded.wall<.75);
   assert(corridor.preview.edge>broad.preview.edge*1.2);
   assert.equal(await p.locator('.cm-status').innerText(),'Rowan');
   assert.equal(await p.locator('.cm-pin,button.cm-route').count(),0);
   if(width===390&&!large)await capture('hall');
   await back('.cm-trigger');await finish(false);assert.deepEqual(await state(),ally);
   mark('interrupted stairs');await select('hero');await watch();await open();
   await tap('.cm-pin');await p.waitForSelector('[data-sq=stop]');
   assert(await p.locator('.cm-trigger').isDisabled());
   const trigger=await p.locator('.cm-trigger').boundingBox();
   await p.touchscreen.tap(trigger.x+trigger.width/2,trigger.y+trigger.height/2);
   assert.equal(await p.locator('.cm-sheet[open]').count(),0);
   assert(await p.locator('[data-sq=stop]').isVisible());
   await tap('[data-sq=stop]');await settle('deck0',0);await finish(true);
   assert.deepEqual((await state()).projection.chart.active,initial.projection.chart.active);
   mark('cross and restore');await watch();await open();await tap('button.cm-route');await settle('deck1',1);await finish(true);
   const up=await state();await boot();await settle('deck1',1);await verify(up);
   const upstairs=await state();await watch();await open();
   assert.equal(await p.locator('.cm-tab[aria-current]').innerText(),'Deck 2');
   assert.equal(await p.locator('.cm-pin').getAttribute('aria-label'),'Stairs down · Deck 1');
   assert.doesNotMatch(await p.locator('.sq-root').innerText(),/Deck 3|annex|concealed/i);
   const landing=await meter('arrow');assert(landing.preview.edge>corridor.preview.edge);
   if(width===320&&large)await capture('stairs');
   await tap('.cm-tab:first-child');await fit();
   assert.match(await p.locator('.cm-status').innerText(),/Elara is on Deck 2/);
   assert.equal(await p.locator('.cm-pin,button.cm-route').count(),0);
   assert.equal(await p.locator('.cm-position').innerText(),'Visited floor · View only');
   assert(await p.locator('.cm-map').evaluate(el=>+getComputedStyle(el).opacity<1));
   if(width===390&&large)await capture('visited');
   await tap('.cm-mode');await fit();
   for(const view of ['other','here','recent']){
     await tap('.cm-tab[value='+view+']');await fit();
     assert.equal(await p.locator('.cm-routes button').count(),0);
     assert.equal(await p.locator('.cm-routes [aria-current]').count(),view==='other'?0:1);
   }
   if(width===390&&large)await capture('trail');
   await tap('.cm-mode');
   assert.equal(await p.locator('.cm-tab[aria-pressed=true]').innerText(),'Deck 1');
   await tap('.cm-tab[aria-current]');await fit();await back('.cm-trigger');await finish(false);
   assert.deepEqual(await state(),upstairs);
   mark('companion cold resume');await select('ally');const other=await state();
   assert.notDeepEqual(other.projection.chart.floors,up.projection.chart.floors);
   await boot();await settle('deck1',1);await verify(other);await open();await meter('dot');
   assert.equal(await p.locator('.cm-status').innerText(),'Rowan');await tap('.cm-close');
   mark('return');await select('hero');await watch();await open();await tap('.cm-pin');await settle('deck0',2);await finish(false);
   const returned=await state();assert.equal(returned.projection.chart.floors.length,2);
   await boot();await settle('deck0',2);await verify(returned);await open();await meter('arrow');
   assert.equal(await p.locator('.cm-pin').getAttribute('aria-label'),'Stairs up · Deck 2');
   await back('.cm-trigger');
   assert.deepEqual(errors,[]);assert.equal((await state()).writes,0);
   console.log('PASS',tag,large?'reduced motion':'normal motion','scale px/square',
     JSON.stringify({corridor:corridor.preview.edge.toFixed(2),hall:broad.preview.edge.toFixed(2),stairs:landing.preview.edge.toFixed(2)}),
     'mint pixels',corridor.preview.mint,broad.preview.mint,'wall alpha',broad.expanded.wall.toFixed(2));
   console.log('PASS',tag,'two actors, Stop and reopen, two crossings, three cold restores, Trail, prior floor, Back and focus, zero browsing writes,',
     count,'same-floor frames,',moving,'during motion, maximum drift',drift,'CSS px');
 }finally{await p.close()}
}
(async()=>{
 const temp=fixture();
 if(record)fs.mkdirSync(evidence,{recursive:true});
 let browser;
 try{
   browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
     args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
   for(const mode of modes)await run(browser,temp,...mode);
 }finally{await browser?.close();temp.clean()}
})().catch(e=>{console.error('HOLD',stage,e.stack.slice(0,1200));process.exitCode=1});
