// 7.6. Exercise the assembled client and paired reader on a disposable yard.
// Only the target and its public observation are synthetic.
'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {assemble}=require('../game/build.cjs');
const {Characters:C}=require('../campaign/game-runtime.cjs');
const E=require('../campaign/dm-house-events43.cjs');
const {paired,play,sha}=require('./spell-pilot.cjs');
const assert=require('node:assert/strict');
const output=path.join(__dirname,'../evidence/production/spells/7.6/r3');
const record=process.argv.includes('--screens');
const source=fs.readFileSync(require.resolve('./spell-pilot.cjs'),'utf8');
const ui=fs.readFileSync(require.resolve('../game/session-ui.js'),'utf8');
const client=assemble();
assert.equal(client.split(ui).length,2);
const k=C.house43.creator;
function druid(name){
  const d=k.defaults('druid');
  d.picks['class-cantrips']=['guidance','resistance'];
  d.picks['class-prepared'][0]='detect-magic';
  return k.adjust({...d,name});
}
const subjects={
  targets:(_s,_actor,id)=>id==='detect-magic'?[{label:'Inspect a token',key:'token'}]:[],
  apply(_s,actor,id,key,rows){
    if(id!=='detect-magic'||key!=='token')return false;
    E.effect(rows,'sense.'+id,actor,[actor],'A public token.');
    return true;
  }
};

