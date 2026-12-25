// Actual phone document, disposable browser storage and an in-memory receiver.
// Synthetic advancement offers test the editor without changing campaign awards.
'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
process.env.ANDND_AUDIT_53='1';
const fixture=require('../tools/architecture_audit/journey/fixture53.cjs');
const {Characters:C}=require('../campaign/game-runtime.cjs');

function receiver(roles){
  const sample=window.sample={log:[],roles};
  const K=Characters.creator2,H=Characters.house43;
  let seat=0;
  Object.assign(DMConnect,{available:true,linked:()=>true,async play(cmd){
    if(cmd.op==='new'){
      H.checkParty(cmd.draft);
      sample.draft=structuredClone(cmd.draft);
      sample.members=K.members(cmd.draft);
    }else{
      const key=roles[seat],a=sample.members[key];
      if(cmd.op!=='choose'||cmd.choice!=='offer-'+key+'-'+a.level)throw Error('Unexpected decision');
      H.checkAdvance(a,cmd.advance);
      const grown=Characters.growth.apply(a,cmd.advance);
      sample.log.push([key,cmd.advance]);
      // Exercise rebuilding after a completed preparation at a higher level.
      sample.members[key]=grown.level===3?Characters.longRest(grown):grown;
      if(grown.level===5)seat++;
    }
    const actor=roles[seat]||roles.at(-1),a=sample.members[actor];
    const {ally,...hero}=sample.draft;
    return {revision:sample.log.length,stamp:'0'.repeat(64),place:'Test',text:'Choose a level.',
      actor,name:a.name,role:a.cls,sheet:{level:a.level,creator:2},journal:[],
      advance:{draft:actor==='ally'?ally:hero,advances:a.advances||[],preparedAt:a.preparedAt||1},
      actions:seat<roles.length?[{id:'offer-'+actor+'-'+a.level,verb:'advance',label:'Level up'}]:[]};
  }});
}

