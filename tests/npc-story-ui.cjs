// The browser opens a new offline context. Restore a public checkpoint produced
// by the actual board, then drive the decision through the normal reader.
'use strict';
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {AreaStore}=require('../campaign/game-runtime.cjs');
const {journey}=require('../campaign/autoplay-linked.cjs');
const file=path.resolve(process.env.DM_HTML||'ANDND-Play.html');
const digest=()=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');

async function reader(browser,width,height,backup,pass){
  const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,offline:true});
  try{
    const problems=[];
    p.on('pageerror',error=>problems.push(error.message));
    p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))problems.push('nonlocal request')});
    p.setDefaultTimeout(10000);
    const root=p.locator('#areaRoot');
    const tap=id=>p.locator('#'+id).tap();
    const choose=name=>root.getByRole('button',{name,exact:true}).tap();
    const cold=async()=>{await p.reload();await p.waitForFunction(()=>AreaUI.screen==='read')};
    const state=()=>p.evaluate(()=>AreaUI.vault.current.play);
    const say=async text=>{
      await tap('areaAsk');
      await p.locator('#areaText').fill(text);
      await tap('sendDM');
    };
    const fit=async()=>{
      const overflow=await root.evaluate(r=>[...r.querySelectorAll('.ar-page button')].filter(e=>{
        const rect=e.getBoundingClientRect();
        return rect.width&&(rect.x<-.5||rect.right>innerWidth+.5||rect.height<43);
      }).map(e=>e.id));
      assert.deepEqual(overflow,[]);
    };
    await p.goto(pathToFileURL(file).href);
    await tap('beginQuest');await tap('pause');await tap('adventures');
    await root.getByRole('button',{name:/The Floodgate/i}).first().tap();
    await p.waitForFunction(()=>AreaUI.screen==='read');
    assert.match(await root.innerText(),/Talk to Ivo or enter the lockhouse/);
    assert.doesNotMatch(await root.ariaSnapshot(),/cottage|spillway|keep your word/);
    await choose('Talk to Ivo');await fit();
    assert.match(await root.innerText(),/brass crank/);
    await say('What should I do next?');
    assert.match((await state()).history.at(-1).line,/winch loft/);
    await say('I promise Ivo I will return.');
    await cold();
    assert.equal((await state()).pending.action.verb,'say');
    await tap('choice-0');await choose('Talk to Ivo');
    assert.match(await root.innerText(),/hold the plank/);
    await tap('actor-ally');
    assert.doesNotMatch(await root.ariaSnapshot(),/I promise|hold the plank/);
    await tap('areaMenu');await tap('areaHome');
    const picker=p.waitForEvent('filechooser');
    await tap('areaRestore');
    await (await picker).setFiles({name:'public-checkpoint.json',mimeType:'application/json',buffer:Buffer.from(backup)});
    await p.locator('#areaPass').fill(pass);
    await tap('areaCrypt');
    await p.waitForFunction(()=>AreaUI.screen==='read'&&AreaUI.vault.current.play.cleared);
    await fit();
    await choose('Talk to Ivo');
    assert.match(await root.innerText(),/The crank fits/);
    await choose('Save the market, flood the orchard');
    await tap('choice-1');
    assert.equal((await state()).ending,null);
    await choose('Spare both, flood Ivo’s cottage');
    await cold();await fit();
    assert.equal((await state()).pending.action.id,'spillway');
    await tap('choice-0');
    assert.equal((await state()).ending,'spillway');
    assert.match(await root.innerText(),/kitchen chair/);
    await choose('Talk to Ivo');
    assert.match(await root.innerText(),/father thirty years/);
    await say('I promise Ivo I will return.');
    assert.equal((await state()).pending.action.verb,'say');
    assert(await p.locator('#choice-0').isVisible());
    assert(await p.locator('#choice-1').isVisible());
    await tap('choice-1');
    assert.equal((await state()).pending,null);
    await cold();
    assert.equal((await state()).ending,'spillway');
    assert.deepEqual(problems,[]);
    console.log('PASS '+width+'×'+height+' offline reader · brief, DM hint, private promise, restored journey, decision, aftermath and post-ending Confirm/Cancel');
  }finally{await p.close()}
}
(async()=>{
  const before=digest(),pass='test-only-public-save';
  let slot;
  journey(9,{ending:'spillway',observe(current,action){if(action.kind==='return')slot=current}});
  assert(slot.play.cleared&&slot.play.ending===null);
  const backup=await AreaStore.backup(slot,pass);
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
    args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    for(const [w,h] of [[320,568],[844,390]])await reader(browser,w,h,backup,pass);
    assert.equal(digest(),before);
    console.log('PASS tested game SHA-256 '+before);
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
