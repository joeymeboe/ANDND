'use strict';
// One narrow phone run through the assembled UI and the new House adapter.
// The relay replaces transport only. No installed app or campaign data.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {assemble}=require('../game/build.cjs'),{chromium}=require('playwright');
const {play,fixture}=require('./spell-house.cjs');
(async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-house-spell-phone-'));
  let browser,f,last,lost=false,recovered=false;
  const errors=[];
  try{
    f=fixture(dir,false);last=f.initial();
    const file=path.join(dir,'campaign.html');fs.writeFileSync(file,assemble());
    browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-gpu']});
    const p=await browser.newPage({hasTouch:true,isMobile:true,offline:true,viewport:{width:320,height:568}});
    p.setDefaultTimeout(4500);
    p.on('pageerror',e=>errors.push(e.message));
    await p.exposeFunction('relay',packet=>{
      const {op,play,width,choice,stamp,operation}=packet;
      if(op==='hello')return {status:'ready'};
      try{
        const q=op==='resume'?{op,play,width}:{op,play,width,choice,stamp,operation};
        if(lost&&!recovered){assert.equal(op,'resume');f.reopen();recovered=true}
        const answer=f.request(q);
        assert.doesNotMatch(JSON.stringify(answer),/fieldHost|spellLedger|upper.test|guardian|localChoice|\bseed\b/);
        if(answer.text.includes('regained')&&!lost){last=answer;lost=true;return null}
        if(recovered&&op==='resume')assert.deepEqual(answer,last);
        last=answer;return {status:'ok',view:answer};
      }catch(e){errors.push(e.message);return {status:'denied'}}
    });
    await p.addInitScript(play=>{
      localStorage.setItem('andnd.campaign.bookmarks.1',JSON.stringify([play]));
      localStorage.setItem('andnd.display.1',JSON.stringify({large:true,still:true}));
      window.ZeroLink={ready:()=>true,cancel(){},send(id,body){
        window.relay(JSON.parse(body)).then(reply=>window.andndZeroReply(id,reply?JSON.stringify({...reply,id}):''));
        return true;
      }};
    },play);
    async function show(){
      await p.waitForFunction(()=>CampaignApp.screen==='sessionPlay');
      assert.deepEqual(errors,[]);
      assert(await p.evaluate(()=>document.querySelector('.ar-page').scrollWidth<=innerWidth+1));
    }
    async function tap(label){
      const details=p.locator('details.cp-powers');
      if(await details.count()&&!await details.evaluate(x=>x.open))await details.locator('summary').tap();
      await p.getByRole('button',{name:new RegExp('^'+label)}).tap();
      await show();
    }
    await p.goto(pathToFileURL(file).href);await p.waitForFunction(()=>DMConnect.linked());
    await p.locator('#session-resume-0').tap();await show();
    await tap('Guidance');await tap('Confirm · Guidance');
    await tap('Bless · Both adventurers');await p.locator('#areaBack').tap();await show();
    assert.equal(last.sheet.slots[0],2);assert.match(last.sheet.effects[0],/^Guidance/);
    await tap('Bless · Both adventurers');await tap('Replace Guidance · Cast Bless');
    assert.equal(last.sheet.slots[0],1);
    await tap('Cure Wounds · Echo');await tap('Confirm · Cure Wounds');
    assert(lost&&recovered);assert.match(last.text,/Echo regained 5 HP \(6\/6\)/);
    const s=f.snapshot();assert.equal(f.count(),1);
    assert.deepEqual(last.sheet.slots,[0,0,0]);assert.equal(s.fieldHost.sheets.ally.hp,6);
    assert.equal(s.clock,18);assert.equal(s.fieldHost.clock,18);
    assert.deepEqual(s.fieldHost.sheets.ally.slots,[2,0,0]);
    assert(!last.actions.some(a=>/Slot 1/.test(a.label)));
    await tap('Control Echo');
    assert.equal(last.actor,'ally');assert.deepEqual(last.sheet.slots,[2,0,0]);
    assert(last.actions.some(a=>a.label.startsWith('Detect Magic')&&a.label.includes('Ritual')));
    await p.locator('#session-journal').tap();
    await p.getByText('6 / 6 HP',{exact:false}).waitFor();
    await p.getByText('Bless · 48s left',{exact:true}).waitFor();
    await p.locator('#areaBack').tap();await show();
    await tap('Control Cora');assert.equal(last.actor,'hero');
    assert.equal(last.sheet.slots[0],0);assert.equal(f.snapshot().clock,18);
    console.log('PASS 320 large, real sheets, Back, replacement, capped heal, lost reply, resume, both seats and journal');
  }catch(e){console.error(errors,last?.revision,last?.actions);throw e}
  finally{await browser?.close();f?.close();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
