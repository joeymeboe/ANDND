// Exercise only the actual public game and an isolated Chromium profile.
'use strict';
const a=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const {Square:S}=require('../campaign/game-runtime.cjs');
const floor=structuredClone(require('../campaign/square.json'));
floor.floors[0].links[0].hidden=true;
floor.floors[0].links[1].locked=true;
const saved=S.create(floor),chart=S.chart(floor,saved);
a.equal(chart.floors.length,1);
a.deepEqual(chart.floors[0].links.map(l=>[l.id,l.locked]),[['ascend',true]]);
a(!JSON.stringify(chart).includes('Lantern deck'));
a.throws(()=>S.step(floor,saved,{kind:'passage',id:'ascend'}));
a.throws(()=>S.chart(floor,{...saved,floor:'roof'}));
const view=pathToFileURL(path.resolve('ANDND-Play.html')).href;
const dir=process.env.CHART_SHOTS;
if(dir)fs.mkdirSync(dir,{recursive:true});
async function test(browser){
 const page=await browser.newPage({viewport:{width:390,height:844},offline:true,isMobile:true,hasTouch:true});
 page.setDefaultTimeout(8000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push('Network request')});
 const shot=async name=>{if(dir)await page.screenshot({path:path.join(dir,name+'.png')})};
 const tap=selector=>page.locator(selector).tap();
 const state=()=>page.evaluate(()=>AreaUI.vault.current.board);
 const baseline=process.argv.includes('--reproduce37');
 const closeMap=async(keyboard=false)=>{
   const before=await state();
   a(await page.locator('.cm-close').isEnabled());
   a(await page.evaluate(()=>document.activeElement.matches('.cm-close')));
   if(keyboard)await page.keyboard.press('Enter');else await tap('.cm-close');
   await page.locator('.cm-sheet').waitFor({state:'hidden'});
   a(await page.evaluate(()=>document.activeElement.matches('.cm-trigger')));
   a.deepEqual(await state(),before);
 };
 async function wait(floor){
   await page.waitForFunction(id=>typeof SquareUI!=='undefined'&&SquareUI.current?.state.floor===id&&
     !SquareUI.current.state.walk&&!SquareUI.current.state.battle,floor);
 }
 const open=async()=>{
   await tap('.sq-map .cm-trigger');
   await page.locator('.cm-sheet[open]').waitFor();
   await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
 };
 if(baseline)await page.route(view,r=>r.fulfill({body:require('./pinned-android-html.cjs')('0.37'),contentType:'text/html'}));
 await page.goto(view);
 for(const id of ['beginQuest','pause','adventures','beacon'])await tap('#'+id);
 await wait('yard');
 const origin=await state();
 await open();
 a.equal(await page.locator('.cm-tab').count(),1);
 a(!/Lantern deck|Watch room/.test(await page.locator('.cm-sheet').innerText()));
 await shot('map-yard');
 const exit=selector=>page.locator(selector).filter({hasText:'Stairs up'}).tap();
 await exit('button.cm-route');
 await tap('[data-sq=stop]');await wait('yard');
 a.equal((await state()).arrivals,0);await open();
 a.equal(await page.locator('.cm-tab').count(),1);
 if(baseline){
   a(await page.locator('.cm-close').isDisabled());a.deepEqual(errors,[]);
   console.log('REPRODUCED signed 0.37 Beacon Watch, open Map, choose Stairs up, Stop, reopen Map. Close was disabled.');
   return;
 }
 await closeMap();await open();
 await page.evaluate(()=>SquareUI.back());a(!(await page.locator('.cm-sheet').isVisible()));
 await open();await exit('button.cm-route');await wait('roof');
 const top=await state();
 a.equal(top.arrivals,1);a.equal(top.selected,origin.selected);a.deepEqual(top.members,origin.members);
 await open();await closeMap(true);
 await page.reload();await wait('roof');
 a.deepEqual(await state(),top);
 await open();a.equal(await page.locator('.cm-tab').count(),2);
 a.match(await page.locator('.cm-route').innerText(),/Stairs down.*Beacon Watch/);
 await shot('map-return');
 await page.locator('.cm-tab').first().tap();
 a.equal(await page.locator('button.cm-route').count(),0);
 a.equal(await page.locator('button.cm-pin').count(),0);
 await page.locator('.cm-tab').last().tap();
 for(const [width,height] of [[320,568],[568,320]]){
   await page.setViewportSize({width,height});
   await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
   a(await page.locator('.cm-sheet').evaluate(d=>d.scrollWidth<=d.clientWidth+1&&d.getBoundingClientRect().width<=innerWidth));
   await shot('map-'+width);
 }
 await page.locator('button.cm-pin').first().tap();await wait('yard');
 a.equal((await state()).arrivals,2);await open();a.equal(await page.locator('.cm-tab').count(),2);
 a.match(await page.locator('.cm-routes').innerText(),/Stairs up.*Lantern deck/);
 await closeMap();await page.reload();await wait('yard');a.equal((await state()).arrivals,2);
 await open();await closeMap(true);
 a.deepEqual(errors,[]);
 console.log('PASS Close by tap and Enter after Stop, stairs, return and cold reload. Focus restored and no extra board writes.');
 console.log('PASS hidden, locked and unwitnessed destinations filtered, stop and Back safe, two party crossings, two reloads, current-floor controls only, portrait and landscape, no network.');
}
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
 args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{await test(b)}finally{await b.close()}
})().catch(e=>{console.error(e.stack.slice(0,680));process.exitCode=1});
