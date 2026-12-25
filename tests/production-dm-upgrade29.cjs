// One isolated, synthetic profile across three already signed browser payloads.
// All document requests are fulfilled from pinned APKs in memory. No server,
// real folder, provider, Android device or existing browser profile.
'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const pins=require('./production-dm-releases.cjs');
const signed=require('./pinned-android-html.cjs');
const url='https://appassets.androidplatform.net/ANDND-Play.html';
const versions=['0.27','0.28','0.29'];
const documents=Object.fromEntries(versions.map(v=>[v,signed(v)]));
const fake='2d30'.repeat(8),draft='Head up to the lookout',heard='I promise Tess to bring the blue crocus.';
const pending='I promise Tess to mend the orange sail.';
let stage='launch';
async function run(){
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
    args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
  try{
    const ctx=await browser.newContext({isMobile:true,hasTouch:true,offline:true,serviceWorkers:'block',
      viewport:{width:360,height:740}});
    let version=versions[0],page;
    const errors=[],requests=[],loaded=[];
    await ctx.route('**/*',async route=>{
      const req=route.request();
      if(req.url()===url&&req.isNavigationRequest()){
        loaded.push(version);return route.fulfill({status:200,contentType:'text/html',body:documents[version]});
      }
      errors.push('external');await route.abort();
    });
    await ctx.exposeFunction('audit',kind=>requests.push([version,kind]));
    await ctx.addInitScript(code=>{
      window.DMFolder={
        ready:()=>true,forget:()=>{},
        choose:()=>{setTimeout(()=>window.dmFolderPicked('ok'),1);return true},
        read:()=>{window.audit('wait').then(()=>window.waiting=true);return true},
        write:(id,wire)=>{
          (async()=>{
            const data=await DMLink.open(await DMLink.pairing(code),'ask',wire);
            const expected=data.kind==='review'&&data.version===2&&data.mode==='story'&&
              Object.keys(data).sort().join(',')==='fingerprint,id,kind,mode,operation,session,version';
            await window.audit(expected?'review':'unexpected');
            window.dmFolderDone(id,'ok','');
          })().catch(()=>window.audit('invalid'));
          return true;
        }
      };
    },fake);
    async function launch(next){
      version=next;
      page=await ctx.newPage();page.setDefaultTimeout(10000);
      page.on('pageerror',()=>errors.push('script'));
      page.on('console',m=>{if([fake,draft,heard,pending].some(x=>m.text().includes(x)))errors.push('disclosure')});
      await page.goto(url);
      assert.equal(page.url(),url);
      assert.equal(await page.evaluate(v=>document.documentElement.outerHTML.includes('ANDND · '+v),version),true);
    }
    const control=id=>page.locator('#'+id);
    const tap=id=>control(id).tap();
    const screen=name=>page.waitForFunction(v=>AreaUI.screen===v,name);
    const talk=async text=>{
      await tap('areaAsk');await control('areaText').fill(text);await tap('sendDM');await screen('read');
    };
    const fresh=async()=>{await tap('areaMenu');await tap('areaNew');await tap('areaFresh');await screen('read')};
    const snapshots=()=>page.evaluate(()=>AreaUI.vault.data.slots.map(slot=>Area.hash(Area.canonical(slot))));
    const verifyPairReset=async()=>{
      assert(await page.evaluate(code=>{
        const data=[sessionStorage,localStorage].map(x=>JSON.stringify(x)).join(' ');
        return !data.includes(code)&&!data.includes('one-paid-request');
      },fake));
      assert.equal(await control('areaText').inputValue(),draft);
      await tap('desktopDM');
      await heading('Link desktop');
      assert.equal(await dialog().locator('input').inputValue(),'');
    };
    const dialog=()=>page.locator('dialog.dm-connect');
    const heading=title=>dialog().getByRole('heading',{name:title,exact:true}).waitFor();
    const button=name=>dialog().getByRole('button',{name,exact:true});
    const select=async index=>{await tap('areaMenu');await tap('areaHome');await tap('resume-'+index);await screen('read')};
    const play=()=>page.evaluate(()=>AreaUI.vault.current.play);

    stage='earlier writer';
    await launch('0.27');
    await tap('beginQuest');await tap('pause');await tap('adventures');await tap('ferry');await screen('read');
    const base=await page.evaluate(()=>AreaUI.vault.data.slots.length-1);
    await control('areaRoot').getByRole('button',{name:'Take brass token',exact:true}).tap();
    await fresh();await talk(heard);await tap('choice-0');
    assert.equal((await play()).memory.filter(m=>m.text===heard).length,1);
    await fresh();await talk(pending);
    assert.equal((await play()).pending.action.text,pending);
    const prior=await play();
    const oracle=await page.evaluate(async()=>{
      const slot=AreaUI.vault.current,{area,play}=slot;
      const after=AreaPlay.step(area,play,AreaPlay.request(area,play,{verb:'confirm'}));
      const open=await AreaStore.backup(slot);
      const encrypted=await AreaStore.backup(slot,'disposable local example');
      return {after,open,encrypted};
    });
    await fresh();await tap('areaAsk');await control('areaText').fill(draft);
    await page.waitForFunction(t=>AreaUI.vault.current.draft===t,draft);
    const baseline=await snapshots();assert.equal(baseline.length,base+4);
    await page.close();

    stage='interrupted review';
    await launch('0.28');await screen('ask');
    assert.deepEqual(await snapshots(),baseline);
    await verifyPairReset();
    await dialog().locator('input').fill(fake);await button('Choose shared folder').tap();
    await heading('Checking desktop');
    assert.equal(await button('Ask OpenAI once').count(),0);
    await page.waitForFunction(()=>window.waiting===true);
    assert.deepEqual(requests,[['0.28','review'],['0.28','wait']]);
    assert.deepEqual(await snapshots(),baseline);
    await page.close();

    stage='latest writer';
    await launch('0.29');await screen('ask');
    assert.deepEqual(await snapshots(),baseline);
    await verifyPairReset();await button('Back').tap();await tap('areaBack');
    await select(base+2);
    assert.deepEqual(await play(),prior);
    stage='backup comparison';
    const found=await page.evaluate(async({open,encrypted})=>{
      const s=AreaUI.vault.current;
      const same=async(text,pass)=>{
        const b=await AreaStore.restore(text,pass,[s.area]);
        return Area.canonical(b)===Area.canonical(s);
      };
      let refusals=0;
      const edited=JSON.parse(open);edited.checksum='0'.repeat(64);
      for(const args of [[open,undefined,[]],[encrypted,'disposable local example',[]],
        [JSON.stringify(edited),undefined,[s.area]],[encrypted,'incorrect fixture',[s.area]]]){
        try{await AreaStore.restore(...args)}catch{refusals++}
      }
      return [await same(open),await same(encrypted,'disposable local example'),refusals];
    },oracle);
    assert.deepEqual(found,[true,true,4]);assert.deepEqual(await snapshots(),baseline);
    stage='cold confirmation';
    await tap('choice-0');await page.reload();await screen('read');
    const committed=await play();assert.deepEqual(committed,oracle.after);
    assert.equal(committed.revision,prior.revision+1);
    assert.equal(committed.memory.filter(m=>m.text===pending).length,1);
    const after=await snapshots();
    assert.deepEqual(after.filter((_,i)=>i!==base+2),baseline.filter((_,i)=>i!==base+2));
    assert.notEqual(after[base+2],baseline[base+2]);
    await select(base+1);
    assert.equal((await play()).memory.filter(m=>m.text===heard).length,1);
    assert.deepEqual(await snapshots(),after);
    assert.deepEqual(errors,[]);assert.deepEqual(requests,[['0.28','review'],['0.28','wait']]);
    assert.deepEqual(loaded,['0.27','0.28','0.29','0.29']);
    for(const v of versions)console.log('PASS',v,'APK',pins[v][0],'HTML',pins[v][1]);
    console.log('PASS typing interruption, then one held review. Four synthetic slots unchanged across both upgrades. Fresh link required, no stored code, replay, consent or paid operation.');
    console.log('PASS one prior acknowledged promise, distinct pending promise, unrelated inventory and active draft. Confirm once on 0.29, reload and match entire 0.27 predicted state.');
    console.log('PASS both earlier backup formats reopened without changing the slot. Missing content twice, changed checksum and wrong fixture password rejected.');
    console.log('LIMIT isolated offline Chromium at 360x740. No Android install, physical exchange, key access or provider requests.');
  }finally{await browser.close()}
}
run().catch(e=>{
  if(stage==="launch")console.error(String(e.message).split("\n").filter(l=>l.includes("FATAL")||l.includes("ERROR")||l.includes("denied")).slice(0,4));console.error('Signed upgrade stopped',stage,e.name,String(e.stack).match(/upgrade29\.cjs:\d+/g));
  process.exitCode=1;
});
