// A disposable desktop session and just the two phone surfaces. The browser
// sees the same actor projection as the phone, never the private writer.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const {open}=require('../campaign/session-desktop40.cjs');
const {model}=require('./world-session40.cjs');
const root=path.resolve(__dirname,'..'),source=file=>fs.readFileSync(path.join(root,'game',file),'utf8');
let phase='start';
async function test(browser,width,grouped){
 const temp=fs.mkdtempSync(path.join(root,'private/campaigns/production-maps/','disposable-'));
 const page=await browser.newPage({viewport:{width,height:width===320?568:844},offline:true,isMobile:true,hasTouch:true});
 const {dm,world,start,choose:step}=model(),base={play:(grouped?'1':'2').repeat(32),width};
 let store=open(temp,dm,world),view,n=0,cold=0,stops=0,scrolls=0,error=false;
 const input=q=>store.handle({...base,...q});
 function refresh(){
   store.close();store=open(temp,dm,world);
   const recovered=input({op:'resume'});
   a.deepEqual(recovered,view);view=recovered;cold++;
 }
 function choose(id){
   const op={op:'choose',stamp:view.stamp,choice:id,operation:(++n).toString(16).padStart(32,'0')};
   const prior=view.revision;
   view=input(op);a.equal(view.revision,prior+1);
   a.throws(()=>input(op));
 }
 const verb=k=>choose(view.actions.find(x=>x.verb===k).id);
 page.on('pageerror',()=>{error=true});
 page.on('request',r=>{if(!r.url().startsWith('data:'))error=true});
 async function render(){
   const payload={frame:view.frame,chart:view.chart,still:grouped};
   a(await page.evaluate(async ({frame,chart,still})=>{
     window.room?.dispose();window.map?.destroy();
     window.sent=[];
     const host=document.querySelector('#session-room'),side=document.querySelector('#session-map');
     window.map=ContextMap.mount(side);map.update(chart);
     window.room=RoomView.mount(host,frame,choice=>sent.push(choice),{still});
     if(!await room.ready)return false;
     return Math.abs(room.board.getBoundingClientRect().width)>100&&
       room.buttons.children.length===frame.portals.length&&
       room.buttons.scrollWidth<=room.buttons.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth;
   },payload));
 }
 async function routeSheet(){
   const observed=await page.evaluate(()=>{
     const host=document.querySelector('#session-map');
     const trigger=host.querySelector('.cm-trigger');
     trigger.click();
     const visible=map.expanded;
     const names=Array.from(host.querySelectorAll('.cm-visit'),n=>n.firstChild.textContent);
     const current=host.querySelector('.cm-visit[aria-current]')?.firstChild.textContent;
     const hidden=host.querySelector('.cm-chart').hidden;
     const labels=Array.from(host.querySelectorAll('.cm-exit'),n=>n.textContent);
     const closed=map.back()&&!map.expanded&&document.activeElement===trigger;
     return {names,current,labels,visible,hidden,closed};
   });
   a.deepEqual(observed,{names:view.chart.trail.visits,current:view.place,labels:view.chart.trail.exits,visible:true,hidden:true,closed:true});
 }
 async function floorSheet(){
   const levels=view.chart.trail.byFloor;
   const checks=await page.evaluate(()=>{
     const host=document.querySelector('#session-map');
     host.querySelector('.cm-trigger').click();
     const tabs=[...host.querySelectorAll('.cm-tab')];
     if(!tabs.length){map.back();return null}
     const read=key=>{
       tabs.find(t=>t.value===key).click();
       const marked=host.querySelector('.cm-room[aria-current]');
       return {names:Array.from(host.querySelectorAll('.cm-room'),n=>n.firstChild.textContent),
         current:marked?.firstChild.textContent??null,
         exits:host.querySelectorAll('.cm-exit').length,
         actions:host.querySelectorAll('.cm-routes button').length};
     };
     const other=read('other'),here=read('here');
     tabs[0].click();
     const count=host.querySelectorAll('.cm-visit').length;
     const ok=tabs.every(t=>t.getBoundingClientRect().height>=44&&t.scrollWidth<=t.clientWidth+1);
     map.back();tabs[2].click();
     return {other,here,count,ok,clean:!host.querySelector('.cm-room')&&!sent.length};
   });
   if(!levels){a.equal(checks,null);return}
   a.deepEqual(checks,{other:{names:levels.other,current:null,exits:0,actions:0},
     here:{names:levels.here,current:view.place,exits:view.chart.trail.exits.length,actions:0},
     count:view.chart.trail.visits.length,ok:true,clean:true});
 }
 function stairsPath(){
   const initial=grouped?step(start(),'group'):start(),queue=[[initial,[]]],seen=new Set();
   for(const [s,path] of queue){
     const here=s.play.at.hero;
     if(seen.has(here))continue;
     seen.add(here);
     const moves=dm.scene(s).actions.filter(x=>x.verb==='go');
     if(world.present(s,{width}).chart.trail.byFloor)
       return {path,inverse:moves.findIndex(x=>x.destination===dm.scene(s).visited.hero.at(-2))};
     for(const [index,x] of moves.entries())if(!seen.has(x.destination))
       queue.push([step(s,u=>u.id===x.id),[...path,index]]);
   }
   a.fail('No personal stair pair');
 }
 const tick=()=>page.evaluate(()=>advance());
 const sample=()=>page.evaluate(()=>({clicked:sent.slice(),...room.sample()}));
 async function tap(i,kind){
   const v=view.frame,p=v.portals[i];
   const pos=await page.evaluate(({i,kind,frame})=>{
     const el=kind==='label'?room.buttons.children[i]:kind==='stop'?room.stop:room.board;
     const box=el.getBoundingClientRect();
     if(el!==room.board)return [box.x+box.width/2,box.y+box.height/2];
     const [x,y]=frame.views[room.sample().angle].points[frame.portals[i][kind]];
     return [box.x+x*box.width/frame.width,box.y+y*box.height/frame.height];
   },{i,kind,frame:v});
   if(pos[1]<0||pos[1]>=page.viewportSize().height)scrolls++;
   await page.touchscreen.tap(...pos);
   return p;
 }
 async function activate(i,kind){
   const c=await tap(i,kind);
   await tick();
   const s=await sample();a.deepEqual(s.clicked,[c.choice]);a(s.done);
   choose(c.choice);refresh();
 }
 try{
   await page.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><main id="areaRoot"><div class="ar-page"><div id="session-map"></div><div id="session-room"></div></div></main>');
   await page.addStyleTag({content:source('style.css')+source('area.css')+source('minimap.css')+
     '#areaRoot{display:block!important} #areaRoot .ar-page{padding:0;width:100%;height:100dvh;overflow:auto}'});
   await page.addScriptTag({content:source('minimap.js')});
   await page.evaluate(()=>{
     let seq=0,now=0;const jobs=new Map();
     window.requestAnimationFrame=fn=>{jobs.set(++seq,fn);return seq};
     window.cancelAnimationFrame=id=>jobs.delete(id);
     window.advance=()=>{
       for(let i=0;i<50&&jobs.size;i++){
         const callbacks=[...jobs.values()];jobs.clear();now+=120;
         for(const fn of callbacks)fn(now);
       }
     };
   });
   phase='new';
   view=input({op:'new',draft:null});const initial=view.place;
   if(grouped)verb('group');
   await render();await routeSheet();
   phase='entry';
   await activate(0,grouped?'label':'point');a.notEqual(view.place,initial);
   const second=view.place;await render();await routeSheet();
   if(!grouped){
     phase='switch';
     verb('switch');refresh();a.equal(view.place,initial);await render();await routeSheet();
     a.equal(view.chart.trail.visits.length,1);
     verb('switch');refresh();await render();
   }
   async function stopAndApproach(index){
     phase='stop';
     const rect=()=>page.evaluate(()=>room.board.getBoundingClientRect().toJSON());
     const before=await rect();
     await tap(index,'label');a((await sample()).busy);
     a.deepEqual(await rect(),before);
     await tap(index,'stop');await tick();
     const halted=await sample();a(!halted.busy&&!halted.clicked.length);
     a.deepEqual(await rect(),before);stops++;
     refresh();await render();
     phase='approach';
     const option=await tap(index,'at');await tick();const staged=await sample();
     a.equal(staged.staged,option.at);a(!staged.clicked.length);a.deepEqual(await rect(),before);
     await activate(index,'point');
   }
   phase='second';
   a.equal(view.frame.portals.length,2);
   if(grouped)await activate(1,'point');else await stopAndApproach(1);
   a(view.place!==initial&&view.place!==second);
   await render();await routeSheet();
   phase='reverse';
   if(grouped){
     // The next branch has a measured joint approach. Interrupt without
     // committing, then resume the old landing to use its actual return.
     const i=view.frame.portals.findIndex(p=>p.steps.length);
     a(i>=0);await tap(i,'label');a((await sample()).busy);
     await tap(i,'stop');await tick();a(!(await sample()).clicked.length);stops++;
     refresh();await render();
   }
   const back=view.frame.portals.findIndex(p=>p.at!==null&&!p.steps.length);
   a(back>=0);await activate(back,'label');a.equal(view.place,second);
   await render();await activate(0,'point');a.equal(view.place,initial);
   await render();await routeSheet();a(!error&&!scrolls);
   phase='stairs';
   const {path,inverse}=stairsPath();
   let prior;
   for(const ordinal of path){
     a(!view.chart.trail.byFloor);
     prior=view.place;
     choose(view.actions.filter(x=>x.verb==='go')[ordinal].id);
   }
   refresh();await render();await floorSheet();
   const reached=view.place,levels=view.chart.trail.byFloor;
   a.deepEqual(levels.here,[reached]);a.equal(levels.other.at(-1),prior);
   a(!levels.other.includes(initial));
   verb('switch');refresh();await render();await floorSheet();
   if(grouped)a.deepEqual(view.chart.trail.byFloor,levels);
   else a(!view.chart.trail.byFloor);
   verb('switch');refresh();await render();
   // Two legitimate controls may share an approach. Match the accepted
   // inverse, never the first marker at a landing.
   const selected=view.actions.filter(x=>x.verb==='go')[inverse];
   const reverse=view.frame.portals.findIndex(p=>p.choice===selected.id);
   a(reverse>=0);
   await activate(reverse,'label');a.equal(view.place,prior);
   await render();await floorSheet();
   a.deepEqual(view.chart.trail.byFloor,{here:levels.other,other:levels.here});
   a(!error&&!scrolls);
   console.log('PASS',width,grouped?'grouped + reduced motion':'solo + manual approach and switch',
       'direct, label,',5+path.length,'crossings,',stops,'Stop,',cold,'cold reopens,',n,
       'stale requests denied, personal floor filters and return, no overflow or requests');
 }finally{
   store.close();await page.close();
   fs.rmSync(temp,{recursive:true,force:true});
 }
}
async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-gpu','--disk-cache-size=1']});
 try{await test(browser,320,false);await test(browser,390,true)}finally{await browser.close()}
}
run().catch(e=>{console.log('HOLD touch verification',phase,e.name,Array.from(e.stack.matchAll(/world-room-touch40.cjs:(\d+)/g),m=>m[1]).slice(0,5));process.exitCode=1});
