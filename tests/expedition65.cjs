'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright'),{assemble}=require('../game/build.cjs'),world=require('../game/expedition65/world.js');
const dir=path.resolve(__dirname,'../private/expedition65/audit');
const {seed,commands}=require(path.join(dir,'../world/walk.json'));
const result={seed,commands:[],errors:[],resumes:[],taps:0},start=Date.now();
async function run(){
 const html=assemble();result.sha256=require('node:crypto').createHash('sha256').update(html).digest('hex');
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--no-sandbox','--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 p.setDefaultTimeout(6000);
 p.on('pageerror',e=>result.errors.push(e.message));
 await p.route('**/*',r=>r.request().url()==='https://offline.test/'?r.fulfill({contentType:'text/html',body:html}):r.abort());
 const tap=async sel=>{await p.locator(sel).tap();result.taps++};
 const ui=id=>tap('#mine65 [data-ui="'+id+'"]:visible');
 const shot=name=>p.screenshot({path:path.join(dir,name+'.png')});
 const canvas=p.locator('#mine65 canvas'),panel=p.locator('#mine65 .mine-panel');
 const keys=()=>p.evaluate(()=>Object.keys(localStorage).filter(k=>/^andnd\.expedition65\.run\.1\.[a-f0-9]{32}$/.test(k)));
 const read=k=>p.evaluate(k=>localStorage.getItem(k),k);
 const enter=async()=>{
   await tap('#session-mine-ready');
   // Exactly one uint32 draw. Leave run identity, storage and gameplay untouched.
   await p.evaluate(seed=>{
     const original=crypto.getRandomValues;
     crypto.getRandomValues=function(a){
       if(a instanceof Uint32Array&&a.length===1){crypto.getRandomValues=original;a[0]=seed-1;return a}
       return original.call(this,a);
     };
   },seed);
   await tap('#session-mine-enter');
 };
 let state=world.start({seed}),key;
 const verify=async()=>{
   await p.waitForFunction(([key,n])=>JSON.parse(localStorage.getItem(key)).world.commands.length>=n,[key,state.commands.length]);
   const observed=JSON.parse(await read(key)).world,expected=world.save(state);
   assert.deepEqual(JSON.parse(observed.expected),JSON.parse(expected.expected));
   assert.deepEqual(observed,expected);
   const v=world.view(state);
   assert.equal(await p.locator('#mine65 #areaTitle').innerText(),v.area);
   assert.equal(await canvas.getAttribute('data-renderer'),'orbit');
   if(v.mode==='combat'){
     assert.equal(await p.locator('.mine-tracker .ct-card').count(),v.order.length);
     assert.equal(await p.locator('.mine-tracker [aria-current=true]').getAttribute('data-unit'),v.active);
   }
   return v;
 };
 const resume=async()=>{
   const prior=await read(key);
   await p.reload();await tap('#session-mine');await tap('#session-mine-resume-'+key.split('.').pop());
   await verify();assert.equal(await read(key),prior);result.resumes.push(state.commands.length);
 };
 const step=async id=>{
   result.pending=id;
   const choice=world.view(state).actions.find(a=>a.id===id);assert(choice,id);
   await ui('actions');
   if(choice.target)await tap('[data-ability="'+id.split(':')[0]+'"] summary');
   await tap('#mine65 [data-command="'+id+'"]');
   state=world.act(state,id);
   const v=await verify();
   result.commands.push({id,area:v.area,mode:v.mode,active:v.active,round:v.round});
   delete result.pending;
   return v;
 };
 try{
   await p.goto('https://offline.test/');await tap('#session-mine');await enter();
   [key]=await keys();const first=await verify(),areas=new Set([first.area]);
   await shot('entrance');
   for(const id of commands){
     const v=await step(id);
     if(!areas.has(v.area)){areas.add(v.area);await shot('area-'+areas.size)}
     if(id==='missile:goblin1')await resume();
     if(id==='take'){
       await ui('pack');const text=await panel.innerText();
       for(const item of v.inventory)assert(text.includes(item),item);
       assert.match(text,/Gold and jewels/);assert.match(text,/Assembled Long-rifle/);
       await shot('inventory');await ui('close');await ui('log');
       assert((await panel.innerText()).includes(v.log.at(-1)));await ui('close');
     }
   }
   assert.equal(areas.size,6);assert(world.view(state).complete);
   await shot('ending');await ui('home');await resume();
   assert.match(await panel.innerText(),/Expedition complete/);await ui('home');
   const completed=await read(key),old=key;
   await enter();key=(await keys()).find(k=>k!==old);assert(key);
   state=world.start({seed});await verify();
   for(const id of commands.slice(0,6))await step(id);
   const v=world.view(state);assert.equal(v.mode,'explore');
   const b=await canvas.boundingBox(),w=v.grid[0].length,h=v.grid.length;
   const k=Math.min(b.width/(w+.7),b.height/(h*.88+2)),yaw=-.15;
   const x=7.5-w/2,y=2.5-h/2;
   result.pending='walk:7,2';
   await p.touchscreen.tap(b.x+b.width/2+k*(Math.cos(yaw)*x+Math.sin(yaw)*y),
     b.y+b.height/2-k*((Math.sin(yaw)*x-Math.cos(yaw)*y)*Math.sin(.94)-.715*Math.cos(.94)));
   result.taps++;state=world.act(state,result.pending);const moved=await verify();
   assert.deepEqual(moved.actors.find(a=>a.id===v.active).at,[7,2]);
   delete result.pending;await shot('walk');await ui('back');
   assert.equal(await read(old),completed);assert.equal((await keys()).length,2);
   assert.deepEqual(result.errors,[]);result.passed=true;
 }catch(e){await shot('failure');console.error((await p.locator('main').innerText()).slice(-400));throw e}
 finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{
 result.elapsedMs=Date.now()-start;
 fs.appendFileSync(path.join(dir,'attempts.jsonl'),JSON.stringify(result)+'\n');
 console.log(result.pending,result.commands.length,result.elapsedMs);
});
