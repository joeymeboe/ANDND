// Same assembled 0.51 page as the release. The disposable host in
// spell-joined deliberately has no campaign or live network connections.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {play,sources,rules,fixture,sequence,digest}=require('./spell-joined.cjs');
const {sha}=require('./spell-pilot.cjs');
const {assemble}=require('../game/build.cjs'),{chromium}=require('playwright');
const record=process.argv.includes('--screens');
const out=path.join(__dirname,'../evidence/production/spells/8.3/r3-joined');
async function walk(browser,url,root,width,seat,control){
  const height=width===320?568:844,errors=[],shots={};
  const h=fixture(path.join(root,seat+width),seat);
  const p=await browser.newPage({hasTouch:true,isMobile:true,offline:true,viewport:{width,height}});
  p.setDefaultTimeout(5000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>{if(r.url()!==url&&!/^(blob|data):/.test(r.url()))errors.push('network')});
  let lost=false,recovered=0;
  await p.exposeFunction('relay',q=>{
    if(q.op==='hello')return {status:'ready'};
    try{
      assert.equal(q.play,play);assert.equal(q.width,width);
      if(lost)assert.equal(q.op,'resume');
      if(q.op==='resume'){
        h.resume();
        if(lost){recovered++;lost=false}
      }else{
        assert.equal(q.op,'choose');
        const cmd=h.choose(q.stamp,q.choice,q.operation);
        if(cmd.kind==='cast'){
          const id=cmd.ticket.approval.id;
          if(id==='detect-magic'){h.elapsed(300);h.resume();h.elapsed(306)}
          if(['fire-bolt','resistance','detect-magic'].includes(id)){lost=true;return null}
        }
      }
      return {status:'ok',view:h.view()};
    }catch(e){errors.push(e.message);return {status:'denied'}}
  });
  await p.addInitScript(({play,large})=>{
    localStorage.setItem('andnd.campaign.bookmarks.1',JSON.stringify([play]));
    localStorage.setItem('andnd.display.1',JSON.stringify({large,still:true}));
    window.ZeroLink={ready:()=>true,cancel(){},send(id,body){
      window.relay(JSON.parse(body)).then(reply=>window.andndZeroReply(id,reply?JSON.stringify({...reply,id}):''));
      return true;
    }};
  },{play,large:width===320});
  async function show(name='Play'){
    await p.waitForFunction(n=>CampaignApp.screen==='session'+n,name);
    assert.deepEqual(errors,[]);
    assert(await p.evaluate(()=>document.querySelector('.ar-page').scrollWidth<=innerWidth+1));
  }
  async function shot(tag,loc){
    await loc.scrollIntoViewIfNeeded();
    assert(await loc.isVisible());
    if(record){
      const name=width+'-'+seat+'-'+tag+'.png';
      shots[name]=sha(await p.screenshot({path:path.join(out,name),animations:'disabled'}));
    }
  }
  async function tap(prefix,tag){
    const opener=p.locator('details.cp-powers');
    if(await opener.count()&&!await opener.evaluate(x=>x.open))await opener.locator('summary').tap();
    const btn=p.getByRole('button',{name:new RegExp('^'+prefix)});
    if(tag)await shot(tag,btn);
    await btn.tap();await show();
  }
  async function sheet(label,tag){
    await p.locator('#session-journal').tap();await show('Journal');
    await shot(tag,p.getByText(label));
    await p.locator('#areaBack').tap();await show();
  }
  try{
    await p.goto(url);await p.waitForFunction(()=>DMConnect.linked());
    await p.locator('#session-resume-0').tap();await show();
    await tap('Bless');
    await p.locator('#areaBack').tap();await show();
    assert.equal(h.state().review,undefined);
    await tap('Bless');await tap('Confirm · Bless · Both adventurers · Slot 1','price');
    await tap('End turn');await tap('Fire Bolt');await tap('Confirm · Fire Bolt · Guardian · Cantrip','aim');
    assert.equal(recovered,1);
    await tap('Leave the encounter');await tap('Guidance');await tap('Replace Bless');
    await tap('Next action');await tap('Resistance');await tap('Keep Guidance');
    await sheet(/^Guidance · concentrating · 54s left$/,'kept');
    await tap('Resistance');await tap('Replace Guidance · Cast Resistance','replace');
    assert.equal(recovered,2);
    await sheet(/^Resistance · concentrating · 60s left$/,'restored');
    await tap('Control wizard');await tap('Detect Magic');
    await tap('Confirm · Detect Magic · Self · Ritual · No slot · 10m 6s','ritual');
    assert.equal(recovered,3);
    await sheet(/^Detect Magic · concentrating · 600s left$/,'finished');
    assert.deepEqual(h.traces,control);
    assert.deepEqual(errors,[]);
    console.log('PASS',width,seat,h.traces.length,'decisions, Back, Keep, Replace, three lost replies, ritual restart');
    return {seat,width,height,shots,recovered,trace:digest(h.traces)};
  }catch(e){
    console.error('Pilot stopped',h.view().revision,h.view().actions,errors);throw e;
  }finally{await p.close();h.close()}
}
(async()=>{
  process.umask(0o077);
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-joined-phone-'));
  let browser;
  try{
    if(record)fs.mkdirSync(out,{recursive:true});
    const file=path.join(root,'campaign.html'),html=assemble(),runs=[],traces={};
    fs.writeFileSync(file,html);
    browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-gpu']});
    for(const seat of ['hero','ally']){
      const h=fixture(path.join(root,'control'+seat),seat);
      try{traces[seat]=sequence(h,false)}finally{h.close()}
      for(const width of [320,390])runs.push(await walk(browser,pathToFileURL(file).href,root,width,seat,traces[seat]));
    }
    if(record)fs.writeFileSync(path.join(out,'pilot.json'),JSON.stringify({client:sha(html),
      test:sha(fs.readFileSync(__filename)),rules,sources,chromium:browser.version(),traces,runs},null,2)+'\n');
  }finally{await browser?.close();fs.rmSync(root,{force:true,recursive:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
