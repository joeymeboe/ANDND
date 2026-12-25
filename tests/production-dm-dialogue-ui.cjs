'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),path=require('node:path');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
    args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width:340,height:660}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push('external request')});
    page.setDefaultTimeout(10000);
    const press=id=>page.locator('#'+id).tap();
    const state=()=>page.evaluate(()=>AreaUI.vault.current.play);
    const ask=async text=>{await press('areaAsk');await page.locator('#areaText').fill(text);await press('sendDM');
      return (await state()).history.at(-1).line};
    await page.goto(pathToFileURL(path.resolve('ANDND-Play.html')).href);
    for(const id of ['beginQuest','pause','adventures','ferry'])await press(id);
    assert.match(await ask('What about the fog?'),/ferry waits/);
    assert.equal((await state()).history.at(-1).action.verb,'converse');
    assert.match(await ask('What do I have in my pockets?'),/empty/);
    assert.match(await ask('What about my invisible dragon?'),/don’t have/);
    const saved=await state();assert.equal(saved.tick,0);assert.equal(saved.pending,null);
    await page.setViewportSize({width:750,height:380});
    await page.reload();await page.waitForSelector('#areaAsk');assert.deepEqual(await state(),saved);
    await ask('I promise Tess a green ribbon.');await press('choice-1');
    assert.equal((await state()).memory.length,0);
    await ask('I would like to climb');assert.equal((await state()).pending.action.verb,'go');
    await press('choice-0');
    if(process.env.ANDND_VISIT_TEST==='1'){
      assert.match(await ask('Where am I?'),/^Bell loft\./);
      const firstVisit=await state();
      assert.equal(firstVisit.history.at(-1).action.version,2);
      await page.reload();await page.waitForSelector('#areaAsk');
      assert.deepEqual(await state(),firstVisit);
      assert.match(await ask('Look around'),/^Bell loft\./);
      console.log('PASS staged reader first arrival and repeated description on cold reload');
    }
    await ask('I climb down');await press('choice-0');
    assert.match(await ask('Where are we?'),/Back at Pier/);
    // Create a second disposable slot through the ordinary reader writer.
    await page.evaluate(()=>{
      const v=AreaUI.vault,{digest,...scene}=structuredClone(v.current.area);
      scene.people.push({id:'npc.may',at:scene.entry,name:'May',text:'A quiet visitor.'});
      v.commit(AreaStore.add(v.data,AreaStore.fresh(Area.read(Area.pack(scene)))));
    });
    await page.reload();await press('areaAsk');
    const mount=async()=>page.evaluate(()=>{
      const b=AreaUI.vault.current;
      if(document.querySelector('select[aria-label="Speaking to"]'))return 'native hook';
      DMNarrator.addressPicker(AreaPlay.view(b.area,b.play),document.getElementById('areaText'));
      return 'fixture hook';
    });
    const app=await mount(),field=page.locator('#areaText');
    const select=page.getByRole('combobox',{name:'Speaking to',exact:true});
    await field.fill('I promise to keep a bell.');await select.selectOption('May');
    assert.equal(await field.inputValue(),'@May, I promise to keep a bell.');
    assert(await field.evaluate(f=>document.activeElement===f));
    await page.evaluate(()=>window.briarBack());await press('areaAsk');await mount();
    assert.equal(await select.inputValue(),'May');
    await press('sendDM');assert.equal((await state()).pending.action.id,'npc.may');
    await press('choice-1');assert.equal((await state()).memory.length,0);
    await page.setViewportSize({width:340,height:660});
    await press('areaAsk');await mount();
    await field.fill('I promise to bring a bell.');await select.selectOption('May');await select.selectOption('Tess');
    await press('sendDM');await press('choice-0');
    assert.equal((await state()).memory.length,1);
    assert.doesNotMatch(await ask('@May, What did I promise?'),/bring a bell/);
    assert.match(await ask('@Tess, What did I promise?'),/bring a bell/);
    console.log('PASS',app,'two recipients, Back retains draft, cancel creates no memory, changed selection and witness recall');
    assert.deepEqual(errors,[]);
    console.log('PASS responsive free text on 340x660, cold landscape return, unknown, cancelled promise, confirmed round trip, no network');
  }finally{await browser.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
