// Only synthetic points, generated flat PNGs and disposable offline pages.
// Explicit animation timestamps make every input interruptible without waiting.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const source=file=>fs.readFileSync(path.resolve(__dirname,'../game',file),'utf8');

async function check(browser,width,height){
 const page=await browser.newPage({viewport:{width,height},offline:true,isMobile:true,hasTouch:true});
 const errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 page.on('request',r=>{if(!r.url().startsWith('data:'))errors.push('request')});
 await page.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><main></main><aside></aside>');
 await page.addStyleTag({content:source('style.css')+'\n'+source('minimap.css')});
 await page.addScriptTag({content:source('minimap.js')});
 await page.evaluate(w=>{
   const frames=new Map();
   let serial=0,now=0;
   window.requestAnimationFrame=f=>{frames.set(++serial,f);return serial};
   window.cancelAnimationFrame=id=>frames.delete(id);
   window.tick=(ms=100)=>{
     now+=ms;
     const jobs=Array.from(frames.values());frames.clear();
     jobs.forEach(f=>f(now));return frames.size;
   };
   window.host=document.querySelector('main');
   host.style.height='calc(100dvh - 78px)';
   window.changed=[];
   window.sent=[];
   window.input=()=>{
     const surface=document.createElement('canvas');
     surface.width=w;surface.height=336;
     const pen=surface.getContext('2d');
     const points=[[48,248],[100,250],[60,179],[110,179],[80,105],[80,52],[w-85,92],[w-80,48],
       [225,159],[w-52,253],[164,74],[161,269],[135,157]];
     return {width:w,height:336,actors:[0,1],
       views:['#134358','#214257'].map((color,i)=>{
         pen.fillStyle=color;pen.fillRect(0,0,w,336);
         return {image:surface.toDataURL(),points:points.map(([x,y],j)=>[i&&j?w-x:x,y])};
       }),
       portals:[
         {point:5,at:4,label:'Open the gate',available:true,choice:'opaque-ONE',
           steps:[{actor:0,point:2},{actor:1,point:3},{actor:0,point:4}]},
         {point:7,at:6,label:'Locked door',available:false,steps:[]},
         {point:8,at:null,label:'Return <b>down</b>',choice:'opaque-TWO',available:true,steps:[]},
         {point:9,at:null,label:'Unseen',choice:'private',available:true,hidden:true,steps:[]},
         {point:10,at:null,label:'No permission',available:true,steps:[]},
         {point:11,at:null,label:'Not discovered',choice:'secret',available:true,discovered:false,steps:[]}
       ]};
   };
   window.draw=(data=input(),select=id=>sent.push(id),still=false)=>{
     window.changed=[];window.sent=[];
     window.data=data;window.session=new AbortController();
     window.panel=RoomView.mount(host,data,select,{still,signal:session.signal,onViewChange:i=>changed.push(i)});
     return panel.ready;
   };
   window.getPoint=target=>{
     const {x,y,width,height}=panel.board.getBoundingClientRect();
     if(typeof target==='number'){
       const [px,py]=data.views[panel.sample().angle].points[target];
       return [x+width*px/data.width,y+height*py/data.height];
     }
     const el=target==='stop'?panel.stop:panel.buttons.children[Number(target)];
     const b=el.getBoundingClientRect();
     return [b.x+b.width/2,b.y+b.height/2];
   };
   window.bounds=()=>{
     const {x,y,width,height}=panel.board.getBoundingClientRect();
     const pixel=Array.from(panel.board.getContext('2d').getImageData(4,4,1,1).data);
     return {x,y,width,height,pixel};
   };
   window.run=()=>{
     const poses=[];
     do{
       tick();poses.push({bounds:bounds(),state:panel.sample()});
       if(poses.length>12)throw Error('animation did not end');
     }while(frames.size);
     return {sent,poses,state:panel.sample()};
   };
 },width);
 const prepare=async()=>assert.equal(await page.evaluate(()=>draw()),true);
 const tap=async key=>page.touchscreen.tap(...await page.evaluate(t=>getPoint(t),key));
 const drag=async(key,dx,back=false)=>{
   const [x,y]=await page.evaluate(t=>getPoint(t),key);
   await page.mouse.move(x,y);await page.mouse.down();
   await page.mouse.move(x+dx,y,{steps:3});
   if(back)await page.mouse.move(x,y,{steps:3});
   await page.mouse.up();
 };
 const state=()=>page.evaluate(()=>({sent,changed,...panel.sample()}));
 const run=()=>page.evaluate(()=>run());
 const bounds=()=>page.evaluate(()=>bounds());
 await prepare();
 const first=await bounds();
 assert.ok(first.width>200&&first.height>200);
 assert.ok(Math.abs(first.width/first.height-width/336)<.001,JSON.stringify(first));
 assert.deepEqual(first.pixel,[19,67,88,255]);
 const layout=await page.evaluate(()=>({
   text:host.textContent,html:host.innerHTML,hidden:panel.stop.hidden,buttons:[...panel.buttons.children].map(b=>{
     const r=b.getBoundingClientRect();
     return {disabled:b.disabled,ok:r.width>=44&&r.height>=44&&r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&
       b.scrollHeight<=b.clientHeight&&b.scrollWidth<=b.clientWidth};
   })
 }));
 assert.equal(layout.hidden,true);
 assert.doesNotMatch(layout.html,/opaque-|private|Unseen|No permission|Not discovered|<b>|Walking|joystick/i);
 assert.match(layout.text,/<b>down<\/b>/);
 assert.deepEqual(layout.buttons,[false,true,false].map(disabled=>({disabled,ok:true})));
 await tap(7);await tap('1');await tap(9);await tap(10);await tap(11);
 assert.deepEqual((await run()).sent,[]);
 assert.equal((await state()).staged,null);
 await tap(5);
 assert.ok((await state()).busy);
 assert.deepEqual(await bounds(),first);
 const partial=await page.evaluate(()=>{tick();tick();return panel.sample()});
 assert.deepEqual(partial.actors,[2,1]);
 await tap('stop');
 assert.deepEqual((await run()).sent,[]);
 assert.deepEqual((await state()).actors,[0,1]);
 assert.deepEqual(await bounds(),first);
 await tap('0');
 await page.mouse.move(...await page.evaluate(()=>getPoint('stop')));
 await page.mouse.down();
 assert.equal(await page.evaluate(()=>{tick();tick(1500);return panel.sample().busy}),true);
 await page.mouse.up();
 assert.deepEqual((await run()).sent,[]);
 assert.equal((await state()).busy,false);
 await tap(5);
 const direct=await run();
 assert.deepEqual(direct.sent,['opaque-ONE']);
 assert.deepEqual(direct.state.actors,[4,3]);
 assert.ok(direct.state.done&&direct.poses.every(p=>JSON.stringify(first)===JSON.stringify(p.bounds)));
 await tap('0');await tap(8);
 assert.deepEqual((await run()).sent,['opaque-ONE']);
 await prepare();await tap('0');
 assert.deepEqual(await run(),direct);
 await prepare();await tap(4);
 const staged=await run();
 assert.deepEqual(staged.sent,[]);assert.deepEqual(staged.state.actors,[4,3]);
 assert.equal(staged.state.staged,4);
 await tap(5);assert.deepEqual((await state()).sent,['opaque-ONE']);
 await prepare();await drag(5,40,true);assert.deepEqual((await run()).sent,[]);
 await tap(5);await drag(5,48);
 const rotated=await state();
 assert.deepEqual(rotated.changed,[1]);assert.equal(rotated.busy,false);
 assert.deepEqual(rotated.actors,[0,1]);assert.deepEqual((await bounds()).pixel,[33,66,87,255]);
 await tap(4);assert.equal((await run()).state.staged,4);
 await drag(5,-44);assert.deepEqual((await state()).changed,[1,0]);
 assert.equal((await state()).staged,null);assert.deepEqual(await bounds(),first);
 await tap(8);assert.deepEqual((await state()).sent,['opaque-TWO']);
 await prepare();await tap('2');assert.deepEqual((await state()).sent,['opaque-TWO']);
 const interrupts=['blur','pagehide','resize','cancel','hide','abort','replace','detach','dispose','remount'];
 for(const why of interrupts){
   await prepare();await tap('0');
   const check=await page.evaluate(async why=>{
     const old=panel,button=old.buttons.children[0];
     tick();tick();
     if(why==='cancel')old.board.dispatchEvent(new PointerEvent('pointercancel'));
     else if(why==='hide'){
       Object.defineProperty(document,'hidden',{configurable:true,value:true});
       document.dispatchEvent(new Event('visibilitychange'));delete document.hidden;
     }
     else if(why==='abort')session.abort();
     else if(why==='replace')host.replaceChildren();
     else if(why==='detach'){host.remove();await Promise.resolve();document.body.prepend(host)}
     else if(why==='dispose'){old.dispose();old.dispose()}
     else if(why==='remount')await draw();
     else window.dispatchEvent(new Event(why));
     await Promise.resolve();
     if(old.board.isConnected===false)button.click();
     for(let i=0;i<6;i++)tick();
     return {busy:old.sample().busy,old:old.board.isConnected,sent,active:host.contains(panel.board)};
   },why);
   const active=['blur','pagehide','resize','cancel','hide'].includes(why);
   assert.deepEqual(check,{busy:false,old:active,sent:[],active:active||why==='remount'},why);
 }
 assert.ok(await page.evaluate(()=>draw(input(),undefined,true)));
 await tap('0');
 const still=await run();
 assert.deepEqual(still.sent,direct.sent);assert.deepEqual(still.state,direct.state);
 assert.ok(still.poses.slice(0,-1).every(p=>String(p.state.actors)==='0,1'));
 await page.emulateMedia({reducedMotion:'reduce'});
 await prepare();
 await page.evaluate(()=>panel.buttons.children[0].focus());await page.keyboard.press('Enter');
 assert.ok(await page.evaluate(()=>document.activeElement===panel.stop));
 await page.keyboard.press('Enter');assert.deepEqual((await run()).sent,[]);
 await page.keyboard.press('Enter');
 const reduced=await run();
 assert.deepEqual(reduced,still);
 assert.deepEqual(reduced.sent,direct.sent);assert.deepEqual(reduced.state,direct.state);
 assert.ok(reduced.poses.slice(0,-1).every(p=>String(p.state.actors)==='0,1'));
 const crowded=await page.evaluate(async()=>{
   const f=input();
   for(const [n,point] of [9,10,11].entries())f.portals.push({...f.portals[0],point,
     at:null,steps:[],label:'Take the long way around the courtyard '+n,choice:'opt-'+n});
   if(!await draw(f))return false;
   const area=bounds();
   if(area.height<180||Math.abs(area.width/area.height-f.width/f.height)>.001)return false;
   const labels=[...panel.buttons.children];
   if(labels.length!==6||!labels.every(el=>el.clientHeight>=44&&el.clientWidth>=44&&
     el.scrollWidth===el.clientWidth&&el.scrollHeight===el.clientHeight))return false;
   labels[0].click();tick();
   if(panel.stop.hidden||JSON.stringify(bounds())!==JSON.stringify(area))return false;
   panel.stop.click();
   if(JSON.stringify(bounds())!==JSON.stringify(area))return false;
   host.style.height='auto';
   const natural=bounds();
   return natural.width>200&&natural.height>180&&Math.abs(natural.width/natural.height-f.width/f.height)<.001;
 });
 assert.ok(crowded,'six controls and variable height');
 const rejects=await page.evaluate(async()=>{
   const bad=[];
   for(const invalid of ['https://invalid.example/','data:image/png;base64,bad']){
     const f=input();f.views[1].image=invalid;
     bad.push(!await draw(f)&&!host.children.length);
   }
   const stale=draw();const current=draw();
   bad.push(!await stale&&await current&&host.contains(panel.board));
   const unknown=input();unknown.portals=unknown.portals.slice(3);
   bad.push(await draw(unknown)&&!panel.buttons.children.length&&panel.stop.hidden&&panel.board.getAttribute('aria-label')==='Room');
   const source=input();source.actors[1]=null;source.portals=source.portals.slice(2,3);
   const p=draw(source,id=>{sent.push(id);return false});
   source.portals[0].choice='other';
   bad.push(await p&&panel.sample().actors[1]===null);
   panel.buttons.children[0].click();panel.buttons.children[0].click();
   bad.push(JSON.stringify(sent)==='["opaque-TWO"]');
   panel.dispose();bad.push(!host.children.length);
   return bad;
 });
 assert.ok(rejects.every(Boolean),JSON.stringify(rejects));
 await page.close();
 assert.deepEqual(errors,[]);
 console.log('PASS',width+'x'+height,'direct, label, staged, instant, rotation, held Stop, steady six-label tray, still setting, system reduced motion, keyboard, '+interrupts.length+' interrupts, visibility, stale decode and single dispatch');
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-gpu','--disk-cache-size=1']});
 try{
   await check(browser,320,568);await check(browser,390,844);
   console.log('PASS synthetic frames, inline PNGs only, no external requests');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
