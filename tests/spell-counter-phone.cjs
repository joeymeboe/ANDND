'use strict';
// 7.7 · The assembled client talks to the disposable two-seat reader.
// Drop replies only after a journal submission has returned to the bridge.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {createHash}=require('node:crypto');
const {chromium}=require('playwright');
const {assemble}=require('../game/build.cjs');
const {fixture,play}=require('./spell-counter.cjs');
const out=path.join(__dirname,'../evidence/production/spells/7.7/r3');
const record=process.argv.includes('--screens');
const sha=x=>createHash('sha256').update(x).digest('hex');
const digest=x=>sha(JSON.stringify(x));
const remaining=(s,k,rank)=>s.casters[k].pools['slot-'+rank].remaining;

async function walk(browser,url,root,width,actor,decline){
  const height=width===320?568:844,other=actor==='hero'?'ally':'hero';
  const key=[width,actor,decline?'decline':'nested'].join('-');
  const host=fixture(path.join(root,key),actor);
  const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,offline:true});
  page.setDefaultTimeout(5200);
  const errors=[],history=[],shots={},ops=new Set();
  let lost,drop=false;
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(r.url()!==url&&!/^(blob|data):/.test(r.url()))errors.push('network')});
  await page.exposeFunction('relay',q=>{
    if(q.op==='hello')return {status:'ready'};
    try{
      assert.equal(q.width,width);assert.equal(q.play,play);
      if(lost)assert.equal(q.op,'resume','a lost reply must cause a read');
      let step='open';
      if(q.op==='resume'){
        host.resume();
        if(lost){
          assert.deepEqual(host.state(),lost.state);
          assert.deepEqual(host.view(),lost.view);
          lost=null;step='recovered';
        }
      }else{
        assert.equal(q.op,'choose');
        assert.match(q.operation,/^[0-9a-f]{32}$/);
        assert(!ops.has(q.operation));ops.add(q.operation);
        step=host.choose(q.stamp,q.choice,q.operation).kind;
      }
      const view=host.view(),s=host.state();
      assert.doesNotMatch(JSON.stringify(view),/binding|approval|frames|counterOffers|counterReview|sceneStamp/);
      history.push({step,dropped:drop,revision:view.revision,actor:view.actor,turn:s.turn.active,
        actions:s.turn.actions,reactions:s.turn.reactions,offers:view.actions.map(a=>a.label),
        slots:[remaining(s,actor,6),remaining(s,other,4),remaining(s,actor,3)],
        state:digest(s),view:digest(view)});
      if(drop){
        assert.equal(q.op,'choose');
        lost=structuredClone({state:s,view});drop=false;
        return null;
      }
      return {status:'ok',view};
    }catch(e){errors.push(e.message);return {status:'denied'}}
  });
  await page.addInitScript(({play,large})=>{
    localStorage.setItem('andnd.campaign.bookmarks.1',JSON.stringify([play]));
    localStorage.setItem('andnd.display.1',JSON.stringify({large,still:true}));
    window.ZeroLink={ready:()=>true,cancel(){},send(id,body){
      window.relay(JSON.parse(body)).then(reply=>window.andndZeroReply(id,reply?JSON.stringify({...reply,id}):''));
      return true;
    }};
  },{play,large:width===320});
  const button=name=>page.getByRole('button',{name,exact:true});
  async function settled(){
    await page.waitForFunction(()=>CampaignApp.screen==='sessionPlay');
    assert.deepEqual(errors,[]);
    assert(!drop&&!lost);
    assert.equal(host.state().turn.active,actor);
    assert(await page.evaluate(()=>document.querySelector('.ar-page').scrollWidth<=innerWidth+1));
    assert(await page.locator('button[id^="session-action-"]').evaluateAll(items=>items.every(b=>
      b.scrollWidth<=b.clientWidth+1&&b.scrollHeight<=b.clientHeight+1)));
  }
  async function tap(label,lose=false){
    const loc=button(label);
    if(!await loc.isVisible()){
      const group=page.locator('details.cp-powers');
      if(await group.count()&&!await group.evaluate(x=>x.open))await group.locator('summary').tap();
    }
    drop=lose;
    await loc.tap();
    await settled();
    if(lose)assert.equal(history.at(-1).step,'recovered');
  }
  async function shot(tag,loc){
    await loc.scrollIntoViewIfNeeded();
    assert(await loc.isVisible());
    if(!record)return;
    const file=key+'-'+tag+'.png';
    const data=await page.screenshot({path:path.join(out,file),animations:'disabled'});
    shots[file]={sha256:sha(data),history:history.length-1};
  }
  const initial=structuredClone(host.state());
  const expected=structuredClone(initial.casters);
  const paid=(id,n)=>{expected[id].pools['slot-'+n].remaining--};
  const verify=(seat,actions)=>{
    assert.equal(host.view().actor,seat);
    assert.equal(host.state().turn.actions,actions);
    assert.deepEqual(host.state().casters,expected);
  };
  const counter=(id,n)=>'Counterspell · Slot '+n+' · '+remaining(host.state(),id,n)+' left';
  try{
    await page.goto(url);await page.waitForFunction(()=>DMConnect.linked());
    await page.locator('#session-resume-0').tap();await settled();
    verify(actor,1);
    const fly=host.view().actions.find(a=>a.label.startsWith('Fly · ')).label;
    assert.match(fly,/Slot 6/);
    await tap(fly);verify(actor,1);
    await tap('Confirm · '+fly,!decline);
    paid(actor,6);verify(other,0);
    const four=counter(other,4);
    assert(await button(four).isVisible());
    assert(await button('Decline reaction').isVisible());
    if(decline){
      await tap('Decline reaction',true);verify(actor,0);
      assert.deepEqual(host.state().turn.reactions,initial.turn.reactions);
      assert.deepEqual(host.state().last.rolls,[]);
      await shot('resumed',page.locator('.ar-page'));
    }else{
      await shot('first',button(four));
      const saved=structuredClone(host.state()),labels=host.view().actions.map(a=>a.label);
      await tap(four);verify(other,0);
      assert(await button('Confirm · '+four).isVisible());
      if(width===320)assert(await page.evaluate(()=>window.briarBack()));
      else await page.locator('#areaBack').tap();
      await settled();verify(other,0);
      assert.deepEqual(host.state(),saved);
      assert.deepEqual(host.view().actions.map(a=>a.label),labels);
      await tap(four);verify(other,0);
      await shot('review',button('Confirm · '+four));
      await tap('Confirm · '+four,true);
      paid(other,4);verify(actor,0);
      assert.deepEqual(host.state().turn.reactions,{[actor]:true,[other]:false});
      const three=counter(actor,3);
      await shot('second',button(three));
      await tap(three);verify(actor,0);
      await tap('Confirm · '+three,true);
      paid(actor,3);verify(actor,0);
      assert.deepEqual(host.state().turn.reactions,{hero:false,ally:false});
      assert.deepEqual(host.state().last.rolls,[{sides:20,value:10}]);
    }
    assert(!host.state().interrupt&&!host.state().counterReview);
    assert.equal(host.state().effects.filter(e=>e.spell==='fly'&&e.caster===actor).length,1);
    assert.equal(history.filter(row=>row.step==='recovered').length,decline?1:3);
    assert.deepEqual(errors,[]);
    console.log('PASS',key,'lost replies recovered, one payment per accepted cast');
    return {width,height,large:width===320,actor,decline,history,shots};
  }catch(e){
    console.error(key,history.at(-1),errors);
    throw e;
  }finally{await page.close();host.close()}
}
(async()=>{
  process.umask(0o077);
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-counter-phone-'));
  let browser;
  try{
    if(record)fs.mkdirSync(out,{recursive:true});
    const file=path.join(root,'campaign.html'),html=assemble(),runs=[];
    fs.writeFileSync(file,html);
    browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-gpu']});
    for(const actor of ['hero','ally'])for(const width of [320,390])for(const decline of [false,true]){
      const run=await walk(browser,pathToFileURL(file).href,root,width,actor,decline);
      if(width===390)assert.deepEqual(run.history,runs.find(r=>r.actor===actor&&r.decline===decline).history);
      runs.push(run);
    }
    if(record)fs.writeFileSync(path.join(out,'phone.json'),JSON.stringify({client:sha(html),
      test:sha(fs.readFileSync(__filename)),fixture:sha(fs.readFileSync(require.resolve('./spell-counter.cjs'))),
      chromium:browser.version(),runs},null,2)+'\n');
  }finally{await browser?.close();fs.rmSync(root,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
