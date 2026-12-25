// Exercise the actual campaign screen stack and local rules, in memory.
// The caller only records proposals. There is no desktop or device bridge.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const file=name=>fs.readFileSync(path.join(__dirname,'../game',name),'utf8');
const styles=['campaign','growth'].map(x=>file(x+'.css')).join('\n');
const rules=['spell-data','spell-practice','dm-rules','player-content','characters',
  'creator-origins','creator-classes','creator-gear','creator-rules','creator-martial43',
  'creator-caster43','creator-spells43','creator-growth43','growth-ui'].map(x=>file(x+'.js')).join('\n;');
function bridge(){
  const DMConnect={close:()=>false};
  function CampaignUI(ui){
    const editor=GrowthEditor(ui),g=Characters.growth,K=Characters.creator2;
    const state=window.sample={sent:[],cancelled:0,editor};
    ui.settings().large=innerWidth===320;
    function home(){
      ui.show('sessionPlay',ui.page('Sheet',ui.button('session-level','Level up','ar-main')),null);
    }
    state.setup=(cls='wizard',level=1,id='ally',preparedAt=1)=>{
      const draft=K.defaults(cls);
      const advances=[];
      let a=K.actor(draft,id);
      if(level===2){
        advances.push({level:2,picks:g.options(a,2).picks});
        a=g.apply(a,advances[0]);
        if(preparedAt===2)a=Characters.longRest(a);
      }
      state.view={actor:id,name:a.name,role:a.cls,sheet:{level},advance:{draft,advances,preparedAt}};
      state.base=a;
      state.original=JSON.stringify(state.view);
      home();
    };
    function act(key){
      if(key!=='level')return editor.act(key);
      editor.open(state.view,payload=>state.sent.push(payload),()=>{state.cancelled++;home()});
    }
    return {home,act,back:()=>false,cleanup(){}};
  }
  return {CampaignUI,DMConnect};
}
async function exercise(browser,width){
  const p=await browser.newPage({viewport:{width,height:width===320?568:844},hasTouch:true,isMobile:true,offline:true});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>errors.push(r.url()));
  p.setDefaultTimeout(3500);
  const at=id=>p.locator('#session-'+id);
  const tap=id=>at(id).tap();
  const read=()=>p.evaluate(()=>({sent:sample.sent,cancelled:sample.cancelled,
    changed:sample.original!==JSON.stringify(sample.view),active:document.activeElement.id,screen:CampaignApp.screen}));
  const check=async screen=>{
    const observed=await read();
    assert.equal(observed.screen,screen);assert.equal(observed.changed,false);
    assert.deepEqual(errors,[]);
    const clipped=await p.evaluate(()=>{
      const page=document.querySelector('.ar-page'),issues=[];
      if(page.scrollWidth>page.clientWidth+1)issues.push('page');
      for(const node of page.querySelectorAll('select,button')){
        const r=node.getBoundingClientRect();
        if(r.height<44||r.width<44||r.left<0||r.right>innerWidth+1)issues.push(node.id);
        if(node.closest('.gr-buttons')&&!node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))
          issues.push('hidden '+node.id);
      }
      return issues;
    });
    assert.deepEqual(clipped,[]);
    return observed;
  };
  const start=async (...args)=>{
    await p.evaluate(args=>sample.setup(...args),args);
    await tap('level');await check('sessionGrowth');
  };
  try{
    await p.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">'+
      '<style>'+styles+'</style><div id="areaRoot"></div><template id="campaignSky"></template>');
    await p.addScriptTag({content:rules+'\n;const {CampaignUI,DMConnect}=('+bridge.toString()+')();\n'+file('campaign-app.js')});
    await start();
    assert.match(await p.locator('.gr-character').innerText(),/companion/i);
    await at('growth-subclass-0').selectOption('school-of-divination');
    assert.equal((await check('sessionGrowth')).active,'session-growth-subclass-0');
    const book=at('growth-spell-book-0');
    assert.match(await book.locator('[value=sleep]').textContent(),/book only/);
    assert.match(await book.locator('[value=chromatic-orb]').textContent(),/50 gp diamond/);
    assert.doesNotMatch(await book.locator('[value=expeditious-retreat]').textContent(),/book only/);
    await at('growth-spell-book-0').selectOption('expeditious-retreat');
    assert.equal(await at('growth-spell-book-0').inputValue(),'expeditious-retreat');
    assert.equal(await at('growth-spell-book-1').locator('[value=expeditious-retreat]').evaluate(o=>o.disabled),true);
    await at('growth-spell-prepared-4').selectOption('expeditious-retreat');
    assert.equal((await check('sessionGrowth')).active,'session-growth-spell-prepared-4');
    await tap('growth-review');
    assert.deepEqual((await check('sessionGrowthReview')).sent,[]);
    const preview=await p.locator('.gr-shell').innerText();
    assert.match(preview,/Maximum HP\s+8 → 14\s+\(\+6\)/);
    assert.match(preview,/Portent/);
    assert.match(preview,/Prepared now[\s\S]+Prepared after a long rest[\s\S]+Expeditious Retreat/);
    assert.match(preview,/Your current spells stay prepared/);
    await p.evaluate(()=>window.briarBack());
    assert.equal((await check('sessionGrowth')).active,'session-growth-review');
    assert.equal(await at('growth-spell-prepared-4').inputValue(),'expeditious-retreat');
    await tap('growth-review');await tap('growth-edit');
    assert.equal((await check('sessionGrowth')).active,'session-growth-review');
    await tap('growth-cancel');
    let state=await check('sessionPlay');
    assert.equal(state.cancelled,1);assert.deepEqual(state.sent,[]);
    await start('fighter',1,'hero');
    assert.equal(await p.locator('select').count(),0);
    await tap('growth-review');
    assert.match(await p.locator('.gr-shell').innerText(),/Action Surge/);
    await p.locator('#areaBack').tap();
    await p.locator('#areaBack').tap();
    state=await check('sessionPlay');
    assert.equal(state.cancelled,2);assert.equal(state.active,'session-level');
    await start('fighter',2,'hero');
    await at('growth-subclass-0').selectOption('battle-master');
    assert.equal(await p.locator('[id^=session-growth-maneuvers]').count(),3);
    await at('growth-subclass-0').selectOption('eldritch-knight');
    assert.equal(await p.locator('[id^=session-growth-maneuvers]').count(),0);
    assert.equal(await p.locator('[id^=session-growth-spell-school]').count(),2);
    await at('growth-subclass-0').selectOption('champion');
    assert.equal(await p.locator('select').count(),1);
    await tap('growth-review');await check('sessionGrowthReview');
    assert.match(await p.locator('.gr-shell').innerText(),/Improved Critical/);
    await p.evaluate(()=>{sample.editor.clear();sample.editor.act('growth-confirm')});
    assert.deepEqual((await read()).sent,[]);
    // Exercise both transitions on all classes with real default grants.
    const issues=await p.evaluate(()=>{
      const faults=[];
      for(const cls of Object.keys(Characters.creator2.classes))for(const level of [1,2]){
        sample.setup(cls,level,level===1?'hero':'ally',level);
        document.getElementById('session-level').click();
        const form=Characters.growth.options(sample.base,level+1);
        if(document.querySelectorAll('select').length!==form.fields.reduce((n,f)=>n+f.count,0))faults.push(cls+' fields');
        document.getElementById('session-growth-review')?.click();
        const page=document.querySelector('.ar-page');
        if(!document.getElementById('session-growth-confirm')||page.scrollWidth>page.clientWidth+1)faults.push(cls+level);
        sample.editor.clear();
      }
      return faults;
    });
    assert.deepEqual(issues,[]);
    await p.evaluate(()=>{sample.setup();sample.view.sheet.level=3;document.getElementById('session-level').click()});
    assert.equal(await at('growth-review').count(),0);
    await tap('growth-cancel');
    await start('wizard',2,'ally',2);
    await tap('growth-review');
    assert.deepEqual((await check('sessionGrowthReview')).sent,[]);
    const prepared=await p.locator('dl div').filter({hasText:'Prepared now'}).innerText();
    assert.match(prepared,/Identify/);
    await tap('growth-confirm');
    await p.evaluate(()=>sample.editor.act('growth-confirm'));
    const final=await read();
    assert.equal(final.changed,false);assert.equal(final.sent.length,1);
    assert.deepEqual(final.sent[0],await p.evaluate(()=>({level:3,picks:Characters.growth.options(sample.base,3).picks})));
    assert.deepEqual(errors,[]);
    console.log('PASS',width,'px, both roles and all 24 transitions, dependent fields, rest plan, focus, cancellation and one confirmation');
  }finally{await p.close()}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-gpu']});
  try{for(const width of [320,390])await exercise(browser,width)}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
