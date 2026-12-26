// For the dedicated test-only APK made by house41-android.sh. No phone or live host.
// const d = await open({width:320,reset:true}); // only clear on a new disposable journey
// await d.page.exposeBinding(...); await d.page.addInitScript(...); await d.page.reload();
// await d.tap(selector); await d.touch(x,y); await d.back(); await d.close();
// For a cold restart use close(), then open() without reset and reinstall the JS test bridge.
'use strict';
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process'), {createHash}=require('node:crypto');
const {setTimeout:delay}=require('node:timers/promises');
const {chromium}=require('playwright');
const isolated=process.env.ANDND_NATIVE_54;
if(isolated)assert(/^\/tmp\/andnd-native54-[a-zA-Z0-9]{6}$/.test(isolated)&&fs.realpathSync(isolated)===isolated&&fs.statSync(isolated).uid===process.getuid());
const root=path.resolve(__dirname,'..'), dir=isolated||path.join(root,'private/death-house-playthrough/r1/1.3/android');
const [pkg,name,serial,server]=isolated?['io.joey.andndtest.audit54','ANDND_AUDIT54','emulator-5684','5184']:['io.joey.andndtest.house41','ANDND_TEST_HOUSE41','emulator-5614','5141'];
const url='https://appassets.androidplatform.net/ANDND-Play.html';
const hash=b=>createHash('sha256').update(b).digest('hex');
const adb=(...args)=>execFileSync(path.join(root,'private/phone/sdk/platform-tools/adb'),['-P',server,'-s',serial,...args],{
  timeout:15000,maxBuffer:16*1024*1024,
  env:{...process.env,HOME:isolated?process.env.HOME:path.join(dir,'home'),ANDROID_USER_HOME:isolated?process.env.ANDROID_USER_HOME:path.join(dir,'home/.android'),
    ADB_MDNS:'0',ADB_MDNS_AUTO_CONNECT:'0',ADB_LOCAL_TRANSPORT_MAX_PORT:'1'}
});
const shell=(...args)=>adb('shell',...args).toString().trim();
function guard(){
  assert.equal(adb('emu','avd','name').toString().split(/\r?\n/)[0],name);
  assert.equal(shell('getprop','ro.kernel.qemu'),'1');
  assert.equal(shell('getprop','ro.build.version.sdk'),'35');
  assert.equal(shell('settings','get','global','airplane_mode_on'),'1');
  const apk=shell('pm','path',pkg).replace(/^package:/,'');
  assert.match(apk,/^\/data\/app\/[a-zA-Z0-9=_.~\/-]+\/base\.apk$/);
  const digest=hash(fs.readFileSync(path.join(dir,'fixture.apk')));
  assert.equal(hash(adb('exec-out','cat',apk)),digest);
  return digest;
}
async function open({width=390,reset=false}={}){
  assert([320,390].includes(width));
  const digest=guard();
  shell('am','force-stop',pkg);
  if(reset)assert.equal(shell('pm','clear',pkg),'Success');
  shell('wm','density','320');
  shell('wm','size',width===320?'640x1136':'780x1688');
  shell('input','keyevent','KEYCODE_WAKEUP');
  shell('wm','dismiss-keyguard');
  const launch=shell('am','start','-W','-n',pkg+'/.MainActivity');
  const pid=shell('pidof',pkg);
  assert.match(pid,/^\d+$/);
  const port=adb('forward','tcp:0','localabstract:webview_devtools_remote_'+pid).toString().trim();
  assert.match(port,/^\d+$/);
  let browser;
  const close=async()=>{
    try{await browser?.close()}finally{adb('forward','--remove','tcp:'+port)}
  };
  try{
    const endpoint='127.0.0.1:'+port;
    for(let n=0;n<100;n++){
      try{
        const response=await fetch('http://'+endpoint+'/json/list',{redirect:'error',signal:AbortSignal.timeout(500)});
        if((await response.json()).some(x=>x.url===url))break;
      }catch{}
      await delay(100);
    }
    browser=await chromium.connectOverCDP('ws://'+endpoint+'/devtools/browser',{noDefaults:true,timeout:10000});
    const context=browser.contexts()[0],page=context.pages().find(p=>p.url()===url);
    assert(page,'Missing test WebView');
    page.setDefaultTimeout(12000);
    if(isolated)await page.waitForFunction(()=>typeof DMConnect!=='undefined');else await page.waitForSelector('#areaSettings');
    const cdp=await context.newCDPSession(page);
    const touch=async(x,y)=>{
      assert(Number.isFinite(x)&&Number.isFinite(y)&&x>=0&&x<width&&y>=0);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    };
    const tap=async target=>{
      const loc=typeof target==='string'?page.locator(target):target;
      await loc.scrollIntoViewIfNeeded();
      const pt=await loc.evaluate(el=>{
        const b=el.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;
        if(!el.matches(':disabled')&&el.contains(el.getRootNode().elementFromPoint(x,y)))return {x,y};
      });
      assert(pt,'Expected an enabled, uncovered tap target');
      await touch(pt.x,pt.y);
    };
    const back=async()=>shell('input','keyevent','KEYCODE_BACK');
    const screenshot=async()=>adb('exec-out','screencap','-p');
    const env=await page.evaluate(()=>({width:innerWidth,height:innerHeight,dpr:devicePixelRatio,webview:navigator.userAgent.match(/Chrome\/([\d.]+)/)?.[1],zero:typeof window.ZeroLink}));
    assert.equal(env.width,width);
    assert.equal(env.zero,'undefined');
    // Use the same larger-text preference as a player, even across a cold reset.
    const large=width===320;
    if(!isolated&&await page.locator('#areaRoot.ar-large').count()!==Number(large)){
      await tap('#areaSettings');
      await tap('#toggle-large');
      await page.waitForSelector('#toggle-large[aria-pressed="'+large+'"]');
      await back();
      await page.waitForSelector('#areaSettings');
    }
    return {page,cdp,touch,tap,back,screenshot,close,env:{...env,large,apk:digest},launch};
  }catch(e){await close();throw e}
}
module.exports={open};

