'use strict';
const assert=require('node:assert/strict');
const {choose}=require('./offer.cjs');

// An authoring object is never a registered session. A name match or a
// historical approval cannot supply the missing reader and restore binding.
function registration(){
  return {path:'packaging',code:'catalog-held',
    reason:'Catalog packaging is held pending shared gameplay and recovery review.'};
}

async function reader(directory,id,{ids,seed=1,party='standard'}){
  const hold=registration();
  if(hold)throw Error(hold.reason);
  assert.equal(party,'standard','app path requires the standard party');
  assert(seed>=1&&seed<=2147483646,'app path requires an available seed');
  const html=require('../../../game/build.cjs').assembleCatalog(directory);
  const browser=await require('playwright').chromium.launch({
    executablePath:process.env.CHROME||'/tmp/chromium',
    args:['--no-sandbox','--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']
  });
  try{
    const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    p.setDefaultTimeout(5000);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',r=>r.request().url()==='https://test.invalid/'?
      r.fulfill({contentType:'text/html',body:html}):r.abort());
    await p.addInitScript(seed=>{
      const random=crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues=a=>a instanceof Uint32Array&&a.length===1?(a[0]=seed-1,a):random(a);
    },seed);
    const tap=s=>p.locator(s).first().tap();
    const session=name=>tap('#session-'+name);
    const saves=key=>p.evaluate(key=>Object.entries(localStorage).filter(([k])=>k.startsWith(key)).sort(),key);
    const other='andnd.expedition65.run.',key='andnd.adventure.1.'+id+'.run.';
    await p.goto('https://test.invalid/');
    await session('mine');await session('mine-ready');await session('mine-enter');
    await choose(p,'charge');
    const prior=await saves(other);
    assert(prior.length>=2);
    await p.reload();
    await session('catalog-'+id);await session('expedition-ready');await session('expedition-enter');
    for(const [i,cmd] of ids.entries()){
      await choose(p,cmd);
      // Use the same fixed-cadence movement clock as manual play.
      await p.locator('.oh-walking').first().waitFor({state:'hidden',timeout:180000});
      await p.waitForFunction(({key,cmd,i})=>Object.keys(localStorage).some(k=>{
        if(!k.startsWith(key)||k.endsWith('.previous'))return false;
        const list=JSON.parse(localStorage[k]).world.commands;
        return list.length===i+1&&(list[i]?.id??list[i])===cmd;
      }),{key,cmd,i});
      if(i===0){
        const checkpoint=await saves(key);
        await p.reload();await session('catalog-'+id);
        const resume=p.locator('[id^="session-expedition-resume-"]').first();
        // Fail fast on a missing or unusable control, then allow the tap
        // to finish rebuilding a large saved map on software WebGL.
        await resume.tap({trial:true});
        await resume.tap({timeout:20000});
        assert.deepEqual(await saves(key),checkpoint);
      }
    }
    assert.match(await p.locator('.world-panel').innerText(),/expedition complete/i);
    assert.deepEqual(await saves(other),prior);
    assert.deepEqual(errors,[]);
    return {id,seed,commands:ids.length,reloadedAfter:1,complete:true,otherSavesUnchanged:true};
  }finally{await browser.close()}
}
module.exports={reader,registration};