async function check(browser,kit,width){
  const height=width===320?568:844;
  const {page:p,context}=await kit.install(browser,{width,height,raw:null});
  const issues=[];
  p.on('pageerror',err=>issues.push(err.message));
  p.on('request',r=>{if(!r.url().startsWith(new URL(fixture.url).origin+"/")&&!/^(blob|data):/.test(r.url()))issues.push('external request')});
  p.setDefaultTimeout(3500);
  const at=id=>p.locator('#session-'+id);
  const tap=id=>at(id).tap(),choose=(id,v)=>at(id).selectOption(v);
  const back=()=>p.evaluate(()=>window.briarBack());
  const text=()=>p.locator('.ar-page').innerText();
  async function screen(want){
    await p.waitForFunction(s=>CampaignApp.screen===s,want);
    const bad=await p.evaluate(()=>{
      const main=document.querySelector('.ar-page'),problems=[];
      if(main.scrollWidth>main.clientWidth+1)problems.push('overflow');
      for(const el of main.querySelectorAll('select,button,input')){
        if(!el.getClientRects().length)continue;
        const r=el.getBoundingClientRect();
        if(r.width<44||r.height<44||r.left< -1||r.right>innerWidth+1)problems.push(el.id);
        if(el.closest('.gr-buttons,.cr-foot')&&
          !el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))problems.push('hidden '+el.id);
      }
      return problems;
    });
    assert.deepEqual([...issues,...bad],[],want);
  }
  async function begin(cls,roles){
    await p.reload();await p.waitForFunction(()=>DMConnect.local?.ready);
    await p.evaluate(receiver,roles);
    await tap('new');await screen('sessionNew');
    await tap(cls);await screen('sessionHero');
  }
  async function advance(role,path){
    const start=await p.evaluate(()=>sample.log.length);
    for(let level=2;level<=5;level++){
      await tap('action-0');await screen('sessionGrowth');
      assert.match(await text(),role==='hero'?/Hero/i:/Companion/i);
      if(level===3){
        if(path==='poker'){
          await choose('growth-subclass-0','mau');assert.match(await text(),/rank or suit/i);
        }else if(path==='sweet-science'){
          await choose('growth-subclass-0','hand-of-dread');
          assert.equal(await at('growth-dread-language-0').count(),1);
        }
        await choose('growth-subclass-0',path);
        assert.equal(await at('growth-dread-language-0').count(),0);
        if(path==='mastermind'){
          assert.match(await text(),/30 ft/);
          await choose('growth-master-game-0','cards');
          assert.equal(await p.locator('[id^=session-growth-master-languages-]').count(),2);
        }
        assert.match(await text(),{poker:/five-card/,mastermind:/bonus action/,'sweet-science':/Cross Counter/}[path]);
      }
      if(level===4){
        await choose('growth-asi-one-0','con');await choose('growth-asi-two-0','dex');
        assert.match(await text(),/maximum is 20/);
      }
      await tap('growth-review');await screen('sessionGrowthReview');
      if(level===3||level===4){
        await back();await screen('sessionGrowth');
        if(level===3)assert.equal(await at('growth-subclass-0').inputValue(),path);
        else assert.deepEqual([await at('growth-asi-one-0').inputValue(),await at('growth-asi-two-0').inputValue()],['con','dex']);
        await tap('growth-review');
      }
      if(level===5){
        assert.match(await text(),/Proficiency\s+\+2 → \+3/);
        assert.match(await text(),{poker:/Ace in the Hole/i,mastermind:/Uncanny Dodge/,'sweet-science':/Extra Attack/}[path]);
        if(path==='poker'){
          assert.match(await text(),/Jack · Queen/);
          assert.doesNotMatch(await text(),/Prepared now|Maximum spell slots/);
        }
      }
      assert.equal(await p.evaluate(()=>sample.log.length),start+level-2);
      await tap('growth-confirm');await screen('sessionPlay');
    }
    const {draft,log,members}=await p.evaluate(()=>sample);
    let a=C.creator2.members(draft)[role];
    for(const [owner,step] of log.slice(start)){
      assert.equal(owner,role);
      C.house43.checkAdvance(a,step);a=C.growth.apply(a,step);
      if(a.level===3)a=C.longRest(a);
    }
    assert.deepEqual(a,members[role]);assert.equal(a.subclass,path);assert.equal(a.level,5);
  }
  try{
    await p.addInitScript(large=>localStorage.setItem('andnd.display.1',JSON.stringify({large,still:true})),width===320);
    await begin('tarocchi',['hero','ally']);
    assert.match(await text(),/bonus action/);
    await tap('tab-spells');await screen('sessionHero');
    await choose('pick-class-casting-0','int');
    assert.match(await text(),/Power pack\s+52 cards · Hand limit 5/);
    assert.match(await text(),/INT · .* to hit/);
    await tap('switch-ally');await tap('tab-build');
    await choose('class','pugilist');await screen('sessionHero');
    await tap('tab-skills');await choose('pick-class-tool-0','dice');
    await tap('tab-gear');await screen('sessionHero');
    assert.equal(await at('roll-funds').count(),0);
    assert.equal(await p.locator('select#session-pick-gear-mode-0').count(),0);
    assert.match(await text(),/start with a kit/);
    await choose('pick-gear-tool-0','cards');
    await tap('preview');await screen('sessionReview');
    assert.match(await at('sheet-hero').innerText(),/Force a Card/);
    assert.match(await at('sheet-ally').innerText(),/Iron Chin/);
    assert.doesNotMatch(await at('sheet-ally').innerText(),/Pug Jab|Pug Clinch/);
    await tap('revise-hero-spells');
    assert.equal(await at('pick-class-casting-0').inputValue(),'int');
    await back();await screen('sessionReview');
    await tap('start');await screen('sessionPlay');
    await tap('action-0');await tap('growth-cancel');await screen('sessionPlay');
    assert.equal(await p.evaluate(()=>sample.log.length),0);
    await advance('hero','poker');await advance('ally','sweet-science');
    await begin('rogue',['hero']);
    assert.match(await text(),/Mastermind/);
    await tap('preview');await screen('sessionReview');
    await tap('start');await screen('sessionPlay');
    await advance('hero','mastermind');
    assert.deepEqual(issues,[]);
    console.log('PASS',width,height,'three class paths, 12 accepted advances, restored choices, dimensions and desktop replay');
  }finally{await context.close()}
}

(async()=>{
  const kit=await fixture.prepare();
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-gpu']});
  try{for(const width of [320,390])await check(browser,kit,width)}
  finally{await browser.close()}
})().catch(e=>{console.error(e.stack.slice(0,420));process.exitCode=1});
