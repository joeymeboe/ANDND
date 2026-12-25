'use strict';
const {prepare}=require('../journey/fixture53.cjs'),{chromium}=require('playwright'),assert=require('node:assert/strict');
const out='private/architecture-audit/5.3/ui/';
async function run(){
 const kit=await prepare();
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
 const {context,page}=await kit.install(browser,{width:Number(process.env.WIDTH||390),setup:ctx=>ctx.addInitScript(()=>{
   window.ZeroLink={ready:()=>true,cancel(){},send(){return false}};
   localStorage.setItem('andnd.appearance.1.'+'5'.repeat(32),JSON.stringify({hero:{base:'monk',pick:'wizard'},ally:{base:'monk',pick:'warrior'}}));
   window.receipts=[];
   const post=Worker.prototype.postMessage,seen=new WeakSet();
   Worker.prototype.postMessage=function(...args){
     if(!seen.has(this)){
       seen.add(this);
       this.addEventListener('message',({data})=>{
         if(data?.value?.actions)window.receipts.push(data.value);
         else if(data?.ok===false)console.log('worker',data.reason);
       });
     }
     return post.apply(this,args);
   };
 })});
 page.on('pageerror',e=>console.log('error',e.message.slice(0,200)));
 page.on('console',m=>{if(m.type()==='log')console.log(m.text().slice(0,160))});
 await page.locator('#session-resume-0').click();
 async function summary(){
   await page.waitForFunction(()=>window.receipts.length||document.querySelector('#session-retry'));
   await page.waitForTimeout(300);
   console.log(await page.evaluate(()=>{
     const v=window.receipts.at(-1);
     return [v?.place,v?.revision,document.querySelector('.rv-board')?.width,
       document.body.innerText.slice(0,58),v?.frame?.floor?.key,v?.actions.flatMap((a,i)=>['go','confirm','follow','cancel'].includes(a.verb)?[[i,a.label,a.exterior]]:[]),
       v?.frame?.orbit?.tri?.length,v?.frame?.approaches?.map(r=>[v.actions.findIndex(a=>a.id===r.choice),r.path.length]),v?.actions.map(a=>a.label.slice(0,30)).filter(a=>/torch|light|inn|west|passage/i.test(a))]
   }));
 }
 await summary();
 for(const id of process.argv.slice(2)){
   if(id.startsWith('wait'))await page.waitForTimeout(+id.slice(4));
   else if(id.startsWith('snap'))await page.screenshot({path:out+id.slice(4)+'.png'});
   else if(id.startsWith('%')){
     const i=await page.evaluate(text=>window.receipts.at(-1).actions.findIndex(a=>a.label.includes(text)),id.slice(1));
     if(i<0)throw Error('Missing label '+id);
     const control=page.locator('#session-action-'+i);
     if(await control.isVisible())await control.click();
     else{
       await page.locator('[data-oh=all]').click({timeout:2500});
       await page.locator('[data-offer="'+i+'"]').click({timeout:2500});
     }
   }
   else if(id.startsWith('@')){
     const i=await page.evaluate(verb=>window.receipts.at(-1).actions.findIndex(a=>a.verb===verb),id.slice(1));
     await page.locator('#session-action-'+i).click({timeout:2000});
   }
   else if(id.startsWith('!'))await page.locator(id.slice(1)).click({timeout:2000});
   else await page.locator('#session-action-'+id).click({timeout:2000});
   await page.waitForTimeout(850);
   if(!id.startsWith('snap'))await summary();
 }
 await page.screenshot({path:out+'pilot.png'});
 await context.close();
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e.stack?.slice(0,460));process.exitCode=1});
