'use strict';
const {prepare}=require('../journey/fixture53.cjs'),{chromium}=require('playwright');
const fs=require('fs'),A=require('assert/strict'),{hash}=require('./policy.cjs'),root='private/architecture-audit/5.4/';
async function check(kit,browser,raw,mesh){
 const {context,page}=await kit.install(browser,{raw,width:390,height:844,setup:c=>c.addInitScript(()=>{
  window.ZeroLink={ready:()=>true,cancel(){},send(){return false}};
  const post=Worker.prototype.postMessage,seen=new WeakSet();window.commands=[];
  Worker.prototype.postMessage=function(m,...args){
   if(m.command)commands.push([m.command.op,m.command.choice??null]);
   if(!seen.has(this)){seen.add(this);this.addEventListener('message',({data})=>{if(data?.value?.actions)window.view=data.value})}
   return post.call(this,m,...args);
  };
 })});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  page.setDefaultTimeout(12000);await page.emulateMedia({reducedMotion:'reduce'});
  await page.locator('#session-resume-0').tap();
  await page.waitForFunction(()=>window.view&&document.querySelector('canvas.rv-board'));
  await page.locator('.oh-portrait[data-index="1"]').tap();
  await page.locator('.oh-panel button:has-text("Control ")').tap();
  await page.waitForFunction(()=>view.actor==='ally');
  await page.reload();await page.locator('#session-resume-0').tap();
  await page.waitForFunction(()=>window.view?.actor==='ally'&&document.querySelector('canvas.rv-board'));
  await page.waitForTimeout(550);
  const q=await page.evaluate(()=>{
   window.actualBoard=document.querySelector('canvas.rv-board');
   return {actor:view.actor,revision:view.revision,choice:view.actions.find(a=>a.label.startsWith('Search the shot crate')&&a.label.endsWith('1'))?.id};
  });
  A(q.choice);
  if(mesh)await page.screenshot({path:root+'ui/tap-before.png'});
  if(mesh)await page.touchscreen.tap(21,239);else await page.locator('[data-oh=all]').tap();
  if(mesh)await page.screenshot({path:root+'ui/tap-after.png'});
  await page.locator('.oh-panel .oh-row').filter({hasText:/Search the shot crate · Shot crate 1/}).first().tap();
  await page.waitForFunction(()=>view.pending);
  const pending=await page.evaluate(()=>({revision:view.revision,actor:view.actor,actions:view.actions.map(a=>[a.id,a.label]),commands,canvas:actualBoard===document.querySelector('canvas.rv-board')}));
  A(pending.canvas);A.equal(q.actor,pending.actor);A(pending.revision>q.revision);A.equal(pending.actions.length,2);
  A.match(pending.actions[0][1],/^Confirm · Search the shot crate/);
  await page.getByRole('button',{name:/^Cancel/}).first().tap();
  await page.waitForFunction(()=>!view.pending);
  const after=await page.evaluate(()=>({actor:view.actor,revision:view.revision,again:view.actions.some(a=>a.label.includes('Search the shot crate · Shot crate 1'))}));
  A(after.again&&after.actor===q.actor);A.deepEqual(errors,[]);
  return {q,pending,after};
 }finally{await context.close()}
}
(async()=>{
 const raw=fs.readFileSync(root+'inventory/prepared.json','utf8'),kit=await prepare(),browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const mesh=await check(kit,browser,raw,true),list=await check(kit,browser,raw,false);
  A.deepEqual(mesh,list);
  fs.writeFileSync(root+'ui/taps.json',JSON.stringify({worker:hash(kit.worker),html:hash(kit.html),save:hash(raw),mesh,list},null,1));
  console.log('Matched choice, approach, confirmation, canvas and cancellation');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
