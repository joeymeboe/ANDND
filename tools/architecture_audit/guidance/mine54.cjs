'use strict';
const fs=require('node:fs'),path=require('node:path'),A=require('node:assert/strict'),hash=v=>require('node:crypto').createHash('sha256').update(v).digest('hex');
const {prepare}=require('../journey/fixture53.cjs'),{chromium}=require('playwright');
const root='private/architecture-audit/5.4/ui';
async function run(width,kit,browser){
 const dir=path.join(root,'startup-'+width);fs.mkdirSync(dir,{recursive:true});
 const key='andnd.expedition65.run.1.'+'a'.repeat(32);
 const {context,page}=await kit.install(browser,{width,height:width===320?700:844,raw:null,setup:c=>c.addInitScript(k=>{
   window.ZeroLink={ready:()=>true,cancel(){},send(){return false}};
   const post=Worker.prototype.postMessage,seen=new WeakSet();
   window.audit={calls:[],fail:[]};
   Worker.prototype.postMessage=function(m,...args){
     if(m.command)audit.calls.push([m.command.op,m.command.campaign,m.command.choice]);
     if(!seen.has(this)){
       seen.add(this);this.addEventListener('message',({data})=>{
         if(data?.value?.actions)window.view=data.value;
         if(data.ok===false)audit.fail.push(data.reason);
       });
     }
     return post.call(this,m,...args);
   };
   if(!localStorage.getItem(k))localStorage.setItem(k,'synthetic torn <input>');
 },key)});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(5500);
 const body=()=>page.locator('body').innerText(),tap=sel=>page.locator(sel).tap();
 const shots={};
 async function shot(name){
   const file=path.join(dir,name+'.png');
   shots[name]=hash(await page.screenshot({path:file}));
 }
 try{
   await page.emulateMedia({reducedMotion:'reduce'});
   await tap('#session-earlier');await shot('recovery');await tap('#session-inspect-save-0');
   A.equal(await page.locator('#session-raw').inputValue(),'synthetic torn <input>');
   await tap('#session-select-save');
   A.equal(await page.evaluate(()=>document.getElementById('session-raw').selectionEnd),22);
   await page.keyboard.press('Escape');await page.keyboard.press('Escape');
   await tap('#session-new');const select=page.locator('#session-adventure');
   A.equal(await select.inputValue(),'house');await select.selectOption('mine');
   A.equal(await select.inputValue(),'mine');
   await tap('summary:has-text("Credits and license")');
   A.match(await body(),/Louis Lucien/);await shot('credits');
   await tap('#session-mystic');await tap('#session-preview');
   A.match(await body(),/Gunpowder & Goblins/i);await shot('review');
   if(process.argv.includes('launch')){
     await tap('#session-start');
     await page.waitForSelector('canvas.rv-board, .rv-board canvas',{timeout:12000});
     await page.waitForSelector('.oh-toast');
     await shot('entry');
     await tap('.oh-toast');
     const full=await page.evaluate(()=>document.querySelector('.oh-panel')?.textContent.includes(view.text));A.equal(full,true);
     await shot('narration');await page.keyboard.press('Escape');
     const state=await page.evaluate(()=>({place:view.place,adventure:view.adventure,offers:view.actions.map(a=>a.label),
       bindings:view.frame.picks.length,actors:view.frame.actors.length,initial:audit.calls[0],fail:audit.fail}));
     console.log(state.place,state.adventure?.title,state.bindings,state.actors,state.initial,state.fail);
     A.equal(state.actors,2);A(state.bindings>0);A.equal(state.initial[1],'mine');
     await tap('[data-oh=all]');await shot('actions');await page.keyboard.press('Escape');
     await tap('[data-oh=menu]');await tap('.oh-row:has-text("Journal & belongings")');
     A.match(await body(),/Louis Lucien/);await page.keyboard.press('Escape');
     await page.reload();await tap('#session-resume-0');await page.waitForSelector('.oh-hud',{timeout:12000});
     A.equal(await page.evaluate(()=>view.place),state.place);
     await shot('resume');A.equal(await page.evaluate(k=>localStorage.getItem(k),key),'synthetic torn <input>');
     if(process.argv.includes('train')){
       const choose=async(selector,action)=>{
         await tap(selector);
         await tap('.oh-panel button:has-text("'+action+'")');
       };
       await choose('[data-oh=all]','Prepare party');
       await page.getByRole('button',{name:/Confirm .*Prepare party/}).tap();
       await page.waitForFunction(()=>view.actions.some(a=>a.verb==='advance'));
       for(const role of ['hero','ally']){
         if(role==='ally'){
           await choose('.oh-portrait[data-index="1"]','Control ');
           await page.waitForFunction(()=>view.actor==='ally');
         }
         for(let level=2;level<=5;level++){
           await choose('[data-oh=all]','Advance to level '+level);
           await tap('#session-growth-review');
           if(level===5)await shot(role+'-choices');
           await tap('#session-growth-confirm');
           await page.waitForFunction(n=>view.sheet.level===n,level);
         }
       }
       await shot('trained');
       const info=()=>page.evaluate(()=>({seat:view.actor,level:view.sheet.level,other:view.companion.sheet.level,
         revision:view.revision,counters:view.sheet.counters,features:view.sheet.features}));
       state.earned=await info();
       A.equal(state.earned.other,5);
       await page.reload();await tap('#session-resume-0');await page.waitForSelector('.oh-hud',{timeout:12000});
       A.deepEqual(await info(),state.earned);
       await shot('trained-resume');
       if(process.argv.includes('prop')){
         // The shot crate is visible at the left of the confirmed, restored opening lens.
         await page.touchscreen.tap(Math.round(width*.055),Math.round((width===320?350:422)-width*.47));
         await page.waitForSelector('.oh-panel');
         await shot('picked');
         const row=page.locator('.oh-panel .oh-row').filter({hasText:/Search the shot crate/}).first();
         const offer=await row.textContent();
         await row.tap();
         await page.waitForFunction(rev=>view.revision>rev,state.earned.revision);
         await page.waitForFunction(()=>view.pending||!document.querySelector('.oh-walking'));
         await shot('approached');
         state.interaction=await page.evaluate(()=>({revision:view.revision,pending:view.pending,actions:view.actions.map(a=>a.label),calls:audit.calls.length,errors:audit.fail}));
         state.interaction.offer=offer;
       }
     }
     fs.writeFileSync(path.join(dir,'view.json'),JSON.stringify(state,null,2));
   }
   A.deepEqual(errors,[]);
   const result={width,shots,html:hash(kit.html),worker:hash(kit.worker),launch:process.argv.includes('launch')};
   fs.writeFileSync(path.join(dir,'proof.json'),JSON.stringify(result,null,2));
   console.log(width,'passed',Object.keys(shots));
 }catch(e){console.log(errors,(await body()).slice(0,250),(await body()).slice(-230));await shot('diagnostic');throw e}
 finally{await context.close()}
}
(async()=>{
 const kit=await prepare(),browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{for(const w of process.argv.includes('both')?[320,390]:[process.argv.includes('wide')?390:320])await run(w,kit,browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
