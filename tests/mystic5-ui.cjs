'use strict';
// Open disposable offers on an offline, assembled client. Only the test
// HTML can invoke this handle. Host verifies whatever the editor submits.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {Characters:C}=require('../campaign/game-runtime.cjs');
async function run(){
  const src=require('../game/build.cjs').assemble();
  const marker="const growth=typeof GrowthEditor==='function'?GrowthEditor(ui):null;";
  assert.equal(src.split(marker).length,2);
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-mystic-l5-')),html=path.join(temp,'editor.html');
  let browser;
  try{
    fs.writeFileSync(html,src.replace(marker,marker+'window.sample={growth,choice:null};'));
    browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-gpu']});
    const page=await browser.newPage({isMobile:true,hasTouch:true,offline:true,viewport:{width:320,height:568}});
    page.setDefaultTimeout(2400);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(html).href);
    const draft=C.house43.creator.defaults('mystic');
    let a=C.creator2.actor(draft,'ally');
    const advance=cmd=>{
      C.house43.checkAdvance(a,cmd);
      a=C.growth.apply(a,cmd,{level:a.level,queue:[{level:a.level+1,actor:a.id,cause:'fixture'}]});
    };
    for(const level of [2,3])advance({level,picks:C.house43.level(a,level).picks});
    for(const level of [4,5]){
      await page.evaluate(view=>sample.growth.open(view,c=>{sample.choice=c},()=>{}),
        {actor:a.id,sheet:{level:a.level},advance:{draft,advances:a.advances}});
      const select=page.locator(level===4?'#session-growth-asi-one-0':'#session-mystic-disciplines-0');
      if(level===4)await select.selectOption('con');
      else await select.selectOption('mastery-of-ice');
      await page.locator('#session-growth-review').tap();
      const confirm=page.locator('#session-growth-confirm');
      await confirm.waitFor();
      const content=await page.locator('.gr-shell').innerText();
      assert(content.includes(level===4?'Strength of Mind':'Mastery of Ice'));
      assert(await page.evaluate(()=>[...document.querySelectorAll('.ar-page')].every(n=>n.scrollWidth<=n.clientWidth+1)));
      await confirm.tap();
      const value=await page.evaluate(()=>sample.choice);
      assert.equal(value.level,level);
      advance(value);
    }
    assert.equal(a.scores.con,15);
    assert(C.profile(a).mystic.learning.disciplines.includes('mastery-of-ice'));
    assert.deepEqual(errors,[]);
    console.log('320px offline client · companion 4 and 5 reviewed, confirmed and rebuilt by the host');
  }finally{
    await browser?.close();
    fs.rmSync(temp,{recursive:true,force:true});
  }
}
run().catch(e=>{console.error(e.message);process.exitCode=1});
