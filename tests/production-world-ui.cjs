// Offline touch preview. Browser storage is disposable and entirely synthetic.
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const url=pathToFileURL(path.resolve(__dirname,'../campaign/production-world.html')).href;
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--no-sandbox','--disable-background-networking']});
  try{
    const page=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width:390,height:844}});
    const errors=[],network=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(!r.url().startsWith('file:'))network.push('external');});
    page.setDefaultTimeout(2800);
    const by=id=>page.locator('#'+id);
    const tap=id=>by(id).tap();
    const choice=id=>page.locator('[data-choice="'+id+'"]');
    async function act(...ids){
      for(const id of ids){
        if(['swap','lead','part','join','wait','season'].includes(id))await page.locator('#camp summary').tap();
        const old=await by('actions').elementHandle();
        const previous=await choice(id).elementHandle();
        await choice(id).tap();
        await page.waitForFunction(el=>!el.isConnected,previous);
        assert.ok(await old.evaluate(el=>el.isConnected));
      }
    }
    const clean=async()=>{
      assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
      assert.doesNotMatch(await page.locator('body').innerText(),/NEVER_RELEASE_MARKER/);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    };
    async function speakers(){
      const people=page.getByRole('combobox',{name:'Speak with'});
      const ask=async question=>{await by('line').fill(question);await tap('ask');return by('voice').innerText();};
      const q='Where is the lantern?';
      await people.selectOption('mira');
      assert.match(await ask(q),/^Mira .*north light/i);
      await people.selectOption('ison');
      const other=await ask(q);
      assert.match(other,/^Ison /);assert.doesNotMatch(other,/north light/i);
      assert.match(await ask('Do the moths follow a silver tide?'),/^Ison .*can’t tell/);
      const note='I promise to bring a wooden bell.';
      const saved=await page.evaluate(()=>JSON.stringify(localStorage));
      await by('line').fill(note);await tap('tell');
      const dialog=page.getByRole('dialog',{name:'Private remark to Ison'});
      await dialog.waitFor();
      assert.equal(await page.evaluate(()=>document.activeElement.id),'back');
      await tap('back');
      assert.equal(await page.evaluate(()=>document.activeElement.id),'line');
      assert.equal(await by('line').inputValue(),note);
      await tap('tell');await tap('discard');
      assert.equal(await by('line').inputValue(),'');
      assert.equal(await page.evaluate(()=>JSON.stringify(localStorage)),saved);
      assert.doesNotMatch(await ask('What did I say?'),/wooden bell/i);
      await people.selectOption('mira');
      assert.doesNotMatch(await ask('What did I say?'),/wooden bell/i);
      assert.doesNotMatch(await page.locator('body').ariaSnapshot(),/wooden bell|NEVER_RELEASE_MARKER/);
      await clean();
    }
    await page.goto(url);
    await clean();
    if(process.env.WORLD_PREVIEW_SHOT==='1')
      await page.screenshot({path:path.resolve(__dirname,'../evidence/production/12/lantern.png')});
    await speakers();
    await by('line').fill('The orchard is in bloom.');
    await tap('tell');await tap('share');await by('voice').getByText(/between you/).waitFor();
    await page.reload();await by('line').fill('What did I say?');await tap('ask');
    assert.match(await by('voice').innerText(),/orchard/);
    await act('swap');
    await by('line').fill('What did I say?');await tap('ask');
    assert.doesNotMatch(await by('voice').innerText(),/orchard/);
    await act('lead','ask','promise');
    const armed=await by('voice').innerText();
    assert.match(armed,/Confirm.*Promise to help Mira/);
    await page.reload();
    await act('cancel');
    await page.locator('#topics summary').tap();
    const suggestions=await by('ideas').getByRole('button').allTextContents();
    assert.equal(suggestions.length,3);assert.equal(new Set(suggestions).size,3);
    await by('ideas').getByRole('button',{name:'Promise to help Mira'}).tap();
    await choice('confirm').waitFor();
    assert.equal(await by('voice').innerText(),armed);
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.choice),'cancel');
    await act('confirm');
    await by('line').fill('What did I promise?');await tap('ask');
    assert.match(await by('voice').innerText(),/relight/);
    await clean();
    await act('out','up','salvage','confirm','down','back','install','confirm','ring');
    await page.reload();await act('confirm');
    await page.reload();await clean();
    assert.match(await by('voice').innerText(),/beam guides/);
    assert.equal(await page.locator('[data-choice]').count(),0);
    await tap('journal');assert.match(await by('gear').innerText(),/3 coins/);
    assert.equal(await by('notes').getByText('The lantern is shining again.').count(),1);
    await by('slot').selectOption('2');
    await page.setViewportSize({width:844,height:390});
    await speakers();
    await page.setViewportSize({width:320,height:660});
    await clean();
    await act('ask','promise','confirm','out','discover','confirm','up','negotiate','confirm');
    assert.match(await by('voice').innerText(),/grants a loan/);
    await act('salvage','confirm','down','back','pilot','confirm','borrow','confirm','ring','confirm');
    await clean();
    assert.match(await by('voice').innerText(),/Both the lantern/);
    await tap('journal');assert.match(await by('gear').innerText(),/5 coins/);
    await by('slot').selectOption('1');
    assert.match(await by('voice').innerText(),/beam guides/);
    await clean();
    console.log('PASS public browser · offline local question, private remark, speaker switch, promise, cancellation and four reloads');
    console.log('PASS two touch journeys · 390 × 844 and 320 × 660 · direct and negotiated outcomes · separate slots, zero external requests');
    console.log('PASS 390 × 844 and 844 × 390 · two speakers, same question, unexpected follow-up, no overheard or saved discarded remark');
    console.log('PASS focus · private review → Back → input, discard and explicit reply confirmation, 3 suggestions, same armed promise, Cancel focused');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
