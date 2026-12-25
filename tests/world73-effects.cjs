'use strict';
// Observe the real map shader's draw calls without changing their timing,
// game state or destinations. Only use the production touch controls.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url='https://appassets.androidplatform.net/ANDND-Play.html';
const base=path.join(__dirname,'../private/world73/objects'),out=path.join(__dirname,'../evidence/production/world73/objects');
async function main(){
 fs.mkdirSync(base,{recursive:true});fs.mkdirSync(out,{recursive:true});
 const html=require('../game/build.cjs').assemble();
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,offline:true,serviceWorkers:'block'});
 p.setDefaultTimeout(8000);
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:html}):r.abort());
 await p.addInitScript(()=>{
   const random=crypto.getRandomValues.bind(crypto);
   crypto.getRandomValues=a=>a instanceof Uint32Array&&a.length===1?(a[0]=39,a):random(a);
   const gl=WebGLRenderingContext.prototype,draw=gl.drawArrays;
   const casts=window.casts=[];
   gl.drawArrays=function(mode,start,n){
     const result=draw.call(this,mode,start,n);
     if(mode===this.TRIANGLE_FAN&&this.getUniformLocation(this.getParameter(this.CURRENT_PROGRAM),'art')){
       casts.push({at:performance.now(),depth:this.isEnabled(this.DEPTH_TEST),blend:this.isEnabled(this.BLEND)});
     }
     return result;
   };
 });
 const tap=sel=>p.locator(sel).first().tap(),session=id=>tap('#session-'+id);
 const cmd=id=>tap('[data-command="'+id+'"]:visible');
 const state=()=>p.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>k.startsWith('andnd.expedition65.run.1.')&&!k.endsWith('previous'))[1]).world);
 const shot=name=>p.screenshot({path:path.join(base,'effects-'+name+'.png')});
 try{
   await p.goto(url);
   await session('mine');await session('mine-build');await session('mystic');await session('switch-ally');
   await p.selectOption('#session-class','pugilist');await session('preview');await session('mine-start');await session('mine-enter');
   await cmd('charge');await tap('.ch-main:visible');
   const id='psi:blast:2:goblin1',choice='[data-world-offers*="'+id+'"]:visible';
   await tap(choice);
   if(await p.locator('.ch-specific '+choice).count())await tap('.ch-specific '+choice);
   assert.equal(await p.evaluate(()=>casts.length),0);
   await tap('.ch-recipient[data-command="'+id+'"]:visible');
   await p.waitForFunction(()=>casts.length>=2);
   await shot('blast');
   const blast=await state();
   assert.equal(blast.commands.at(-1),id);
   assert.equal(JSON.parse(blast.expected).actors[0].resources.psi,25);
   await p.waitForFunction(()=>performance.now()-casts.at(-1).at>900);
   assert.deepEqual(await state(),blast);
   const animated=await p.evaluate(()=>casts.length);
   await p.emulateMedia({reducedMotion:'reduce'});
   await tap('.ch-end:visible');await tap('.ch-main:visible');await cmd('brace');
   await p.waitForFunction(n=>casts.length>n,animated);
   await shot('brace');
   const braced=await state();
   assert.equal(braced.commands.at(-1),'brace');
   assert.equal(JSON.parse(braced.expected).actors[1].resources.moxie,2);
   await p.waitForFunction(()=>performance.now()-casts.at(-1).at>700);
   const calls=await p.evaluate(()=>casts);
   assert(calls.every(c=>c.depth&&c.blend));
   assert.equal(calls.length-animated,1);
   assert.deepEqual(await state(),braced);
   await p.reload();await session('mine');await tap('[id^="session-mine-resume-"]');await p.waitForSelector('.ch-main:visible');
   assert.equal(await p.evaluate(()=>casts.length),0);
   assert.deepEqual(await state(),braced);
   assert.deepEqual(errors,[]);
   const report={animated,staticDraws:calls.length-animated,restoreDraws:0,paidOnce:true,depthTested:true};
   fs.writeFileSync(path.join(out,'effects.json'),JSON.stringify(report,null,2)+'\n');console.log(report);
 }catch(e){
   await shot('diagnostic');console.log(errors,(await p.locator('body').innerText()).slice(-360));throw e;
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e.stack.slice(0,850));process.exitCode=1});