async function check(browser,url,dir,width){
  const draft=k.party(druid('Robin'),druid('Aster'));
  const h=paired(dir,width,{draft,subjects}),height=width===320?568:844;
  const p=await browser.newPage({hasTouch:true,isMobile:true,offline:true,viewport:{width,height}});
  const errors=[],shots={},checks=[];
  let mode='real';
  p.setDefaultTimeout(4500);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>{if(r.url()!==url&&!/^(blob|data):/.test(r.url()))errors.push('external request')});
  await p.exposeFunction('relay',q=>{
    const reply=structuredClone(h.send(q)),v=reply?.view;
    if(v?.pending&&mode!=='real'){
      // Synthetic probes only. The current desktop never sends hidden fields.
      v.hidden={otherCaster:'PRIVATE-TEST-MARKER'};
      if(mode==='missing')delete v.sheet.effects;
      if(mode==='ambiguous')v.sheet.effects.push('Detect Magic · concentrating · 2m left');
      if(mode==='other')v.sheet.effects.push('Shield of Faith · 12s left');
    }
    return reply;
  });
  await p.addInitScript(({play,large})=>{
    localStorage.setItem('andnd.campaign.bookmarks.1',JSON.stringify([play]));
    localStorage.setItem('andnd.display.1',JSON.stringify({large,still:true}));
    window.ZeroLink={ready:()=>true,cancel(){},send(id,json){
      window.relay(JSON.parse(json)).then(r=>window.andndZeroReply(id,r?JSON.stringify({...r,id}):''));
      return true;
    }};
  },{play,large:width===320});
  const button=name=>p.getByRole('button',{name,exact:true});
  const powers=p.locator('details.cp-powers');
  const warning='Resistance · Next save · 1 minute · Ends current concentration · +1d4';
  const replace='Replace Guidance · Cast Resistance · Next save · 1 minute · +1d4';
  const keep='Keep Guidance';
  async function settled(){
    await p.waitForFunction(()=>CampaignApp.screen==='sessionPlay');
    assert.deepEqual(errors,[]);
    const visible=await p.locator('.ar-page').innerText();
    assert.doesNotMatch(visible,/PRIVATE-TEST-MARKER|Shield of Faith|Detect Magic · concentrating · 2m left/);
    assert(await p.evaluate(()=>document.querySelector('.ar-page').scrollWidth<=innerWidth+1));
  }
  async function snap(tag){
    if(!record)return;
    const file=width+'-'+h.view().actor+'-'+tag+'.png';
    shots[file]=sha(await p.screenshot({path:path.join(output,file),animations:'disabled'}));
  }
  async function offer(label){
    if(!await powers.evaluate(e=>e.open))await powers.locator('summary').tap();
    await button(label).tap();await settled();assert(h.view().pending);
  }
  function staleRequest(){
    const v=h.view();
    return {op:'choose',play,width,stamp:v.stamp,operation:'f'.repeat(32),
      choice:v.actions.find(a=>a.verb==='confirm').id};
  }
  function refuse(old){
    const before=h.capture();
    assert.throws(()=>h.send(old));
    h.send({op:'resume',play,width});
    assert.deepEqual(h.capture(),before);
  }
  const controls=()=>p.locator('button[id^=session-action-]').allInnerTexts();
  try{
    await p.goto(url);await p.waitForFunction(()=>DMConnect.linked());
    await p.locator('#session-resume-0').tap();await settled();
    for(const actor of ['hero','ally']){
      if(actor==='ally'){await button('Control Aster').tap();await settled()}
      const guidance='Guidance · Next check · 1 minute · +1d4';
      await offer(guidance);
      assert.deepEqual(await controls(),['Confirm · '+guidance,'Cancel']);
      await button('Confirm · '+guidance).tap();await settled();
      const paid=h.capture();
      assert.equal(paid.actor,actor);
      const unchanged=()=>{
        const point=h.capture();
        for(const key of ['actor','clock','dice','slots','focus','events','eventDigest'])
          assert.deepEqual(point[key],paid[key]);
      };
      let stale;
      for(mode of ['missing','ambiguous','other','real']){
        await offer(warning);unchanged();
        const fallback=mode==='missing'||mode==='ambiguous';
        assert.deepEqual(await controls(),fallback?['Confirm · '+warning,'Cancel']:[replace,keep]);
        if(mode==='real'){
          stale=staleRequest();
          await snap('choice');
          await button(keep).tap();
        }else if(mode==='other')assert(await p.evaluate(()=>window.briarBack()));
        else await button('Cancel').tap();
        await settled();unchanged();
        assert.equal(h.view().pending,false);
        assert(await button(warning).evaluate(b=>b===document.activeElement&&b.closest('details').open));
        if(mode==='real')await snap('kept');
      }
      await offer(warning);
      // Reopening the same option must not revive a previous authorization.
      refuse(stale);unchanged();
      const current=staleRequest();
      assert.notEqual(current.stamp,stale.stamp);
      assert.deepEqual(await controls(),[replace,keep]);
      h.drop();await button(replace).tap();await settled();
      const replaced=h.capture();
      assert.equal(replaced.actor,actor);
      assert.equal(replaced.clock,paid.clock+6);
      assert.equal(replaced.dice,0);
      assert.deepEqual(replaced.slots,paid.slots);
      assert.deepEqual(replaced.focus,paid.focus.filter(r=>r.caster!==actor)
        .concat({id:'resistance',caster:actor,target:actor,until:paid.clock+60}));
      assert.deepEqual(replaced.events,[...paid.events,[actor,'personal.resistance']]);
      refuse(current);
      // The same field spell has two distinct costs. Decline each, then lose
      // its successful reply. Neither path may pay twice after reconnecting.
      async function detect(old,price,duration,tag){
        const initial=h.capture(),label='Detect Magic · Inspect a token · '+price;
        const costWarning=label+' · Ends current concentration';
        const yes='Replace '+old+' · Cast '+label,no='Keep '+old;
        await offer(costWarning);
        assert.deepEqual(await controls(),[yes,no]);
        await snap(tag);
        await button(no).tap();await settled();
        const kept=h.capture();
        for(const key of ['clock','actor','slots','dice','events','focus','eventDigest'])
          assert.deepEqual(kept[key],initial[key]);
        assert(await button(costWarning).evaluate(el=>el===document.activeElement));
        await offer(costWarning);
        const prior=staleRequest();
        h.drop();await button(yes).tap();await settled();
        const after=h.capture(),slots=initial.slots.slice();
        if(tag==='slot')slots[actor==='hero'?0:1]--;
        assert.deepEqual(after.slots,slots);
        assert.equal(after.actor,actor);assert.equal(after.clock,initial.clock+duration);
        assert.equal(after.dice,initial.dice);
        assert(!after.focus.some(x=>x.caster===actor));
        assert.deepEqual(after.events,[...initial.events,[actor,'sense.detect-magic']]);
        assert.deepEqual(h.view().sheet.effects,['Detect Magic · concentrating · 9m 54s left']);
        refuse(prior);
        checks.push({actor,tag,clock:after.clock,slots,events:after.events,decisionDigest:after.decisionDigest});
      }
      await detect('Resistance','Slot 1',6,'slot');
      await offer('Guidance · Next check · 1 minute · Ends current concentration · +1d4');
      const switchBack='Replace Detect Magic · Cast '+guidance;
      assert.deepEqual(await controls(),[switchBack,'Keep Detect Magic']);
      await button(switchBack).tap();await settled();
      assert.deepEqual(h.view().sheet.effects,['Guidance · concentrating · 54s left']);
      await detect('Guidance','Ritual · 10m 6s · no slot',606,'ritual');
    }
    assert.equal(h.resumes(),6);
    assert.deepEqual(h.capture().slots,[1,1]);
    console.log('PASS',width,height,'two casters, Keep, Back, stale and replay refusal, cantrip/slot/ritual replacement, 6 recoveries, fallback and privacy probes');
    return {width,height,shots,checks};
  }finally{h.close();await p.close()}
}
(async()=>{
  process.umask(0o077);
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'spell-focus-'));
  const file=path.join(root,'client.html'),runs=[];
  let browser;
  try{
    if(record)fs.mkdirSync(output,{recursive:true});
    fs.writeFileSync(file,client);
    browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-gpu']});
    for(const width of [320,390])runs.push(await check(browser,pathToFileURL(file).href,path.join(root,String(width)),width));
    assert.deepEqual(runs[0].checks,runs[1].checks);
    if(record)fs.writeFileSync(path.join(output,'focus.json'),JSON.stringify({runs,
      inputs:{client:sha(client),ui:sha(ui),pilot:sha(source),test:sha(fs.readFileSync(__filename))}},null,2)+'\n');
  }finally{
    await browser?.close();fs.rmSync(root,{recursive:true,force:true});
  }
})().catch(e=>{console.error(e);process.exitCode=1});
