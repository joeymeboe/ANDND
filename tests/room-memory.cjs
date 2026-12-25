'use strict';
// A disposable browser origin, real clipping and IndexedDB. No APK, pack,
// session service, player save or external request is needed.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const mesh=fs.readFileSync(path.join(__dirname,'../game/room-mesh.js'),'utf8');
const memory=fs.readFileSync(path.join(__dirname,'../game/room-memory.js'),'utf8');
const name='andnd.room-memory.41.1';
function setup(){
 const play='a'.repeat(32),other='b'.repeat(32),stamp=n=>n.toString(16).padStart(64,'0');
 const floor='c'.repeat(24),stairs='d'.repeat(24);
 function view(n,visible=[2],allowed=[0,1,2,9],options={}){
   const {actor='hero',revision=n,key=floor,prop=true,red=220,rules=0}=options;
   const orbit={v:1,xyz:[],rgb:[[30,40,60],[red,20,15]],tri:[],lights:[],cuts:[[0,-1]],points:[[4,0,0]]};
   // Two floor triangles and an optional upright panel. The panel's
   // disappearance must not overwrite the neighbouring square.
   for(const x of visible){
     const i=orbit.xyz.length;
     orbit.xyz.push([x,0,0],[x+1,0,0],[x+1,1,0],[x,1,0]);
     orbit.tri.push([i,i+1,i+2,0,-1],[i,i+2,i+3,0,-1]);
     if(prop){
       orbit.xyz.push([x+.5,0,1]);
       orbit.tri.push([i,i+1,i+4,1,0]);
     }
   }
   return {actor,revision,stamp:stamp(n),rulePreferences:{revision:rules},
     actions:[{id:'never-save-choice',label:'never-save-label'}],
     frame:{orbit,floor:{v:1,key,offset:[4,-2],cells:allowed.map(x=>[x+4,-2]),walls:[]}}};
 }
 const read=(v,from,id=play)=>RoomMemory.observe(id,v,from===undefined?undefined:stamp(from));
 async function digest(rows){
   const text=JSON.stringify(rows.map(({x,y,data,cuts})=>[x,y,[...data],cuts&&[...cuts]]));
   const data=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
   return Array.from(new Uint8Array(data),v=>v.toString(16).padStart(2,'0')).join('');
 }
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 Object.assign(globalThis,{play,other,stamp,stairs,view,read,digest,check});
}
async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--disable-background-networking']});
 try{
   const ctx=await browser.newContext({offline:true}),errors=[];
   const url='https://room-memory.invalid/';
   await ctx.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}));
   let page;
   async function reopen(source=memory){
     await page?.close();
     page=await ctx.newPage();
     page.on('pageerror',error=>errors.push(String(error)));
     await page.goto(url);
     await page.addScriptTag({content:[mesh,source,'('+setup.toString()+')()'].join('\n;\n')});
   }
   await reopen();
   const warm=await page.evaluate(async()=>{
     const a=view(0,[0,1],[]),first=read(a);
     check(RoomMesh.stats().captures===0,'clipped before first display');
     a.frame.orbit.rgb[1][0]=7;
     check(!(await first).length,'first sight');
     const pending={...view(1),pending:true,frame:null};
     await read(pending,0);
     const b=view(2),rows=await read(b,1),original=await digest(rows);
     const expected=view(0,[0,1],[]).frame;
     check(original===await digest(RoomMesh.capture(expected.orbit,expected.floor)),'departure changed');
     check(rows.length===2&&rows.every(r=>Object.keys(r).sort().join()==='cuts,data,x,y'&&
       r.cuts instanceof Float32Array&&r.data instanceof Float32Array),'non-visual payload');
     rows[0].data.fill(1);rows[0].cuts.fill(2);
     check(original===await digest(await read(b)),'caller changed history');
     b.frame.floor.cells=[[5,-2]];
     const narrowed=await read(b);
     check(narrowed.length===1&&narrowed[0].x===5,'stale mask');
     const hidden=view(2,[2],[0,1,2,9]);
     hidden.frame.orbit.points=[[99,99,9]];hidden.hidden={red:1};
     check(original===await digest(await read(hidden)),'unseen change, live overlap or unknown cell');
     await read({...view(3),stepReceipt:{},frame:null},2);
     const partial=await read(view(4,[0],[0,1],{prop:false}),3);
     check(partial.length===1&&partial[0].x===5&&partial[0].cuts.length===5,'partial replacement');
     const newer=await read(view(5),4),changed=await digest(newer);
     check(changed!==original&&!newer[0].cuts&&newer[0].data.length===36&&
       newer[1].data.length===54,'witnessed removal');
     check(!(await read(view(6,[0],[0,1],{actor:'ally',red:45}),5)).length,'shared observer');
     const personal=await read(view(7,[2],[0,1],{actor:'ally'}),6);
     check(personal.length===1&&personal[0].data.length===54,'missing companion memory');
     check(changed===await digest(await read(view(8),7)),'observer switch');
     check(!(await read(view(9,[0],[0,1],{key:stairs}),8)).length,'shared floor');
     check(changed===await digest(await read(view(10),9)),'stairs');
     check(!(await read(view(10),9,other)).length,'shared save');
     const preferences=view(11,[2],[0,1],{revision:10,rules:1});
     check(changed===await digest(await read(preferences,10)),'same-revision rules');
     // The saved result is deliberately discarded before a cold resume.
     await read(view(12,[2],[0,1],{revision:11,rules:1}),11);
     return {original,changed,ally:await digest(personal)};
   });
   await reopen();
   const cold=await page.evaluate(async expected=>{
     const resume=view(12,[2],[0,1],{revision:11,rules:1});
     const restored=await digest(await read(resume));
     check(restored===expected.changed,'cold resume');
     // A cell on another level can share local XY with this level.
     const withLevels=structuredClone(resume);
     withLevels.frame.floor.levels=[{v:1,key:stairs,cells:[[4,-2]],offset:[2,1,2.5]}];
     const levels=await read(withLevels);
     check(levels.length===3&&levels[2].floor===stairs&&levels[0].x===levels[2].x&&
       levels[2].data.length===54&&levels[0].data.length===36,'merged overlapping levels');
     const early=view(5);
     early.frame.floor.levels=withLevels.frame.floor.levels;
     check(!(await read(early)).some(t=>t.floor),'future level borrowed');
     withLevels.frame.floor.levels[0].cells=[[5,-2]];
     check(!(await read(withLevels)).some(t=>t.floor),'outside witnessed floor');
     check(expected.ally===await digest(await read(view(7,[2],[0,1],{actor:'ally'}))),'cold companion');
     check(expected.original===await digest(await read(view(2))),'older save');
     const fork=await read(view(13,[2],[0,1],{revision:3}),2);
     check(expected.original===await digest(fork),'branch ancestry');
     check(!(await read(view(14,[2],[0,1],{revision:3}))).length,'unproven resume');
     check(!(await read(view(15),2)).length,'revision gap');
     check(!(await read(view(16,[2],[0,1],{revision:1}),2)).length,'out-of-order write');
     check(!(await read(view(17,[2],[0,1],{revision:2}),2)).length,'unjustified same revision');
     check(!(await read(view(2,[2],[0,1],{red:9}))).length,'conflicting appearance');
     check(!(await read(view(2),5)).length,'conflicting parent');
     check(!(await read(view(2,[2],[0,1],{rules:3}))).length,'contradictory preferences');
     check(!(await read({...view(2),frame:null})).length,'legacy projection');
     check(!(await read({...view(2),stamp:'invalid'})).length,'malformed stamp');
     const bad=view(2);bad.frame.floor.cells.push([1,NaN]);
     check(!(await read(bad)).length,'malformed mask');
     const superseded=read(view(2)),current=read(resume);
     check(!(await superseded).length,'late display result');
     check(restored===await digest(await current),'branch overwrote history');
     return restored;
   },warm);
   // A different pinned reader generation cannot bind this store.
   assert(memory.includes(name));
   await reopen(memory.replace(name,name+'-other'));
   assert.equal(await page.evaluate(async()=>(await read(view(2))).length),0);
   await reopen();
   const summary=await page.evaluate(async name=>{
     const request=req=>new Promise((resolve,reject)=>{
       req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
     });
     const db=await request(indexedDB.open(name,1));
     const tx=db.transaction('history','readwrite'),s=tx.objectStore('history');
     const [keys,rows]=await Promise.all([request(s.getAllKeys()),request(s.getAll())]);
     const text=JSON.stringify([keys,rows],(_,v)=>v instanceof Map?[...v]:v);
     check([play,other,stamp(2),'c'.repeat(24),'never-save','hero','ally'].every(x=>!text.includes(x)),
       'raw identifier or action');
     const tiles=keys.flatMap((k,i)=>k[2]==='tile'?[i]:[]);
     for(const i of tiles){
       const row=rows[i];row.data[3]=.99;s.put(row,keys[i]);
     }
     await new Promise((res,rej)=>{tx.oncomplete=res;tx.onabort=rej});
     db.close();
     check(!(await read(view(2))).length,'corrupt tile accepted');
     const race=read(view(18,[0],[]),undefined,other);
     await RoomMemory.forget(other);
     check(!(await race).length,'late forget reply');
     check(!(await read(view(19),18,other)).length,'reset retained prior tiles');
     return {heads:keys.filter(k=>k[1]==='head').length,tiles:tiles.length};
   },name);
   assert(summary.tiles>0&&summary.tiles<summary.heads);
   await reopen();
   assert.equal(await page.evaluate(async()=>{
     Object.defineProperty(window,'indexedDB',{value:undefined});
     return (await read(view(2))).length;
   }),0);
   assert.deepEqual(errors,[]);
   console.log(JSON.stringify({warm,cold,...summary}));
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
