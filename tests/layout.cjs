const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('url');
(async()=>{
const b=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
const page=await b.newPage({viewport:{width:412,height:820},offline:true,hasTouch:true,isMobile:true});
const errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.log('ERROR',e)});page.on('console',c=>console.log(c.text().slice(0,200)));
page.on('request',r=>{if(!/^(file|data):/.test(r.url()))errors.push('external request')});
await page.goto(pathToFileURL(path.resolve('ANDND-Play.html')).href);
page.setDefaultTimeout(6000);
const shot=async name=>{await page.waitForTimeout(200);await page.screenshot({path:'draft/'+name+'.png'});};
const go=async selector=>{await page.locator(selector).tap(); await page.waitForTimeout(100)};
const state=async()=>await page.evaluate(()=>({x:hero.x,y:hero.y,cam:[cam.angle,cam.pitch,cam.zoom],story,paused,mode,editing:Layout.isOpen(),saved:JSON.parse(localStorage.getItem('briarwick.hud.v1'))}));
const rect=async selector=>await page.locator(selector).boundingBox();
const hit=async selector=>await page.evaluate(sel=>{const rect=document.querySelector(sel).getBoundingClientRect();return document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)?.outerHTML.slice(0,150)},selector);
const wait=async condition=>page.waitForFunction(condition);
const wide=async()=>{await page.setViewportSize({width:864,height:352}); await page.waitForTimeout(220)};
const tall=async()=>{await page.setViewportSize({width:412,height:820}); await page.waitForTimeout(220)};
const session=await page.context().newCDPSession(page);
async function gesture(steps){
  for(let i=0;i<steps.length;i++){
    const points=steps[i];
    await session.send('Input.dispatchTouchEvent',{type:i===0?'touchStart':points.length?'touchMove':'touchEnd',touchPoints:points.map(([x,y],id)=>({x,y,id}))});
    await page.waitForTimeout(125);
  }
}
async function drag(id,to){
  const {x,y,width,height}=await rect(id);
  await gesture([[[x+width/2,y+height/2]],[to],[]]);
}
async function pinch(){
  await gesture([[[170,365],[242,365]],[[147,365],[265,365]],[[127,365],[285,365]],[]]);
}
const open=async()=>{await go('#pause');await go('#edit');};
await wait('document.getElementById("opening").hidden');
let original=await state();
await pinch(); console.log("pinched",await state());assert.equal((await state()).cam[2],1.78);
await open();
await drag('#stick',[255,535]);
await page.locator('input[name=scale]').fill('135');
await page.locator('input[name=opacity]').fill('65');
const portrait=await rect('#stick');
await shot('full-p');
await pinch();assert.deepEqual((await state()).cam,[...original.cam.slice(0,2),1.78]);
await wide();await go('[data-action=flip]');await drag('#stick',[241,217]);
await page.locator('input[name=scale]').fill('115');
await page.locator('input[name=opacity]').fill('70');
const landscape=await rect('#stick');
await shot('full-l');await go('[data-action=save]');console.log('saved',await state(),portrait,landscape);
await page.reload();await wait('document.getElementById("opening").hidden');
assert.deepEqual(await rect('#stick'),landscape);
await tall();assert.deepEqual(await rect('#stick'),portrait);
assert.equal((await state()).cam[2],1.78);
await drag('#stick',[255,470]);console.log('joystick movement after reload',await state());assert((await state()).y>original.y);
await open();await go('[data-action=reset]');await page.evaluate(()=>window.briarBack());
assert.deepEqual(await rect('#stick'),portrait);
await open();await drag('#journal',[371,40]);await go('[data-action=save]');
await shot('full-pause');assert((await hit('#pause')).includes('id="pause"'));
await page.keyboard.press('Escape');await go('#battle');
await open();await go('[data-action=flip]');await drag('#center',[216,714]);await go('[data-action=save]');
await shot('full-battle');assert((await hit('#center')).includes('id="center"'));
console.log('battle onLayoutExit',await page.locator('#toast').textContent());
assert.deepEqual(errors,[]);console.log('Done');
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
