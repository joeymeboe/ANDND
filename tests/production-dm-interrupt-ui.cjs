// Exercise only public built-in fixtures in a disposable offline WebView surrogate.
// The encrypted folder and service are synthetic. Actual usage limits persist on disk.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {execFileSync}=require('node:child_process');
const {usage}=require('../campaign/dm-usage.cjs');
const {serve}=require('../campaign/dm-desktop.cjs');
const {DMLink:L}=require('../campaign/game-runtime.cjs');
const {chromium}=require('playwright');
const documentURL=pathToFileURL(path.resolve('ANDND-Play.html')).href;
const envelope=({operation,session})=>({operation,session,input:8192,output:96});

async function journey(browser,mode,width){
  const story=mode==='story',height=width===340?660:844;
  const p=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,offline:true});
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-public-allowance-'));
  const pairing=L.token().slice(0,32),key=await L.pairing(pairing);
  const errors=[],commits=[],delayed=[];
  let ledger=usage({directory,maxTotalRequests:3}),server,inbox='',outbox='',state='offline',
    calls=0,aborts=0,reviews=0,late='',stale='',reads=0,owner,phase='start';
  p.setDefaultTimeout(10500);
  p.on('pageerror',()=>errors.push('page'));
  p.on('request',r=>{if(r.url()!==documentURL&&!/^(blob|data):/.test(r.url()))errors.push('outside')});
  const box={read:()=>inbox,write:text=>{
    if(state==='lose'&&calls===3)late=text;
    else outbox=text;
  }};
  const host={
    quote(details){
      assert.equal(details.mode,mode);
      return {model:'local-fixture',mode,allowance:ledger.quote(envelope(details))};
    },
    async rank({request:q,review,consent},signal){
      assert.equal(consent,'one-paid-request');
      assert.equal(q.mode,mode);
      const ticket=ledger.reserve(envelope(q),review.allowance);
      calls++;
      if(state==='hang'){
        await new Promise(resolve=>signal.addEventListener('abort',resolve,{once:true}));
        aborts++;ledger.finish(ticket,{status:'cancelled'});
        return {status:'cancelled'};
      }
      if(state==='missing'){
        ledger.finish(ticket,{status:'failed'});
        return {status:'unavailable'}; // No credential source exists in this test.
      }
      const row=q.choices.find(c=>story?c.label==='Climb the ladder':/^Engage /.test(c.label));
      assert(row);
      ledger.finish(ticket,{status:'ok',inputTokens:20,outputTokens:8});
      return {status:'suggest',index:row.index};
    }
  };
  const restart=enabled=>{
    server?.close();
    server=serve({box,key,host:enabled?host:null});
  };
  async function deliver(text){inbox=text;await server.poll()}
  const slot=()=>p.evaluate(()=>AreaUI.vault.current);
  const text=p.locator(story?'#areaText':'#sqText');
  const entry=story?'#desktopDM':'[data-dm=desktop]';
  const sheet=p.locator('dialog.dm-connect');
  const tap=async css=>{await p.locator(css).first().tap();assert.deepEqual(errors,[])};
  const press=name=>sheet.getByRole('button',{name,exact:true}).tap();
  const title=name=>sheet.getByRole('heading',{name,exact:true}).waitFor();
  const until=async fn=>{
    for(let n=0;n<120;n++){if(fn())return;await p.waitForTimeout(35)}
    assert.fail('Expected event missing');
  };
  const advance=ms=>p.evaluate(n=>window.testTime+=n,ms);
  const background=()=>p.evaluate(()=>{
    Object.defineProperty(document,'hidden',{value:true,configurable:true});
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const fixture=story?['Head up to the lookout','Approach the pier','Head up toward the lookout','Approach a distant pier']:
    ['Go challenge the beast','Go challenge that beast','Go challenge another beast','Go challenge a beast'];
  let draft=fixture[0];
  const check=async()=>{
    await sheet.waitFor({state:'detached'});
    assert.equal(await text.inputValue(),draft);
    const s=await slot();
    assert.deepEqual(s.play,owner.play);assert.deepEqual(s.board,owner.board);
    assert.equal(story?s.draft:s.tacticalDraft.text,draft);
    if(!story){assert(!s.tacticalDraft.pending);assert.equal(s.tacticalDraft.actor,'hero')}
    assert(!JSON.stringify(s).includes(pairing));
    assert.deepEqual(errors,[]);
  };
  const open=async(value=draft)=>{
    draft=value;await text.fill(draft);
    await tap(entry);
  };
  async function pair(status){
    await title('Link desktop');
    await p.evaluate(s=>window.testPicker=s,status);
    await sheet.locator('input').fill(pairing);await press('Choose shared folder');
  }
  async function review(count){
    await title('Review request');
    assert.match(await sheet.innerText(),new RegExp(count+' left for this play'));
    assert.match(await sheet.innerText(),new RegExp(count+' left on desktop'));
    assert.equal(await sheet.locator('.link-phrase').innerText(),draft);
    assert(await sheet.evaluate(el=>el.open&&
      el.getBoundingClientRect().right<=innerWidth+1&&el.getBoundingClientRect().left>=-1));
    assert(await sheet.evaluate(el=>document.activeElement===el.querySelector('.link-back')));
  }
  async function approve(double=false){
    await p.waitForTimeout(430);
    const button=sheet.getByRole('button',{name:'Ask OpenAI once',exact:true});
    await button.scrollIntoViewIfNeeded();
    const b=await button.boundingBox();
    await button.tap();
    if(double)await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
  }
  async function fallback(pattern){
    await title('Keep playing offline');
    assert.match(await sheet.innerText(),pattern);
    assert(await sheet.evaluate(el=>document.activeElement===el.querySelector('.link-back')));
    await press('Return to Ask DM');await check();
  }
  try{
    restart(false);
    await p.exposeFunction('testExchange',async wire=>{
      if(!wire){reads++;return delayed.length?delayed.shift():outbox}
      const packet=await L.open(key,'ask',wire);
      if(packet.kind==='review'){
        reviews++;
        assert.deepEqual(Object.keys(packet).sort(),['fingerprint','id','kind','mode','operation','session','version']);
      }
      if(packet.kind==='commit')commits.push(wire);
      await deliver(wire);return '';
    });
    await p.addInitScript(()=>{
      const nativeNow=Date.now;
      window.testTime=0;Date.now=()=>nativeNow()+window.testTime;
      const draw=crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues=a=>a instanceof Uint32Array&&a.length===1?(a[0]=3,a):draw(a);
      let connected=false;
      const io=(id,data)=>window.testExchange(data).then(wire=>{
        if(!data)window.previousRead=id;
        window.dmFolderDone(id,'ok',wire);
      });
      window.DMFolder={
        choose(){
          const status=window.testPicker;connected=status==='ok';
          setTimeout(()=>window.dmFolderPicked(status),1);return true;
        },
        ready:()=>connected,forget:()=>connected=false,
        read(id){io(id,'');return true},write(id,data){io(id,data);return true}
      };
    });
    await p.goto(documentURL);
    await tap('#beginQuest');await tap('#pause');await tap('#adventures');
    await tap(story?'#ferry':'#beacon');await tap(story?'#areaAsk':'[data-sq=ask]');
    owner=await slot();
    phase='picker denial';
    await open();await pair('error');
    await sheet.getByText(/Choose a local subfolder/).waitFor();
    await pair('cancel');await sheet.getByText(/Folder selection cancelled/).waitFor();
    assert.equal(reviews,0);
    await p.evaluate(()=>window.briarBack());await check();
    phase='offline host';
    await open();await pair('ok');await fallback(/offline mode/);
    stale=outbox;
    restart(true);
    phase='reversed and incomplete replies';
    state='ready';
    delayed.push(stale,stale.slice(0,-7),inbox);
    await open();await review(3);
    assert.equal(delayed.length,0);
    await p.keyboard.press('Tab');
    assert(await sheet.evaluate(el=>el.contains(document.activeElement)&&document.activeElement.textContent==='Ask OpenAI once'));
    await p.setViewportSize({width:height,height:width});
    await press('Disconnect desktop');await check();
    assert.equal(await p.evaluate(()=>DMFolder.ready()),false);
    await p.setViewportSize({width,height});
    phase='review expiry';
    await open();await pair('ok');await review(3);
    await advance(31000);await approve();await fallback(/expired.*Nothing was sent/);
    assert.equal(ledger.audit().attempts,0);
    assert.equal(commits.length,0);
    phase='double tap approval';
    state=width===340?'suggest':'missing';
    await open();await review(3);await approve(true);
    if(state==='suggest'){
      await title('Suggested action');
      assert.match(await sheet.locator('.link-phrase').innerText(),story?/Climb the ladder/:/^Engage /);
      await press('Keep editing');await check();
    }else await fallback(/unavailable.*attempt may count/);
    assert.equal(calls,1);assert.equal(commits.length,1);
    phase='background abort';
    state='hang';
    await open(fixture[1]);await review(2);await approve();
    await until(()=>calls===2);
    assert.equal(ledger.audit().outcomes.pending,1);
    await background();await check();
    await until(()=>aborts===1);assert.equal(ledger.audit().outcomes.cancelled,1);
    phase='last approval and missing answer';
    state='lose';
    await open(fixture[2]);await review(1);await approve();
    const beforeReads=reads;
    await until(()=>late&&reads>beforeReads);
    const result=await L.open(key,'reply',late);
    assert.equal(result.kind,'result');assert.equal(result.value.status,'suggest');
    await advance(46000);await fallback(/attempt may count.*nothing will be retried/i);
    assert.equal(calls,3);assert.equal(commits.length,3);
    const lastAudit=ledger.audit();
    assert.equal(lastAudit.attempts,3);assert.equal(lastAudit.reservedInput,24576);
    assert.equal(lastAudit.reservedOutput,288);assert.equal(lastAudit.outcomes.pending,0);
    assert.equal(lastAudit.outcomes.failed,width===390?1:0);
    phase='host restart and delayed commit replay';
    server.close();
    const independent=execFileSync(process.execPath,['-e',
      'process.stdout.write(JSON.stringify(require(process.argv[1]).usage({directory:process.argv[2]}).audit()))',
      require.resolve('../campaign/dm-usage.cjs'),directory],{env:{},encoding:'utf8'});
    assert.deepEqual(JSON.parse(independent),lastAudit);
    ledger=usage({directory});state='ready';restart(true);
    for(const wire of [...commits].reverse())await deliver(wire);
    assert.equal(calls,3);
    delayed.push(stale);
    await open();await fallback(/already submitted/);
    await open(fixture[3]);await fallback(/exhausted/);
    phase='offline action and late answer';
    const local=story?'I climb':'I go to Watch room!';
    await text.fill(local);await tap(story?'#sendDM':'[data-dm=send]');
    await tap(story?'#choice-0':'[data-dm=confirm]');
    if(!story)await p.waitForFunction(()=>AreaUI.vault.current.board.floor==='room');
    const done=await slot();
    if(story){
      assert.equal(done.play.at.hero,'place.loft');assert.equal(done.play.pending,null);
      assert.equal(done.play.revision,owner.play.revision+2);
    }else{
      assert.equal(done.board.arrivals,1);assert(done.board.revision>owner.board.revision);
      assert.equal(done.tacticalLog.length,1);
    }
    await p.evaluate(data=>window.dmFolderDone(window.previousRead,'ok',data),late);
    await p.waitForTimeout(520);
    assert.deepEqual(await slot(),done);assert.equal(calls,3);
    assert.deepEqual(ledger.audit(),lastAudit);
    await p.reload();await p.waitForFunction(()=>!!globalThis.AreaUI?.vault?.current||typeof AreaUI!=='undefined'&&!!AreaUI.vault?.current);
    assert.deepEqual(await slot(),done);assert.equal(commits.length,3);
    assert.equal(owner.play.actor,done.play.actor);
    assert.deepEqual(errors,[]);
    console.log('PASS',mode,width,'picker denial and cancel, offline host, stale/truncated/reflected messages, rotation, disconnect, expiry,',
      width===340?'suggestion':'missing credential simulation',
      'double tap charged once, background abort, lost final reply, restart, duplicate and budget refusal, editable draft, offline commit and reload');
    console.log('PASS',mode,width,'focus retained through every review and refusal. 3 attempts, 24576 input and 288 output reserved, 1 cancelled, 0 pending, 0 external requests.',
      story?'Story revision +2, one crossing.':'One board arrival and one local receipt.');
  }catch(error){
    // Never put pairing material, slot data or transport bytes into diagnostics.
    const frame=error.stack?.split('\n').find(s=>s.includes('production-dm-interrupt-ui.cjs:'));
    console.error('FAIL',mode,width,phase,error.name,frame?.match(/cjs:(\d+)/)?.[1]);
    throw Error('Offline interaction failed');
  }finally{
    server?.close();await p.close();
    fs.rmSync(directory,{recursive:true,force:true});
  }
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
    args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    for(const width of [340,390]){
      const runs=await Promise.allSettled(['story','tactical'].map(mode=>journey(browser,mode,width)));
      assert(runs.every(x=>x.status==='fulfilled'));
    }
  }finally{await browser.close()}
})().catch(()=>{process.exitCode=1});
