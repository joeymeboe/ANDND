'use strict';
// Disposable phone viewport. Only the test page exposes the editor handles.
// The actual game host validates and applies each submitted choice.
const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const C=require(path.resolve('campaign/game-runtime.cjs')).Characters,K=C.house43.creator;
const tid='mystic-talents',id='mind-slam';
async function run(source){
 const line="const growth=typeof GrowthEditor==='function'?GrowthEditor(ui):null;";
 assert.equal(source.split(line).length,2);
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-slam-')),file=path.join(tmp,'party.html');
 const out=process.env.MYSTIC_SHOTS;
 if(out)fs.mkdirSync(out,{recursive:true,mode:0o700});
 let browser;
 try{
  fs.writeFileSync(file,source.replace(line,line+'window.sample={creator,growth,steps:[],cancelled:0};'));
  browser=await chromium.launch({executablePath:process.env.CHROME,args:['--disable-background-networking','--disable-gpu']});
  for(const width of [320,390]){
   const p=await browser.newPage({viewport:{width,height:width===320?568:844},offline:true,isMobile:true,hasTouch:true});
   p.setDefaultTimeout(4200);
   const errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   p.on('request',r=>{if(!/^(data|file|blob):/.test(r.url()))errors.push('External request')});
   const field=key=>p.locator('#session-'+key);
   const tap=key=>field(key).tap(),choose=(key,v)=>field(key).selectOption(v);
   const shot=async label=>{
    await p.evaluate(()=>document.fonts.ready);
    if(out)await p.screenshot({path:path.join(out,width+'-'+label+'.png')});
    assert.deepEqual(errors,[]);
    assert(await p.evaluate(()=>[...document.querySelectorAll('.ar-page,.cr-panel')].every(n=>n.scrollWidth<=n.clientWidth+1)));
   };
   try{
    await p.goto(pathToFileURL(file).href);
    await tap('new');await tap('mystic');await tap('tab-class');
    const start='pick-'+tid+'-0',earned=tid+'-0';
    assert.equal(await field(start).inputValue(),'energy-beam');
    await choose(start,id);
    assert.match(await field('panel').innerText(),/Mind Slam targets .*Constitution save/);
    await field(start).evaluate(e=>e.scrollIntoView({block:'center'}));
    await shot('creator');
    await tap('tab-spells');
    assert.match(await field('panel').innerText(),/Choose another talent at level 3/);
    await shot('details');
    await tap('switch-ally');await tap('tab-build');await choose('class','mystic');
    await field('name').fill('Wren');await tap('tab-class');
    await choose(start,'mind-thrust');await tap('preview');
    const draft=await p.evaluate(()=>sample.creator.submission());
    const party=K.members(draft);
    assert.deepEqual([party.hero.picks[tid],party.ally.picks[tid]],[[id],['mind-thrust']]);
    await tap('save-draft');await p.reload();await tap('new');await tap('resume-draft');await tap('preview');
    assert.deepEqual(await p.evaluate(()=>sample.creator.submission()),draft);
    const {ally,...hero}=draft;
    for(const seat of ['hero','ally']){
     const initial=party[seat],step={level:2,picks:C.house43.level(initial,2).picks};
     const next=(a,cmd)=>C.growth.apply(a,cmd,{level:a.level,queue:[{level:cmd.level,cause:'fixture',actor:seat}]});
     const a=next(initial,step),newPick=seat==='hero'?'light-step':id;
     const open=()=>p.evaluate(v=>sample.growth.open(v,cmd=>sample.steps.push(cmd),()=>sample.cancelled++),
      {actor:seat,sheet:{level:2},advance:{draft:seat==='hero'?hero:ally,advances:[step]}});
     await open();
     assert.equal(await field(earned).inputValue(),'energy-beam');
     assert.deepEqual(await field(earned).locator('option').evaluateAll(items=>items.map(n=>n.value)),
      ['energy-beam',seat==='hero'?'mind-thrust':id,'light-step','beacon']);
     await shot(seat+'-old');
     if(seat==='ally'){
      await choose(earned,'beacon');
      assert.match(await p.locator('.gr-shell').innerText(),/Beacon sheds bright light for 20 feet and dim light for 20 more/);
      await shot('beacon');
     }
     await choose(earned,newPick);await shot(seat+'-choice');
     if(newPick==='light-step')assert.match(await p.locator('.gr-shell').innerText(),/Light Step uses a bonus action.*10 feet/);
     assert(await field(earned).evaluate(el=>{
      const box=el.getBoundingClientRect();
      return [box.top+2,box.bottom-2].every(y=>document.elementFromPoint(box.x+box.width/2,y)===el);
     }),'Additional talent must stay clear of the sticky footer');
     await tap('growth-review');
     assert.match(await p.locator('.gr-shell').innerText(),/Mind Slam/);
     await tap('growth-edit');
     assert.equal(await field(earned).inputValue(),newPick);
     await tap('growth-cancel');assert.deepEqual(await p.evaluate(()=>sample.steps),[]);
     await open();assert.equal(await field(earned).inputValue(),'energy-beam');
     await choose(earned,newPick);await choose('mystic-disciplines-0','mastery-of-ice');
     assert.equal(await field(earned).inputValue(),newPick);
     await tap('growth-review');
     await p.getByText('Talents',{exact:true}).first().evaluate(e=>e.scrollIntoView({block:'center'}));
     await shot(seat+'-review');await tap('growth-confirm');
     const chosen=await p.evaluate(()=>sample.steps.shift());
     C.house43.checkAdvance(a,chosen);
     assert.deepEqual(C.profile(next(a,chosen)).mystic.learning.talents,[...a.picks[tid],newPick]);
    }
    assert.equal(await p.evaluate(()=>sample.cancelled),2);assert.deepEqual(errors,[]);
    console.log('PASS '+width+' px · starting talent details, companion, saved draft reload, old defaults, both L3 choices, edit, cancel and real host acceptance');
   }catch(error){
    if(out)await p.screenshot({path:path.join(out,width+'-failure.png')});
    console.error((await p.locator('body').innerText()).slice(0,310),errors);throw error;
   }finally{await p.close()}
  }
 }finally{
  await browser?.close();
  fs.rmSync(tmp,{recursive:true,force:true});
 }
}
module.exports=run;
if(require.main===module)run(require(path.resolve('game/build.cjs')).assemble()).catch(e=>{console.error(e);process.exitCode=1});
