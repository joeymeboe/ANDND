'use strict';
const {chromium}=require('playwright'),path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
module.exports=async tmp=>{
  const page=path.join(tmp,'more.html'),host=require(path.join(tmp,'campaign/game-runtime.cjs')).Characters;
  const js=require(path.join(tmp,'game/build.cjs')).assemble();
  const anchor="const growth=typeof GrowthEditor==='function'?GrowthEditor(ui):null;";
  assert.equal(js.split(anchor).length,2);
  fs.writeFileSync(page,js.replace(anchor,anchor+'window.sample={creator,growth};'));
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-gpu']});
  try{
    const p=await browser.newPage({offline:true,hasTouch:true,isMobile:true,viewport:{width:320,height:568}});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('request',r=>{if(!/^(data|file|blob):/.test(r.url()))errors.push('external request')});
    p.setDefaultTimeout(2300);
    const tap=id=>p.locator('#session-'+id).tap();
    const select=(id,v)=>p.locator('#session-'+id).selectOption(v);
    await p.goto(pathToFileURL(page).href);
    await tap('new');await tap('mystic');
    const order='pick-mystic-order-0';
    assert.equal(await p.locator('#session-'+order+' option').count(),10);
    await select(order,'immortal');
    const disciplines=await p.locator('#session-pick-mystic-disciplines-0 option').evaluateAll(items=>items.map(e=>e.value));
    assert.deepEqual(disciplines.sort(),['exp-nomadic-legend','psychic-assault']);
    await tap('switch-ally');await select('class','mystic');await select(order,'exorcist');
    await select('pick-mystic-bonus-0','mantle-of-joy');
    assert(await p.evaluate(()=>[...document.querySelectorAll('.ar-page,.cr-panel')].every(n=>n.scrollWidth<=n.clientWidth+1)));
    await tap('preview');
    const draft=await p.evaluate(()=>sample.creator.submission());
    const party=host.house43.creator.members(draft);
    assert.equal(party.hero.subclass,'immortal');assert.equal(party.hero.hp,11);
    assert.equal(party.ally.subclass,'exorcist');
    assert(host.profile(party.ally).mystic.learning.disciplines.includes('mantle-of-joy'));
    assert.deepEqual(errors,[]);
    console.log('320 px Immortal plus Exorcist, filtered picks and a confirmed desktop-valid party draft passed.');
  }finally{await browser.close()}
};
