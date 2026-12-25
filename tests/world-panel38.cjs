// Restricted offline panel, no recording, persisted state, IDs, source text,
// unfiltered links or tickets in Chromium. Errors report only local test lines.
'use strict';
const a=require('node:assert/strict'),{chromium}=require('playwright');
const {mount}=require('../campaign/room-touch31.cjs');
const {fixtures}=require('./world-crossing38.cjs');
const {open}=require('../campaign/room-crossing38.cjs');
const {fingerprint}=require('../campaign/rules-expansion/record.cjs');
let phase=0;
async function main(){
 const rows=fixtures(), errors=[],results=[],counts={normal:0,reduced:0,manual:0,interruptions:0,unavailable:0};
 let head=rows[0].sample;
 const editor=open('editor',()=>head);
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-gpu','--disk-cache-size=1']});
 try{
   const pages={};
   for(const width of [320,390]){
     const page=pages[width]=await browser.newPage({viewport:{width,height:width===320?568:844},offline:true,isMobile:true,hasTouch:true});
     page.on('pageerror',()=>errors.push('script'));
     page.on('request',r=>{if(!r.url().startsWith('data:'))errors.push('request')});
     await page.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><body style="margin:0"><main></main>');
     await page.addScriptTag({content:mount.toString()});
     await page.evaluate(()=>{
       let clock=0;const jobs=new Map();
       window.requestAnimationFrame=f=>{jobs.set(++clock,f);return clock};
       window.cancelAnimationFrame=id=>jobs.delete(id);
       window.tick=()=>{
         const callbacks=[...jobs.values()];jobs.clear();
         callbacks.forEach(f=>f(clock*20));return jobs.size;
       };
       window.playCount=0;
       window.AudioContext=window.webkitAudioContext=window.Audio=class{constructor(){playCount++}};
       HTMLMediaElement.prototype.play=()=>{playCount++};
       window.host=document.querySelector('main');
       window.draw=()=>{
         window.events=[];window.rotations=0;
         const panel=mount(host,window.frame,id=>{events.push(id);return true},{onViewChange:()=>rotations++});
         window.panel=panel;
       };
       window.show=async data=>{
         window.panel?.dispose();
         for(const v of data.views){
           const img=new Image();img.src=v.image;await img.decode();v.image=img;
         }
         window.frame=data;draw();
       };
       window.rect=()=>{
         const {x,y,width,height}=panel.board.getBoundingClientRect();return [x,y,width,height];
       };
     });
   }
   const exercised=new Set();
   for(const {sample,frame:record} of rows){
     phase=1;head=sample;
     const {ticket,frame}=await editor.capture();a(ticket&&frame);
     const id=record.portal,page=pages[frame.width];
     await page.evaluate(data=>show(data),frame);
     const [x,y,w,h]=await page.evaluate(()=>rect());
     const destination=frame.portals[id];
     const tap=async key=>{
       const [px,py]=frame.views[0].points[key];
       await page.touchscreen.tap(x+px*w/frame.width,y+py*h/frame.height);
     };
     if(!exercised.has(frame.width)&&destination.steps.length>=2){
       phase=2;exercised.add(frame.width);
       const [px,py]=frame.views[0].points[destination.point];
       for(const cause of ['blur','pagehide','replace','dispose','camera','cancel']){
         await tap(destination.point);
         a((await page.evaluate(()=>panel.sample())).busy);
         if(cause==='camera'||cause==='cancel'){
           await page.mouse.move(x+px,y+py);await page.mouse.down();
           await page.evaluate(()=>{for(let i=0;i<20;i++)tick()});
           if(cause==='camera')await page.mouse.move(x+px+40,y+py);
           else await page.evaluate(()=>panel.board.dispatchEvent(new PointerEvent('pointercancel',{pointerId:1})));
           await page.mouse.up();
         }
         const checks=await page.evaluate(({cause,id})=>{
           const old=panel,button=panel.buttons.children[id];
           if(cause==='replace'){host.replaceChildren();tick();draw();old.dispose()}
           if(cause==='dispose'){old.dispose();button.click()}
           if(cause==='blur'||cause==='pagehide')window.dispatchEvent(new Event(cause));
           for(let i=0;i<30;i++)tick();
           const ok=!old.sample().busy&&!events.length&&(!['replace','dispose'].includes(cause)||!button.onclick)&&
             (cause!=='replace'||host.contains(panel.board))&&(cause!=='camera'||rotations===1);
           panel.dispose();draw();return ok;
         },{cause,id});
         a(checks);counts.interruptions++;
       }
     }
     phase=3;
     const layout=await page.evaluate(()=>{
       const buttons=[...panel.buttons.children];
       return buttons.map(b=>{
         const r=b.getBoundingClientRect();
         return {ok:r.width>=44&&r.height>=44&&r.x>=0&&r.right<=innerWidth&&r.y>=0&&r.bottom<=innerHeight&&
           b.scrollWidth<=b.clientWidth&&b.scrollHeight<=b.clientHeight,disabled:b.disabled};
       });
     });
     a.equal(layout.length,frame.portals.length);
     for(const [i,b] of layout.entries()){
       a(b.ok);a.equal(b.disabled,!frame.portals[i].available);
       if(b.disabled){await tap(frame.portals[i].point);a(await page.evaluate(()=>!panel.sample().busy&&!events.length));counts.unavailable++}
     }
     const variants=[];
     for(const reduced of [false,true]){
       await page.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'});
       await page.evaluate(()=>{panel.dispose();draw()});
       const run=async()=>{
         const res=await page.evaluate(()=>{
           const first=JSON.stringify(rect());
           let n=0;
           do{
             if(++n>50)throw Error('tick');
             const pending=tick();
             if(first!==JSON.stringify(rect()))throw Error('position');
             if(!pending)break;
           }while(true);
           return {n,state:panel.sample(),events:[...events],audio:playCount};
         });
         a.equal(res.audio,0);
         return res;
       };
       if(reduced&&destination.at!==null){
         await tap(destination.at);const manual=await run();
         a.deepEqual(manual.events,[]);a.equal(manual.state.staged,destination.at);a(manual.n<=2);counts.manual++;
       }
       if(reduced){
         const button=page.locator('main button').nth(id);
         await button.focus();await page.keyboard.press('Enter');
       }else await tap(destination.point);
       const res=await run();a.deepEqual(res.events,[id]);a(res.state.done);
       if(reduced)a(res.n<=2);
       counts[reduced?'reduced':'normal']++;variants.push(res);
     }
     phase=4;
     a.deepEqual(variants[0].state.actors,variants[1].state.actors);
     const result=editor.activate(ticket,variants[0].events[0]);
     a.deepEqual(result.expected,sample.candidate.expected);
     a.equal(result.position,sample.candidate.position);a.equal(result.play,sample.candidate.play);
     results.push([result.position,result.play,result.expected]);
   }
   a.equal(exercised.size,2);a.equal(results.length,82);a.deepEqual(errors,[]);
   console.log('PASS restricted 320 and 390 phone layouts, motion and muted reduced-motion selections, exact positions and plays',JSON.stringify(counts));
   console.log('PASS ordered checkpoint digest',fingerprint(results));
   console.log('PASS no requests, audio starts, stale dispatch, moving canvas or hidden control promotion. Editor rehearsal only.');
 }finally{await browser.close()}
}
main().catch(e=>{
 const at=String(e.stack).match(/(?:world-panel38|room-touch31)\.cjs:\d+/g)||[];
 console.error('HALT restricted panel',phase,e.name,at.slice(0,4));process.exitCode=1;
});
