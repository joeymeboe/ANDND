// Browser payload upgrade only. No APK installation, Android process, physical
// device, external folder, credentials, provider or live player data.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {createHash}=require('node:crypto'),{execFileSync}=require('node:child_process');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),asset='ANDND-Play.html';
const selected=process.argv.slice(2).filter(a=>a.startsWith('--candidate')||a==='--previous');
assert.ok(selected.length<=1 && (!selected.length||/^(--previous|--candidate(22|23|24|25|26|27))$/.test(selected[0])),'Choose one pinned release');
const target=selected[0]==='--previous'?'0.21':selected.length?'0.'+selected[0].slice(11):'0.23';
const staged=process.argv.includes('--staged');
const modern=staged||['0.25','0.26','0.27'].includes(target);
const start=staged?'0.24':({'0.27':'0.26','0.26':'0.25','0.25':'0.24'}[target]||'0.20');
assert.ok(!staged||selected.length===0,'Use the staged build or a pinned target');
const pins=require('./production-dm-releases.cjs');
assert.ok(staged||pins[target],'The final signing record has not been pinned for that version');
const sum=bytes=>createHash('sha256').update(bytes).digest('hex');
function unpack(version,target){
  const base='ANDND-'+version,apk=path.join(root,base+'.apk'),[apkHead,htmlHead]=pins[version];
  const manifest=fs.readFileSync(path.join(root,base+'-SHA256.txt'),'utf8').trim();
  assert.equal(manifest,apkHead+'  '+base+'.apk\n'+htmlHead+'  '+asset);
  assert.equal(sum(fs.readFileSync(apk)),apkHead);
  const fd=fs.openSync(target,'wx',0o600);
  try{
    execFileSync('/usr/bin/unzip',['-p',apk,'assets/'+asset],{env:{},stdio:['ignore',fd,'ignore']});
  }finally{fs.closeSync(fd);}
  const bytes=fs.readFileSync(target);
  assert.equal(sum(bytes),htmlHead);
  assert.ok(bytes.includes('ANDND · '+version));
}
(async()=>{
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-public-web-'));
  const file=path.join(temp,asset),next=path.join(temp,'update.html');
  let browser;
  try{
    unpack(start,file);
    if(staged){
      // Compile the public source snapshot outside the checkout. Never touch a release.
      const work=path.join(temp,'reader');
      fs.mkdirSync(work);
      fs.cpSync(path.join(root,'game'),path.join(work,'game'),{recursive:true});
      for(const item of ['android/AndroidManifest.xml','campaign/square.json','campaign/lockhouse-map.json',
          'campaign/lockhouse-story.json',...['talk-p','talk-l','walk-p','hero','wolf'].map(k=>'views/'+k+'.png')]){
        fs.mkdirSync(path.join(work,path.dirname(item)),{recursive:true});
        fs.copyFileSync(path.join(root,item),path.join(work,item));
      }
      execFileSync(process.execPath,['game/build.cjs'],{cwd:work});
      fs.copyFileSync(path.join(work,asset),next);
      console.log('Staged source HTML SHA-256',sum(fs.readFileSync(next)));
    }else unpack(target,next);
    const url=pathToFileURL(file).href;
    browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
      args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
    const ctx=await browser.newContext({isMobile:true,hasTouch:true,offline:true,viewport:{width:360,height:740}});
    const errors=[],writes=[],reads=[];
    const code='d216'.repeat(8),draft='Head up to the lookout';
    const spoken='I promise Tess to bring the blue crocus.';
    const pending='I promise Tess to mend the orange sail.';
    let phase='before';
    await ctx.exposeFunction('auditFolder',kind=>{
      if(kind==='read')reads.push(phase);
      else writes.push([phase,kind]);
    });
    await ctx.addInitScript(fake=>{
      // Deliberately keep ready=true across pages. Only the in-memory pairing
      // can grant access. Never issue a challenge, quote or response.
      window.DMFolder={
        ready:()=>true,forget:()=>{},
        choose:()=>{setTimeout(()=>window.dmFolderPicked('ok'),1);return true;},
        read:()=>{window.auditFolder('read').then(()=>window.heldForUpgrade=true);return true;},
        write:(id,wire)=>{
          (async()=>{
            const data=await DMLink.open(await DMLink.pairing(fake),'ask',wire);
            const names=Object.keys(data).sort().join(',');
            const kind=data.kind==='review'&&data.version===2&&data.mode==='story'&&
              names==='fingerprint,id,kind,mode,operation,session,version'?'review':
              data.kind==='offer'&&names==='fingerprint,id,kind'?'offer':data.kind==='cancel'?'cancel':'unexpected';
            await window.auditFolder(kind);
            window.dmFolderDone(id,'ok','');
          })().catch(()=>window.auditFolder('invalid'));
          return true;
        }
      };
    },code);
    let page;
    async function launch(){
      page=await ctx.newPage();
      page.setDefaultTimeout(10000);
      page.on('pageerror',()=>errors.push('script'));
      page.on('request',req=>{if(!/^(file|data|blob):/.test(req.url()))errors.push('external');});
      page.on('console',m=>{if([code,draft,spoken,pending].some(x=>m.text().includes(x)))errors.push('private console');});
      await page.goto(url);
      assert.equal(page.url(),url);
    }
    const el=id=>page.locator('#'+id);
    const tap=id=>el(id).tap();
    const go=name=>el('areaRoot').getByRole('button',{name,exact:true}).tap();
    const screen=()=>page.waitForFunction(()=>AreaUI.screen==='read');
    const cold=async()=>{await page.reload();await screen();};
    const speak=async words=>{await tap('areaAsk');await el('areaText').fill(words);await tap('sendDM');await screen();};
    const fresh=async()=>{await tap('areaMenu');await tap('areaNew');await tap('areaFresh');await screen();};
    const select=async index=>{await tap('areaMenu');await tap('areaHome');await tap('resume-'+index);await screen();};
    const dialog=()=>page.locator('dialog.dm-connect');
    const heading=name=>dialog().getByRole('heading',{name,exact:true}).waitFor();
    const press=name=>dialog().getByRole('button',{name,exact:true}).tap();
    const snapshots=()=>page.evaluate(()=>AreaUI.vault.data.slots.map(b=>({
      slot:Area.hash(Area.canonical(b)),play:Area.hash(Area.canonical(b.play)),
      revision:b.play.revision,tick:b.play.tick,rolls:b.play.rolls.length
    })));
    const current=()=>page.evaluate(()=>AreaUI.vault.current.play);
    const privateCheck=()=>page.evaluate(code=>{
      const text=[localStorage,sessionStorage].map(s=>JSON.stringify(s)).join(' ');
      return !text.includes(code)&&!text.includes('one-paid-request');
    },code);
    await launch();
    await tap('beginQuest');await tap('pause');await tap('adventures');await tap('ferry');await screen();
    const base=await page.evaluate(()=>AreaUI.vault.data.slots.length-1);
    await go('Take brass token');
    const original=await snapshots();
    await fresh();
    await speak(spoken);await tap('choice-0');
    await go('Take brass token');await go('Show brass token to Tess');
    await speak('I climb');
    assert.equal((await current()).memory.filter(m=>m.text===spoken).length,1);
    await fresh();await speak(pending);
    assert.equal((await current()).pending.action.text,pending);
    await fresh();await tap('areaAsk');await el('areaText').fill(draft);
    await page.waitForFunction(text=>AreaUI.vault.current.draft===text,draft);
    const before=await snapshots();
    assert.equal(before.length,base+4);
    assert.deepEqual(before.slice(0,base+1),original);
    // Use independent, uninterrupted pre-upgrade game commands as the oracle.
    const predicted=await page.evaluate(base=>[base+1,base+2].map(i=>{
      const {area:a,play:s}=AreaUI.vault.data.slots[i];
      const result=AreaPlay.step(a,s,AreaPlay.request(a,s,{verb:'confirm'}));
      return Area.hash(Area.canonical(result));
    }),base);
    await tap('desktopDM');await heading('Link desktop');await dialog().locator('input').fill(code);
    await press('Choose shared folder');
    if(modern){
      // Protocol 2 first waits for an authenticated allowance quote. Interrupt
      // before receiving it. There must be no button to commit in this state.
      await heading('Checking desktop');
      assert.equal(await dialog().getByRole('button',{name:'Ask OpenAI once'}).count(),0);
    }else{
      await heading('Review request');
      await page.waitForTimeout(440); // Shipped double-tap guard is 400 ms.
      await press('Ask OpenAI once');await heading('Waiting for desktop');
    }
    await page.waitForFunction(()=>window.heldForUpgrade===true);
    assert.deepEqual(reads,['before']);
    const kind=modern?'review':'offer';
    assert.deepEqual(writes,[['before',kind]]);
    assert.ok(await privateCheck());assert.deepEqual(await snapshots(),before);
    await page.close();
    const ioBefore=writes.length;
    phase='after';
    fs.renameSync(next,file);
    await launch();await page.waitForFunction(()=>AreaUI.screen==='ask');
    if(!staged)assert.equal(await page.evaluate(n=>document.documentElement.outerHTML.includes('ANDND · '+n),target),true);
    const after=await snapshots();
    assert.deepEqual(after,before);
    assert.ok(await privateCheck());
    assert.equal(await el('areaText').inputValue(),draft);
    await tap('desktopDM');await heading('Link desktop');
    assert.equal(await dialog().locator('input').inputValue(),'');
    await press('Back');await tap('areaBack');
    await select(base+2);
    assert.equal((await current()).pending.action.text,pending);
    await tap('choice-0');await cold();
    assert.equal((await snapshots())[base+2].play,predicted[1]);
    assert.equal((await current()).memory.filter(m=>m.text===pending).length,1);
    await select(base+1);
    assert.equal((await current()).memory.filter(m=>m.text===spoken).length,1);
    await tap('choice-0');await cold();
    assert.equal((await current()).at.hero,'place.loft');
    const final=await snapshots();
    assert.equal(final[base+1].play,predicted[0]);
    assert.deepEqual(final.slice(0,base+1),original);
    assert.deepEqual(final[base+3],before[base+3]);
    for(const i of [base+1,base+2]){
      assert.equal(final[i].revision,before[i].revision+1);
      assert.deepEqual([final[i].rolls,final[i].tick],[before[i].rolls,before[i].tick]);
    }
    if(modern){
      await speak('Where am I?');
      const arrival=await current();
      assert.match(arrival.history.at(-1).line,/^Bell loft\./);
      assert.equal(arrival.history.at(-1).action.version,2);
      await cold();assert.deepEqual(await current(),arrival);
      await speak('I climb down');await tap('choice-0');await cold();
      await speak('Where am I?');
      assert.match((await current()).history.at(-1).line,/^Back at Pier\./);
      await speak('I climb');await tap('choice-0');await cold();
      await speak('Where am I?');
      assert.match((await current()).history.at(-1).line,/^Back at Bell loft\./);
      const changed=await snapshots();
      assert.deepEqual(changed.filter((_,i)=>i!==base+1),final.filter((_,i)=>i!==base+1));
      console.log('PASS first greeting, return by both openings, versioned conversation and cold reload on upgraded reader');
    }
    assert.equal(writes.length,ioBefore);
    assert.ok(writes.every(([when,k])=>when==='before'&&[kind,'cancel'].includes(k)));
    assert.deepEqual(reads,['before']);assert.deepEqual(errors,[]);assert.ok(await privateCheck());
    console.log('Scope ·',staged?'signed baseline and staged source':'signed release payloads','in isolated offline Chromium, 360 × 740. No native Android upgrade or install.');
    for(const [version,[apk,html]] of Object.entries(pins))if(version===start||(!staged&&version===target))console.log('PASS',version,'APK SHA-256',apk,'embedded HTML SHA-256',html);
    for(const [i,name] of ['unrelated','accepted words and next action','pending promise','typed draft'].entries())
      console.log('PASS',name,'identical before and after',after[base+i].slot);
    console.log('PASS unchanged origin · interrupted mock folder wait · fresh pairing required · no persisted code or consent');
    console.log('PASS two post-upgrade confirmations match',start,'predictions exactly after cold reloads · one revision each, zero extra rolls or ticks');
    console.log('PASS 1 simulated',kind,'· 0 commits, replays, external requests, credential lookups, provider calls or charges');
  }finally{await browser?.close();fs.rmSync(temp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
