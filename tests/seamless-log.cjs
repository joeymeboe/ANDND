'use strict';
// Disposable browser origin and IndexedDB. No signed saves or network.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const source=name=>fs.readFileSync(path.join(__dirname,'..','game',name),'utf8');
const url='https://appassets.androidplatform.net/seamless-log-fixture';
const html='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+
 ['campaign','object-hud','combat-hud','game-log'].map(n=>source(n+'.css')).join('\n')+
 '.bar{position:absolute;bottom:120px;left:10px;right:65px}#book{position:absolute;bottom:120px;right:10px;width:47px}.map{background:linear-gradient(160deg,#785042,#182f35)}'+
 '</style><div id="areaRoot"><main class="ar-page map"><div class="ar-inner"><div class="bar"></div><button id="book"></button></div></main></div><script>'+
 source('object-hud.js')+'\n;'+source('game-log.js')+
 `const play='a'.repeat(32),book=document.querySelector('#book'),host=document.querySelector('.bar');
 book.innerHTML=ObjectHUD.svg('journal');
 const line='Ash picked up a candlestick.';
 const attack={title:'Ash · Shortsword · Armor',kind:'Attack',outcome:'Hit',roll:'16 + 3 DEX + 2 proficiency = 21',
   damage:'7 piercing',breakdown:'1d6 (4) + 3 = 7'};
 const spell={title:'Galen · Cone of Cold · Armor',spell:'Cone of Cold',summary:'Cold spreads in a cone.',
    kind:'Save',outcome:'Failed',roll:'Constitution save 8 + 2 = 10 against DC 15',damage:'16 cold',breakdown:'32 cold, resistance halves it to 16'};
 const save={...spell,spell:'Hold',title:'Galen · Hold · Armor',damage:'',effect:'Paralyzed'};
 const rows=(revision,...rows)=>({revision,rows});
 const all=[rows(1,{line}),...Array.from({length:100},(_,i)=>rows(i+2,'Step north.')),rows(102,attack),rows(103,spell,'End turn')];
 let controller;
 function mount(combat,v){
   controller?.dispose();
   controller=GameLog.mount({play,v,button:book,host:combat?host:null});
 }
 </script>`;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking']});
 try{
   const context=await browser.newContext({offline:true,isMobile:true,hasTouch:true,viewport:{width:320,height:640}});
   await context.route('**/*',route=>route.request().url()===url?route.fulfill({contentType:'text/html',body:html}):route.abort());
   const page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.setDefaultTimeout(3000);
   await page.goto(url);
   await page.evaluate(async()=>{
     await Promise.all([GameLog.observe(play,{gameLog:all}),GameLog.observe('other',{gameLog:rows(0,'Different campaign')})]);
     mount(false,{revision:102,gameLog:all.at(-2)});
   });
   const tap=s=>page.tap(s);
   const entries=page.locator('.gl-list .gl-entry');
   const readOlder=async()=>{
     for(const num of [97,49,1]){
       await page.waitForFunction(limit=>document.querySelector('.gl-list .gl-entry')?.eventOrder?.revision<=limit,num);
       if(num>1)await page.locator('.gl-list').evaluate(n=>n.scrollTop=0);
     }
   };
   const pos=()=>page.locator('#book').boundingBox();
   const location=await pos();
   await page.evaluate(()=>mount(true,{revision:103,gameLog:all}));
   assert.deepEqual(await pos(),location);
   assert.equal(await page.locator('[aria-label="Game Log"]').count(),2);
   for(const width of [320,390]){
     await page.setViewportSize({width,height:width===320?640:844});
     const host=await page.locator('.gl-feedback').boundingBox();
     assert.equal(host.height,54);
     assert((await page.locator('.gl-shortcut').boundingBox()).width>=44);
     assert((await page.locator('.gl-shortcut svg').boundingBox()).height<=20);
     assert(host.x+host.width<=(await pos()).x);
     assert.equal(await page.locator('.gl-slot .gl-link').count(),3);
     await tap('.gl-slot .gl-spell');
     assert.match(await page.textContent('.gl-detail'),/spreads in a cone/);
     await page.keyboard.press('Escape');
     await tap('.gl-slot .gl-outcome');
     assert.match(await page.textContent('.gl-detail'),/8 \+ 2 = 10 against DC 15/);
     await tap('.gl-detail .gl-close');
     await tap('.gl-slot .gl-damage');
     assert.match(await page.textContent('.gl-detail'),/resistance halves/);
     await page.evaluate(()=>GameLog.dismiss());
   }
   await tap('.gl-shortcut');
   await readOlder();
   assert.equal(await entries.count(),104);
   assert.equal(await entries.first().textContent(),'Ash picked up a candlestick.');
   const css=await page.locator('.gl-history').evaluate(n=>{
     const styles=getComputedStyle(n);
     return [styles.backgroundColor,styles.opacity,n.offsetWidth<=innerWidth,n.offsetHeight<innerHeight];
   });
   assert.match(css[0],/rgba\(.*0\.84\)/);
   assert.deepEqual(css.slice(1),['1',true,true]);
   const list=page.locator('.gl-list'),scroll=()=>list.evaluate(n=>n.scrollTop);
   await list.evaluate(n=>n.scrollTop=132);
   const old=await scroll();
   await page.evaluate(async()=>{
     await GameLog.observe(play,{gameLog:[rows(104,save)]});
     await GameLog.observe(play,{gameLog:[rows(104,save)]});
   });
   assert.equal(await entries.count(),105);
   assert.equal(await scroll(),old);
   assert.equal(await page.locator('.gl-list [data-entry="104-0"] .gl-damage').count(),0);
   await list.evaluate(n=>n.scrollTop=n.scrollHeight);
   await page.evaluate(()=>GameLog.observe(play,{gameLog:rows(105,'Combat ends.')}));
   assert(await list.evaluate(n=>n.scrollTop+n.clientHeight>=n.scrollHeight-1));
   await tap('.gl-list [data-entry="104-0"] .gl-outcome');
   assert.match(await page.textContent('.gl-detail'),/Paralyzed/);
   await page.evaluate(()=>GameLog.dismiss());
   assert.equal(await list.count(),1);
   await page.evaluate(()=>mount(false,{revision:105,gameLog:rows(105,'Combat ends.')}));
   assert.equal(await page.locator('dialog,.gl-shortcut').count(),0);
   await page.reload();
   await page.evaluate(()=>mount(false,{revision:105}));
   await tap('#book');
   await readOlder();
   assert.equal(await entries.count(),106);
   assert.equal(await entries.first().textContent(),'Ash picked up a candlestick.');
   assert.equal(await entries.last().textContent(),'Combat ends.');
   await tap('.gl-list [data-entry="102-0"] .gl-outcome');
   assert.match(await page.textContent('.gl-detail'),/16 \+ 3 DEX \+ 2 proficiency = 21/);
   await page.evaluate(()=>GameLog.dismiss());
   assert.equal(await entries.count(),106);
   await tap('.gl-history .gl-close');
   assert.equal(await page.locator('dialog').count(),0);
   const writes=await page.evaluate(async()=>{
     const proto=IDBObjectStore.prototype;
     let count=0;
     for(const method of ['add','put']){
       const write=proto[method];
       proto[method]=function(...args){count++;return write.apply(this,args)};
     }
     const replay={paused:true,revision:106,gameLog:[...all,rows(104,save),rows(105,'Combat ends.'),rows(106)]};
     mount(false,replay);
     await GameLog.observe(play,replay);
     const old=count;
     await GameLog.observe(play,{gameLog:[...all,rows(107,'Step south.')]});
     return [old,count-old];
   });
   assert.deepEqual(writes,[0,1]);
   assert.deepEqual(errors,[]);
   console.log('320 + 390 px · 106 ordered events via both entries · roll, spell, save and damage · reload, scrolling, sync replay and campaign isolation passed · 0 rewrites on replay, 1 new event appended');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
