'use strict';
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path'),fs=require('node:fs');
const assert=require('node:assert/strict');
module.exports=async dir=>{
  const page=path.join(dir,'pilot.html');
  const source=require(path.join(dir,'game/build.cjs')).assemble();
  assert(source.includes('Require a long rest to prepare'));
  // Expose only the actual editor handles to the offline harness.
  const line="const growth=typeof GrowthEditor==='function'?GrowthEditor(ui):null;";
  assert.equal(source.split(line).length,2);
  fs.writeFileSync(page,source.replace(line,line+'window.fixture={creator,growth,submitted:[]};'));
  const C=require(path.join(dir,'campaign/game-runtime.cjs')).Characters;
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-gpu']});
  try{
    const p=await browser.newPage({offline:true,hasTouch:true,isMobile:true,viewport:{width:320,height:568}});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('request',r=>{if(!/^(data|file|blob):/.test(r.url()))errors.push('External request')});
    p.setDefaultTimeout(2100);
    const tap=id=>p.locator('#session-'+id).tap();
    const select=(id,value)=>p.locator('#session-'+id).selectOption(value);
    const fits=()=>p.evaluate(()=>[...document.querySelectorAll('.ar-page,.cr-panel')].every(n=>n.scrollWidth<=n.clientWidth+1));
    await p.goto(pathToFileURL(page).href);
    await tap('new');await tap('mystic');
    assert(await fits());
    await tap('tab-class');
    await select('pick-mystic-order-0','blade');
    await select('pick-mystic-disciplines-0','corrosive-metabolism');
    await tap('tab-scores');await tap('tab-build');
    await tap('switch-ally');await select('class','mystic');
    await select('pick-mystic-order-0','faceless');
    await select('pick-mystic-bonus-0','mantle-of-joy');
    await tap('preview');await tap('model-ally');
    await p.locator('#hero-appearance').selectOption('ranger');
    await p.locator('#hero-apply').tap();
    const draft=await p.evaluate(()=>fixture.creator.submission());
    const members=C.house43.creator.members(draft);
    assert.equal(members.hero.subclass,'blade');assert.equal(members.ally.subclass,'faceless');
    assert.equal(draft.picks['mystic-disciplines'][0],'corrosive-metabolism');
    assert.equal(draft.ally.picks['mystic-bonus'][0],'mantle-of-joy');
    await tap('save-draft');await p.reload();await tap('new');await tap('resume-draft');await tap('preview');
    assert.deepEqual(await p.evaluate(()=>fixture.creator.submission()),draft);
    assert.equal(await p.evaluate(()=>fixture.creator.appearance().ally.pick),'ranger');
    assert(await fits());
    const {ally,...hero}=draft;
    for(const [actor,d,advances] of [['hero',hero,[]],['ally',ally,[{level:2,picks:{'mystic-from':['none']}}]]]){
      const level=advances.length+1,n=level+1;
      await p.evaluate(view=>fixture.growth.open(view,c=>fixture.submitted.push(c),()=>{}),
        {actor,sheet:{level},advance:{draft:d,advances}});
      if(n===3)await select('mystic-disciplines-0','mastery-of-ice');
      assert(await fits());
      await tap('growth-review');assert(await fits());
      await tap('growth-confirm');
      const choice=await p.evaluate(()=>fixture.submitted.shift());
      let a=members[actor];
      const apply=(a,s)=>C.growth.apply(a,s,{level:a.level,queue:[{level:s.level,cause:'qualified'}]});
      for(const prev of advances)a=apply(a,prev);
      assert.throws(()=>C.growth.apply(a,choice));
      assert.throws(()=>apply(a,{...choice,picks:{...choice.picks,'mystic-from':['psionic-restoration']}}));
      C.house43.checkAdvance(a,choice);
      a.resources.psi--;
      const advanced=apply(a,choice);
      assert.equal(advanced.level,n);assert.equal(advanced.resources.psi,n===2?5:13);
      if(n===3)assert(C.profile(advanced).mystic.learning.disciplines.includes('mastery-of-ice'));
    }
    assert.deepEqual(errors,[]);
    console.log('320 px creator, class/seat edits, model, saved draft and both level reviews matched the static host.');
  }finally{await browser.close()}
};
