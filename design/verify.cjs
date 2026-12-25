// Exercise the review page using only local files, with no access to a network.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const fs=require('node:fs');
fs.mkdirSync('draft/minis',{recursive:true});
(async()=>{
const b=await chromium.launch({executablePath:process.env.CHROME || undefined,args:['--disable-gpu']});
try {
 let count=0;
 for(const touch of [false,true]){
 const page=await b.newPage({hasTouch:touch,isMobile:touch,offline:true});
 page.setDefaultTimeout(3500);
 const errors=[];
 page.on('request',r=>{if(!/^(file|data):/.test(r.url()))errors.push(r.url())});
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL(path.resolve('Briarwick.html')).href);
 const screen=page.locator('#picture'),nav=page.locator('nav button');
 const check=async (i,orientation)=>{
   await page.locator('img').evaluate(im=>im.decode());
   let value=await page.evaluate(()=>({
      visible:[...document.querySelectorAll('nav button')].every(q=>q.getBoundingClientRect().bottom<=window.innerHeight+1),
      size:[document.images[0].naturalWidth,document.images[0].naturalHeight],
      selection:[...document.querySelectorAll('nav button')].findIndex(n=>n.getAttribute('aria-current')==='true'),
      flow:document.documentElement.scrollWidth-innerWidth
   }));
   assert.deepEqual(value.size,orientation==='portrait'?[1080,2400]:[2400,1080]);
   assert.equal(value.selection,i);assert(value.flow<2);assert(value.visible);count++;
 };
 if(touch){
   await page.setViewportSize({width:393,height:873});
   await page.reload();
   await nav.nth(2).tap();await check(2,'portrait');
   await page.screenshot({path:'draft/minis/mobile.png'});
   const session=await page.context().newCDPSession(page);
   for(let [type,x] of [['touchStart',288],['touchMove',174],['touchMove',72],['touchEnd',0]])
     await session.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y:311}]:[]});
   await page.waitForFunction(()=>document.querySelectorAll('nav button')[3].getAttribute('aria-current')==='true');
   await check(3,'portrait');
   await page.setViewportSize({width:873,height:393});
   await page.waitForFunction(()=>document.images[0].alt.includes('landscape'));
   await check(3,'landscape');
   await page.screenshot({path:'draft/minis/wide.png'});
   await page.waitForTimeout(325);
   await screen.tap();
   assert(await page.locator('aside').isHidden());await screen.tap();assert(await page.locator('aside').isVisible());
 }else{
   await page.setViewportSize({width:1250,height:810});
   await page.screenshot({path:'draft/minis/desktop.png'});
   for(let view of ['landscape','portrait']){
     await page.locator('[data-format="'+view+'"]').click();
     for (let i=0;i<6;i++){await nav.nth(i).click();await check(i,view)}
   }
   await page.locator('#compare').click();await check(0,'portrait');
   await page.keyboard.press('ArrowRight');await check(1,'portrait');
 }
 assert.deepEqual(errors,[]);await page.close();
 }
 assert.equal(fs.readdirSync('renders/landscape').length,6);
 console.log(count+' offline gallery checks passed. Desktop, touch, rotation and swipe.');
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
