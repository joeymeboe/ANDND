// Local public dialogue through the production-world touch preview. No remote
// selector. The network is disabled even if the document policy changes.
'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking']});
  try{
    const p=await browser.newPage({isMobile:true,hasTouch:true,offline:true,viewport:{width:360,height:740}});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(!r.url().startsWith('file:'))errors.push('outside')});
    p.setDefaultTimeout(4000);
    const el=id=>p.locator('#'+id),tap=id=>el(id).tap();
    const ask=async q=>{await el('line').fill(q);await tap('ask')};
    const rows=()=>p.evaluate(()=>JSON.parse(JSON.parse(localStorage.getItem('andnd.lantern.preview.v1.1.answers')).text).rows);
    const result=async re=>{await el('voice').getByText(re).waitFor();return el('voice').innerText()};
    const choices=()=>el('actions').getByRole('button').allTextContents();
    await p.goto(pathToFileURL(path.resolve(__dirname,'../campaign/production-world.html')).href);
    const before=await choices();
    const q='Where is the missing lens?';
    await ask(q);const a=await result(/Of course.*north light/);
    await p.locator('#topics summary').tap();await el('vary').check();
    await ask(q);const b=await result(/glad you asked.*north light/);
    assert.notEqual(a,b);
    assert.deepEqual((await rows()).map(r=>r.reply.mode),['local','assisted']);
    await ask('Where is the painted dragon?');await result(/can’t tell/);
    const prior=(await rows()).length;
    // Switch while the offline style substitute is still deciding.
    await el('line').fill(q);
    await p.evaluate(()=>{
      document.querySelector('#ask').click();
      const s=document.querySelector('#who');s.value='ison';s.dispatchEvent(new Event('change'));
    });
    await p.waitForTimeout(310);assert.equal((await rows()).length,prior);
    assert.doesNotMatch(await el('voice').innerText(),/north light/);
    await ask(q);await result(/^Ison .*can’t tell/);
    await el('who').selectOption('mira');await p.locator('#topics summary').tap();await el('vary').uncheck();
    await ask('What about the lantern?');await result(/north light/);
    assert.deepEqual(await choices(),before);
    const saved=await rows();
    assert.equal(saved.at(-1).reply.mode,'local');
    await p.reload();await tap('journal');await p.locator('#talk-log summary').tap();
    const lines=await el('answers').getByRole('listitem').allTextContents();
    assert.equal(lines.length,5);assert(lines.some(x=>x.endsWith(b)));
    assert.deepEqual(await rows(),saved);await tap('close');
    await p.locator('[data-choice=ask]').tap();await p.locator('[data-choice=promise]').tap();
    await p.locator('[data-choice=cancel]').tap();await ask('What did I promise?');await result(/can’t tell/);
    await p.locator('#camp summary').tap();await p.locator('[data-choice=swap]').tap();
    await tap('journal');assert.equal(await el('answers').getByRole('listitem').count(),0);
    assert.doesNotMatch(await p.locator('body').ariaSnapshot(),/NEVER_RELEASE|painted dragon/);
    const original=await p.evaluate(()=>{
      const name='andnd.lantern.preview.v1.1.answers',old=localStorage.getItem(name);
      const doc=JSON.parse(JSON.parse(old).text);
      doc.rows[0].audience.push('ally');
      doc.rows[0].reply.line='UNAUTHORIZED DIALOGUE';
      const text=Area.canonical(doc);
      localStorage.setItem(name,JSON.stringify({head:Area.hash(text),text}));
      return old;
    });
    await p.reload();
    await el('status').getByText(/could not be restored/).waitFor();
    await tap('journal');
    assert.equal(await el('answers').getByRole('listitem').count(),0);
    assert.doesNotMatch(await p.locator('body').ariaSnapshot(),/UNAUTHORIZED DIALOGUE|NEVER_RELEASE/);
    assert.equal((await rows())[0].reply.line,'UNAUTHORIZED DIALOGUE');
    await p.evaluate(saved=>localStorage.setItem('andnd.lantern.preview.v1.1.answers',saved),original);
    await p.reload();
    assert.deepEqual(await rows(),JSON.parse(JSON.parse(original).text).rows);
    await tap('journal');assert.equal(await el('answers').getByRole('listitem').count(),0);
    await tap('close');
    await ask('What should I do next?');await result(/Journal · You have no active quest/);
    assert.equal((await rows()).at(-1).reply.mode,'local');
    await p.locator('#camp summary').tap();await p.locator('[data-choice=lead]').tap();
    await p.locator('[data-choice=promise]').tap();await p.locator('[data-choice=confirm]').tap();
    await ask('What are my goals?');await result(/Journal · Recover the lens/);
    await p.setViewportSize({width:740,height:360});
    await p.reload();await tap('journal');
    assert.match(await el('objectives').innerText(),/Recover the lens/);
    await p.locator('#talk-log summary').tap();
    assert.match(await el('answers').innerText(),/Journal · Recover the lens/);
    assert.doesNotMatch(await el('answers').innerText(),/no active quest/);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    console.log('PASS current objectives, leader-specific answers, active goal after reload and landscape journal.');
    console.log('PASS altered audience rejected before first render. Original journal reopened with correct traveler isolation.');
    assert.deepEqual(errors,[]);
    console.log('PASS 360×740 offline conversation, 2 styles, 1 grounded claim, 2 speakers, unknown and interrupted reply, 5 restored entries, unchanged options, cancelled action and actor isolation. Zero network.');
  }finally{await browser.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
