// Use actual Tab, reverse Tab, Enter and the Android Back handler. Only the
// disposable public board is opened. No slot or choice is injected.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url');
const hash=s=>require('node:crypto').createHash('sha256').update(s).digest('hex');
const file=path.resolve(process.argv[2]||'ANDND-Play.html');
const digest=hash(fs.readFileSync(file));
const problems=[];
async function run(browser,width,height){
 const p=await browser.newPage({isMobile:true,hasTouch:true,offline:true,viewport:{width,height}});
 const size=width+'×'+height;
 const errors=[];
 p.setDefaultTimeout(5500);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push('external request')});
 await p.addInitScript(()=>{
   const get=crypto.getRandomValues.bind(crypto);
   crypto.getRandomValues=a=>a instanceof Uint32Array&&a.length===1?(a[0]=1832,a):get(a);
 });
 try{
   await p.goto(pathToFileURL(file).href);await p.locator('#opening').waitFor({state:'hidden'});
   if(!await p.locator('#areaLibraryMenu').isVisible())await p.evaluate(()=>AreaUI.boot(true));
   const enter=async selector=>{const el=p.locator(selector).first();await el.focus();await el.press('Enter')};
   await enter('#areaLibraryMenu');await enter('#areaStill');await enter('#areaLarge');
   await p.evaluate(()=>window.briarBack());
   await enter('#beacon');
   await p.locator('[data-sq=engage]').waitFor();
   let visits=0,dialogCount=0;
   const state=()=>p.evaluate(()=>JSON.stringify(AreaUI.vault.data.slots));
   const probe=async()=>p.evaluate(async()=>{
     await new Promise(requestAnimationFrame);
     let e=document.activeElement;
     while(e?.shadowRoot?.activeElement)e=e.shadowRoot.activeElement;
     const dialog=e?.closest('[role=dialog]');
     if(!dialog)return {where:e?.tagName,at:-1};
     const controls=[...dialog.querySelectorAll('button,input,select,textarea,summary,[tabindex="0"]')]
       .filter(n=>n.tabIndex>=0&&!n.disabled&&!n.closest('[inert],[hidden]')&&n.getClientRects().length);
     const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
     const hit=e.getRootNode().elementFromPoint(x,y);
     const id=e.dataset.tac||e.dataset.do||e.dataset.sq||e.type;
     return {where:dialog.getAttribute('aria-label'),at:controls.indexOf(e),count:controls.length,id,
        visible:x>=0&&y>=0&&x<innerWidth&&y<innerHeight&&!!hit&&e.contains(hit)};
   });
   async function walk(){
     const start=await probe();
     a(start.at>=0&&start.count>0,JSON.stringify(start));
     dialogCount++;
     for(const dir of [1,-1]){
       for(let n=1;n<=start.count;n++){
         await p.keyboard.press(dir===1?'Tab':'Shift+Tab');
         const row=await probe();
         const expected=(start.at+dir*n+start.count)%start.count;
         if(row.at!==expected||row.where!==start.where||!row.visible)
           problems.push([size,start.where,dir,expected,row.at,row.id,row.visible]);
         if(row.at<0||row.where!==start.where)return;
         visits++;
       }
     }
     console.log(size,start.where,start.count,'enabled controls · both directions');
   }
   async function visit(selector,nested){
     const before=await state();await enter(selector);await walk();
     if(nested)await nested();
     await p.evaluate(()=>window.briarBack());
     const focused=await p.locator(selector).first().evaluate(e=>e===e.getRootNode().activeElement);
     if(!focused)problems.push([size,selector,'Back missed opener']);
     a(await state()===before,'opening or leaving a panel changed a save');
   }
   await visit('[data-sq=menu]');
   await enter('[data-sq=engage]');
   await p.locator('[data-tac=spells]').waitFor();
   for(const key of ['log','pause','items','more'])await visit('[data-tac="'+key+'"]');
   for(const who of ['hero','ally','guardian'])await visit('[data-tac=info][data-id="'+who+'"]');
   await visit('[data-tac=spells]',async()=>{
     for(const key of ['sort','filter'])await visit('[data-do="'+key+'"]');
     await visit('[data-do=spell][data-id=magic-missile]');
   });
   a.deepEqual(errors,[]);
   console.log(size,dialogCount,'dialogs',visits,'Tab visits · all saved decisions and costs unchanged');
 }finally{await p.close()}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
 try{
   console.log('Offline Chromium',browser.version(),'large text, reduced motion · HTML',digest);
   await run(browser,320,568);await run(browser,568,320);
   a.equal(digest,hash(fs.readFileSync(file)));
   if(problems.length)console.log('Gaps',problems.length,JSON.stringify(problems.slice(0,15)));
   a.equal(problems.length,0,'Tab sequence, visibility or Back mismatch');
   console.log('PASS Every enabled control reached in both directions. Back returned to each opener. Zero page errors or external requests.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
