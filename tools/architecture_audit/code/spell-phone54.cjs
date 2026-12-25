'use strict';
const A=require('node:assert/strict'),fs=require('node:fs'),hash=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const {prepare}=require('../journey/fixture53.cjs'),{chromium}=require('playwright');
const out='private/architecture-audit/5.4/code/phone/';fs.mkdirSync(out,{recursive:true});
(async()=>{
 const kit=await prepare(),browser=await chromium.launch({executablePath:process.env.CHROME,args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 let page;
 try{
 const client=await kit.install(browser,{width:320,height:700,raw:null,setup:c=>c.addInitScript(()=>{
  window.ZeroLink={ready:()=>true,cancel(){},send(){return false}};
  const send=Worker.prototype.postMessage,seen=new WeakSet();
  Worker.prototype.postMessage=function(...args){
   if(!seen.has(this)){seen.add(this);this.addEventListener('message',({data})=>{if(data?.value?.actions)window.view=data.value})}
   return send.apply(this,args);
  }
 })});
 page=client.page;page.setDefaultTimeout(6500);await page.emulateMedia({reducedMotion:'reduce'});
 const errors=[],images={};page.on('pageerror',e=>errors.push(e.message));
 const at=id=>page.locator('#session-'+id),tap=id=>at(id).tap(),shot=async id=>images[id]=hash(await page.screenshot({path:out+id+'.png'}));
 await tap('new');await at('adventure').selectOption('mine');await tap('wizard');await tap('tab-spells');
 const prepared=at('pick-class-prepared-2');
 await at('pick-class-book-5').selectOption('mage-armor');await prepared.selectOption('mage-armor');
 await tap('save-draft');await page.reload();await tap('new');await at('adventure').selectOption('mine');await tap('resume-draft');
 await tap('tab-spells');A.equal(await prepared.inputValue(),'mage-armor');await prepared.scrollIntoViewIfNeeded();await shot('draft');
 await tap('preview');await tap('revise-hero-spells');A.equal(await prepared.inputValue(),'mage-armor');
 await page.keyboard.press('Escape');await tap('start');await page.waitForFunction(()=>window.view?.sheet&&document.querySelector('canvas.rv-board'));
 const snapshot=()=>page.evaluate(()=>({actor:view.actor,ac:view.sheet.ac,slots:view.sheet.slots,revision:view.revision,stamp:view.stamp,pending:!!view.pending,prepared:view.sheet.prepared.some(x=>/^mage.armor$/i.test(x)),offer:view.actions.some(x=>/^Mage Armor/.test(x.label))}));
 const start=await snapshot();A(start.prepared&&start.offer);
 const open=async()=>{
  if(!await page.locator('.oh-panel .oh-row').filter({hasText:/Mage Armor/}).first().isVisible())await page.locator('[data-oh=powers]').tap();
  await page.locator('.oh-panel .oh-row').filter({hasText:/Mage Armor/}).first().tap();
  await page.waitForFunction(()=>view.pending);
  A.match(await page.locator('body').innerText(),/Mage Armor/i);
 };
 const restart=async()=>{await page.reload();await tap('resume-0');await page.waitForFunction(()=>window.view?.sheet&&(view.pending||document.querySelector('canvas.rv-board')));return snapshot()};
 await open();await shot('confirm');const pending=await snapshot();A.deepEqual(pending.slots,start.slots);
 A.deepEqual(await restart(),pending);A(await page.evaluate(()=>!!view.frame?.orbit&&!!view.frame.floor&&view.actions.length===2&&!view.frame.walk?.routes?.length&&!view.frame.portals?.length),'pending projection');await page.waitForSelector('canvas.rv-board');await page.getByRole('button',{name:/^Confirm/}).first().waitFor();await shot('pending-restored');
 await page.getByRole('button',{name:/^Cancel/}).first().tap();await page.waitForFunction(()=>!view.pending);
 await page.locator('.oh-panel .oh-row').filter({hasText:/Mage Armor/}).first().waitFor();const cancelled=await snapshot();A(cancelled.offer);A.deepEqual(cancelled.slots,start.slots);A.equal(cancelled.ac,start.ac);
 await open();
 await page.getByRole('button',{name:/^Confirm/}).first().tap();
 await page.waitForFunction(()=>!view.pending);
 const paid=await snapshot();
 A.equal(paid.actor,start.actor);A.equal(paid.slots[0],start.slots[0]-1);A.deepEqual(paid.slots.slice(1),start.slots.slice(1));A(paid.ac>start.ac);
 A.deepEqual(await restart(),paid);await page.locator('.oh-portrait[data-index="0"]').tap();await shot('paid');A.deepEqual(errors,[]);
 fs.writeFileSync(out+'probe.json',JSON.stringify({width:320,verified:true,draft:true,start,pending,cancelled,paid,restarted:true,images,worker:hash(kit.worker),client:hash(kit.html),source:hash(fs.readFileSync(__filename))},null,1)+'\n');
 console.log('PASS draft, pending restore, cancel, payment, cold reload',start.ac,paid.ac);
 }catch(e){if(page)console.log((await page.locator('body').innerText()).slice(0,240));throw e}
 finally{await browser.close()}
})().catch(e=>{console.error(e.stack.slice(0,460));process.exitCode=1});
