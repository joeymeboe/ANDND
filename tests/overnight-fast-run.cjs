'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {chromium}=require('playwright'),prefs=require('../campaign/session-rule-preferences.cjs');
const root=path.resolve(__dirname,'..'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'pace-'));
async function main(){
 const a='a'.repeat(32),b='b'.repeat(32),base={v:1,values:{}};
 let store=prefs.open(tmp);
 store.ensure(a,{v:1,values:{fastRun:true}});
 store.ensure(b,base);store.close();
 store=prefs.open(tmp);
 const fast=store.ensure(a,base),normal=store.ensure(b,base);
 assert.equal(fast.values.fastRun,true);
 const off=store.change(a,0,'c'.repeat(32),base);
 store.close();
 const read=()=>fs.readFileSync(path.join(root,'game/minimap.js'),'utf8');
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking']});
 try{
 const rows=[];
 for(const width of [320,390]){
 const page=await browser.newPage({viewport:{width,height:720},offline:true});
 await page.addScriptTag({content:fs.readFileSync(path.join(root,'game/room-travel.js'),'utf8')+'\n'+read()});
 const outcomes=await page.evaluate(async({fast,normal,off})=>{
   const cells=[[0,0,0],[1,0,0],[2,0,0],[2,1,0],[2,2,0],[3,2,0],[3,3,0]],points=cells.map(([x,y,z])=>[x+.5,y+.5,z]),project=([x,y])=>[50+x*50,50+y*50];
   const sheet=document.createElement('canvas');sheet.width=260;sheet.height=240;
   const pic={image:sheet.toDataURL(),points:points.map(project)};
   let time,seq=0,raf=new Map();
   Object.defineProperty(performance,'now',{value:()=>time});
   window.requestAnimationFrame=f=>{raf.set(++seq,f);return seq};
   window.cancelAnimationFrame=k=>raf.delete(k);
   async function run(mode){
     time=0;raf.clear();
     const sent=[],arrived=[],samples=[],reached=[];
     window.RoomOrbit={deck:p=>p,create:()=>({camera:()=>({}),project,covered:()=>false,dispose(){},draw(p,poses){
       if(poses[0]?.stride)samples.push([poses[0].position[0]-.5,poses[0].position[1]-.5,poses[0].position[2],time]);return true;
     }})};
     const door=mode.includes('door'),single=mode.includes('single'),end=single?1:mode.includes('three')?3:mode.includes('long')?6:4;
     function snapshot(i){
       const path=Array.from({length:end-i},(_,k)=>k+i+1),choice='step-'+i;
       return {actor:'hero',revision:i,stamp:String(i),encounter:mode==='interrupt'&&i===1,
         ruleEffects:mode==='legacy'?undefined:1,rulePreferences:mode.startsWith('standard')?normal:mode==='off'?off:fast,
         actions:[{verb:'step',id:choice},...(door?[{verb:'go',id:'door'}]:[])],frame:{width:260,height:240,views:[pic,pic],actors:[i],orbit:{points},
           floor:door?{key:'b'.repeat(24),offset:[0,0],cells:[],walls:[],passages:[{id:'door',path:path.map(j=>cells[j])}]}:null,
           portals:door?[{label:'Door',choice:'door',available:true,point:end,at:0}]:[],
           walk:{v:1,key:'a'.repeat(16),party:[{slot:'hero',point:i}],routes:path.length?[{choice,path}]:[]}}};
     }
     const view=snapshot(0);
     let ack;
     const room=RoomView.mount(document.body,view.frame,id=>arrived.push([id,time]),{
       view,rate:mode.startsWith('triple')?3:2,still:mode.endsWith('still'),settled:v=>arrived.push([v?.revision??null,time]),
       submitRoute(route,limit){
         if(door!==!!route.target?.passage)throw Error('wrong intent');
         sent.push([route.choice,route.path.length,time]);
         let finish,fail;
         const reply=new Promise((resolve,reject)=>{finish=resolve;fail=reject});
         if(mode.includes('blocked'))limit(2);
         if(mode==='interrupt')limit(1);
         return {reply,reach(n,final){
           reached.push([n,!!final,time]);
           if(!final)return;
           const commit=()=>finish(n?snapshot(n):view);
           if(mode.includes('batch')||mode==='late')ack=commit;
           else if(mode==='lost')fail(Error('offline'));
           else commit();
         }};
       }});
     if(!await room.ready)throw Error('mount');
     if(door)room.travelToChoice('door');
     else if(single)room.manual('step-0');
     else {
       const board=room.board,box=board.getBoundingClientRect();
       board.setPointerCapture=()=>{};
       for(const type of ['pointerdown','pointerup'])board.dispatchEvent(new PointerEvent(type,
         {pointerId:1,isPrimary:true,button:0,clientX:box.x+project(points[end])[0],clientY:box.y+project(points[end])[1]}));
     }
     if(!room.walking)throw Error(mode+' failed to depart');
     for(time=5;time<=2200;time+=5){
       if((mode==='late'&&time===600)||(mode==='standard-stop'&&time===200)||(mode==='triple-stop'&&time===50))room.stop.click();
       if(mode.includes('batch')&&mode.endsWith('stop')&&time===505)room.stop.click();
       if(time===(mode.includes('batch')?2190:900))ack?.();
       const tasks=[...raf.values()];raf.clear();
       tasks.forEach(f=>f(time));
       for(let j=0;j<48;j++)await Promise.resolve();
     }
     room.dispose();
     const duration=355/(mode.startsWith('triple')?3:mode.startsWith('standard')||['legacy','off'].includes(mode)?1:2);
     const deviation=Math.max(0,...samples.map(([x,y,z,t])=>Math.abs((x+y)*duration-t)));
     return {sent,arrived,reached,deviation,animated:samples.length>0,corner:samples.some(([x,y])=>Math.hypot(x-2,y)<.04),
       cut:samples.some(([x,y])=>x<2&&y>0)};
   }
   const results={};
   for(const pace of ['standard','fast','triple']){
     for(const path of ['single','three','long','door','single-door','batch-long','batch-single','batch-three'])results[pace+'-'+path]=await run(pace+'-'+path);
   }
   for(const mode of ['standard-batch-stop','standard-batch-blocked','standard-batch-still','standard','off','legacy','standard-stop','triple-stop','late','lost','interrupt','still'])results[mode]=await run(mode);
   return results;
 },{fast,normal,off});
 const r=outcomes;
 assert.deepEqual(r.standard,r.legacy);assert.deepEqual(r.standard,r.off);
 for(const [prefix,rate] of [['standard',1],['fast',2],['triple',3]]){
   for(const [ending,n] of [['single',1],['three',3],['long',6]]){
     const key=prefix+'-batch-'+ending,s=r[key];
     assert.deepEqual(s.sent,[['step-0',n,0]]);
     assert.deepEqual(s.arrived,[[n,2190]]);
     const [reached,end,t]=s.reached.at(-1);
     assert.equal(reached,n);assert(end);
     assert(s.animated&&s.deviation<.001&&Math.abs(t-n*355/rate)<=5,JSON.stringify({key,s}));
     if(n>=3)assert(s.corner&&!s.cut);
   }
   for(const [ending,n] of [['single',1],['three',3],['long',6],['door',4],['single-door',1]]){
     const key=prefix+'-'+ending,s=r[key],door=ending.includes('door');
     assert.deepEqual(s.sent,[[door?'door':'step-0',n,0]]);
     assert.deepEqual(s.arrived.map(x=>x[0]),[n]);
     assert.deepEqual(s.reached.at(-1).slice(0,2),[n,true]);
     // Include the very first square and every turn in the absolute pace check.
     assert(s.animated&&s.deviation<.001&&Math.abs(s.arrived[0][1]-n*355/rate)<=5,JSON.stringify({key,s}));
     if(n>=3)assert(s.corner&&!s.cut);
   }
 }
 assert.deepEqual(r['standard-batch-stop'].reached,[[1,true,505]]);
 assert.deepEqual(r['standard-batch-blocked'].reached,[[2,true,710]]);
 assert(!r['standard-batch-still'].animated);
 assert.deepEqual(r['standard-batch-still'].reached,[[4,true,300]]);
 for(const mode of ['standard-stop','triple-stop']){
   assert.deepEqual(r[mode].sent,[['step-0',4,0]]);
   assert.deepEqual(r[mode].reached,[[0,true,mode==='standard-stop'?200:50]]);
   assert.deepEqual(r[mode].arrived,[]);
 }
 for(const k of ['late','lost','interrupt'])assert.deepEqual(r[k].sent,[['step-0',4,0]]);
 assert.deepEqual(r.late.arrived,[[3,900]]);
 assert.deepEqual(r.lost.arrived,[[null,710]]);
 assert.deepEqual(r.interrupt.arrived.map(x=>x[0]),[1]);
 assert(!r.still.animated);assert.deepEqual(r.still.arrived,[[4,300]]);
 rows.push({width,settledMs:Object.fromEntries(Object.entries(r).map(([k,v])=>[k,v.arrived[0]?.[1]??null]))});
 await page.close();
 }
 console.log(JSON.stringify({tickMs:5,rows},null,2));
 }finally{await browser.close()}
}
main().finally(()=>fs.rmSync(tmp,{force:true,recursive:true}));
