'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {render}=require('../campaign/world3d-preview.cjs');
const dir=path.resolve(__dirname,'../evidence/world3d');
const file=path.join(dir,'stairwell.html');
assert.equal(fs.readFileSync(file,'utf8'),render(),'Regenerate the standalone cutaway');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium'});
  try{
    const page=await browser.newPage({isMobile:true,hasTouch:true,offline:true,viewport:{width:390,height:844}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push(r.url())});
    await page.goto(pathToFileURL(file).href);
    const snapshot=()=>page.locator('canvas').evaluate(c=>c.toDataURL());
    const tap=id=>page.locator('#'+id).tap({timeout:3000});
    const readings=()=>page.locator('dd').allTextContents();
    const fits=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    const capture=async state=>{
      if(process.env.WORLD3D_SHOTS)await page.screenshot({path:path.join(dir,state+'.png')});
    };
    await fits();
    const first=await snapshot();
    const clear=['20 ft','Clear','Audible'];
    assert.deepEqual(await readings(),clear);
    await capture('open');
    await tap('closed');
    assert.deepEqual(await readings(),['Blocked','Blocked','Silent']);
    await capture('closed');
    assert.notEqual(await snapshot(),first);
    await tap('open');
    assert.deepEqual(await readings(),clear);
    assert.equal(await snapshot(),first);
    await tap('right');
    assert.notEqual(await snapshot(),first);
    await tap('left');
    assert.equal(await snapshot(),first);
    await tap('mode');
    assert.match(await page.locator('canvas').getAttribute('aria-label'),/^Full model/);
    assert.notEqual(await snapshot(),first);
    await tap('mode');
    assert.equal(await snapshot(),first);
    const session=await page.context().newCDPSession(page);
    const touch=(type,x)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y:200}]:[]});
    await touch('touchStart',210);
    for(const x of [220,230,240])await touch('touchMove',x);
    await touch('touchEnd');
    assert.notEqual(await snapshot(),first);
    for(const width of [320,760]){
      await page.setViewportSize({width,height:700});
      await fits();
    }
    assert.deepEqual(errors,[]);
    console.log('PASS 3.2–3.3 Offline cutaway at 390 × 844. Both hatch states, rotation, touch drag, full model and return. No overflow at 320, 390 or 760 px.');
    console.log('PASS 3 Byte-identical regenerated HTML. Readouts match verified 20 ft open route and blocked closed route.');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