async function sample(width){
  const d=await open({width,reset:true});
  const {page,env}=d;
  const rows=[];
  try{
    let ready=0;
    await page.exposeBinding('fixtureReady',()=>{ready++});
    await page.addInitScript(()=>{
      if(document.readyState!=='loading')throw Error('Expected early bridge');
      window.ZeroLink={ready(){window.fixtureReady();return false}};
      window.observedTaps=[];
      document.addEventListener('click',e=>window.observedTaps.push([e.target.closest('button')?.id,e.isTrusted]),true);
    });
    await page.reload({waitUntil:'load'});
    await page.waitForSelector('#areaSettings');
    assert(ready>0,'Test bridge was not active during start');
    const frame=async sel=>{
      await page.waitForFunction(sel=>{
        const el=document.querySelector(sel);
        if(!el||el.disabled)return false;
        const b=el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2));
      },sel);
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    };
    await frame('#areaSettings');
    const capture=async suffix=>{
      const filename='sample-'+width+'-'+suffix+'.png';
      const png=await d.screenshot();
      fs.writeFileSync(path.join(dir,filename),png,{mode:0o600});
      return {filename,sha256:hash(png)};
    };
    const original=await capture('before');
    let previous=original;
    const summary=()=>page.evaluate(()=>[document.querySelector('h1').innerText,[...document.querySelectorAll('button')].map(e=>[e.id,e.disabled]),document.querySelector('#areaRoot').className]);
    const start=await summary();
    for(const [input,act,dest] of [['tap',()=>d.tap('#areaSettings'),'#toggle-large'],['Back',d.back,'#areaSettings']]){
      const t=performance.now();
      await act();
      await page.waitForSelector(dest,{state:'visible'});
      const visibleMs=Math.round(performance.now()-t);
      await frame(dest);
      const actionableMs=Math.round(performance.now()-t);
      const result=await summary();
      assert.deepEqual(await page.evaluate(()=>window.observedTaps),[['areaSettings',true]]);
      assert.equal(await page.locator('#areaRoot.ar-large').count(),Number(width===320));
      if(input==='Back')assert.deepEqual(result,start);
      else assert.equal(await page.locator('#toggle-large').getAttribute('aria-pressed'),String(width===320));
      const image=await capture(input);
      if(input==='Back')assert.equal(image.sha256,original.sha256,'Back changed the home frame');
      else assert.notEqual(image.sha256,original.sha256,'Missing Settings frame');
      rows.push({v:1,route:'sample',checkpoint:'s'+width+'-'+input,input,actor:'tester',...env,visibleMs,actionableMs,retries:0,result:'pass',
        before:previous.filename,screenshot:image.filename,sha256:image.sha256,comparison:hash(JSON.stringify(result))});
      previous=image;
    }
    console.log(JSON.stringify({width,height:env.height,webview:env.webview,large:env.large,visibleMs:rows.map(r=>r.visibleMs),actionableMs:rows.map(r=>r.actionableMs)}));
    return rows;
  }finally{await d.close()}
}
if(require.main===module)(async()=>{
  const rows=[];
  for(const width of [320,390])rows.push(...await sample(width));
  fs.writeFileSync(path.join(dir,'sample.jsonl'),rows.map(x=>JSON.stringify(x)+'\n').join(''),{mode:0o600});
})().catch(e=>{console.error(e);process.exitCode=1});
