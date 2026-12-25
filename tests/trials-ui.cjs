// Exercise the standalone candidate with a clean offline mobile browser context.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path'), fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME || (fs.existsSync('/tmp/chromium')?'/tmp/chromium':undefined),
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try {
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,offline:true});
  page.setDefaultTimeout(12000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(!/^(file|data):/.test(r.url()))errors.push('unexpected network');});
  const shot=async name=>{
    if(process.env.TRIAL_SHOTS)await page.screenshot({path:path.join(process.env.TRIAL_SHOTS,name+'.png')});
  };
  const tap=async s=>page.locator(s).first().tap();
  const wait=async s=>page.locator(s).first().waitFor();
  const textButton=name=>page.getByRole('button',{name,exact:true});
  const state=()=>page.evaluate(()=>Trials.load(localStorage)?.state);
  const active=()=>page.evaluate(()=>paused);
  const bounds=async()=>{
    const bad=await page.evaluate(()=>{
      const panel=document.querySelector('.lantern'),problems=[];
      if (panel.scrollWidth>panel.clientWidth+1)problems.push('horizontal overflow');
      for(const btn of panel.querySelectorAll('button:not(:disabled)')){
        const box=btn.getBoundingClientRect();
        if(!box.width)continue;
        if(box.left<0 || box.right>innerWidth+1 || btn.scrollWidth>box.width+1)problems.push(btn.id);
      }
      return problems;
    });
    assert.deepEqual(bad,[]);
  };
  await page.goto(pathToFileURL(path.resolve('ANDND-Trials.html')).href);
  await wait('#lt-create');await shot('start');
  await page.locator('#lt-name').fill('Eli');
  await tap('#lt-create');await wait('#lt-duel');await bounds();await shot('lane');
  assert.equal((await state()).world.pc.name,'Eli');
  await textButton('Promise Mara a signal').tap();
  await wait('text=Sound the bell in the loft or arrange a signal with Ivo before minute 30.');
  await textButton('Go to Market').tap();
  await wait('.lantern h2:text-is("Market")');
  await tap('#lt-duel');await wait('.lt-map');await shot('arena');
  const start=await state();
  assert.equal(start.battle.active,'pc');
  await tap('.lt-hex.open');await wait('#lt-move');
  for(const [width,height] of [[844,390],[568,320],[320,568],[390,844]]){
    await page.setViewportSize({width,height});
    await page.waitForFunction(([w,h])=>innerWidth===w&&innerHeight===h,[width,height]);
    await bounds();await wait('#lt-move');
    if(width===844)await shot('landscape');
  }
  assert.deepEqual(await state(),start);
  assert(await page.evaluate(()=>window.briarBack()));
  assert.equal(await active(),'lantern');
  assert.equal(await page.locator('#lt-move').count(),0);
  await tap('.lt-hex.open');await tap('#lt-move');await wait('#lt-input');
  assert((await state()).battle.actors[0].steps<4);
  await page.locator('#lt-input').fill('not a command');
  await page.locator('#lt-input').press('Enter');
  await wait('#lt-message:not(:empty)');
  await page.locator('#lt-input').fill('guard');await page.locator('#lt-input').press('Enter');
  await page.waitForFunction(()=>!Trials.load(localStorage).state.battle.actors[0].action);
  await textButton('End turn').tap();await wait('#lt-advance');
  const before=await state();
  await page.reload();await wait('#lt-advance');
  assert.deepEqual(await state(),before);
  await page.keyboard.press('Escape');await wait('#pause');
  assert.equal(await active(),'');
  await tap('#pause');await tap('#lantern');await wait('#lt-advance');
  assert.deepEqual(await state(),before);
  for(let n=0;n<10 && (await state()).battle?.active!=='pc';n++){
    await tap('#lt-advance');
    await page.waitForFunction(rev=>Trials.load(localStorage).state.revision>rev,before.revision+n);
  }
  await textButton('Withdraw').tap();await wait('.lt-outcome');await shot('result');
  const result=await state();
  assert.equal(result.world.encounters.length,1);assert.equal(result.result.outcome,'withdrawal');
  assert.equal(result.world.location,'lane');
  await page.reload();await wait('.lt-outcome');assert.deepEqual(await state(),result);
  await tap('#lt-party');await wait('.lt-map');await bounds();
  assert.equal((await state()).battle.actors.length,4);
  await page.evaluate(()=>window.briarBack());assert.equal(await active(),'');
  assert.equal(await page.evaluate(()=>story),0);
  // Seed the old save once, before loading the WebView's fixed origin.
  // The preceding standalone tests cover file: navigation and reload.
  await page.close(); // Release the first WebGL scene before testing a second profile.
  const origin='https://appassets.androidplatform.net',url=origin+'/ANDND-Play.html';
  const oldLayout={portrait:{journal:{x:.6,y:.7,scale:1,opacity:.9}},landscape:{}};
  const upgraded=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,offline:true,
    storageState:{cookies:[],origins:[{origin,localStorage:[
      {name:'briarwick.demo.1',value:JSON.stringify({version:2,story:2,mode:'tap',player:{x:1,y:1,yaw:0}})},
      {name:'briarwick.hud.v1',value:JSON.stringify(oldLayout)}
    ]}]}});
  upgraded.on('pageerror',e=>errors.push(e.message));
  await upgraded.route(url,route=>route.fulfill({path:path.resolve('ANDND-Trials.html'),contentType:'text/html; charset=utf-8'}));
  await upgraded.goto(url);
  await upgraded.locator('#lt-create').tap();
  await upgraded.locator('#lt-duel').waitFor();
  const savedToken=await upgraded.evaluate(()=>Trials.load(localStorage).token);
  await upgraded.locator('#close').tap();
  await upgraded.locator('#pause').waitFor();
  await upgraded.reload();
  assert.equal(await upgraded.evaluate(()=>Trials.load(localStorage)?.token===undefined?null:Trials.load(localStorage).token),savedToken);
  await upgraded.locator('#lt-duel').waitFor().catch(async err=>{
    console.error('Reload failed',errors,await upgraded.evaluate(()=>document.body.innerText.slice(0,300)));
    throw err;
  });
  assert.deepEqual(await upgraded.evaluate(()=>[story,mode,hero.x,hero.y,
    JSON.parse(localStorage.getItem('briarwick.hud.v1'))]),[2,'tap',1,1,oldLayout]);
  await upgraded.close();
  console.log('Passed 0.2 quest, movement mode, position and control layout compatibility.');
  assert.deepEqual(errors,[]);
  console.log('Passed offline creation, quest, travel, trial, rotation, move, keyboard, Back, restart, withdrawal, rematch and isolation.');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
