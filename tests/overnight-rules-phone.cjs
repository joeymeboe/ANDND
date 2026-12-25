'use strict';
// Single real release64a paired journey. Only the Android transport is doubled.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const compare=process.argv[2]==='--compare';
const root=require('../campaign/mapmaking/v2/release/manage.cjs').release(compare?(process.argv[3]||'release65b'):'release64a');
const frozen=name=>require(path.join(root,'campaign',name+'.cjs'));
const {playReply}=frozen('session-zero44'),desktop=frozen('session-desktop40'),house=frozen('dm-house43');
const {Characters:C}=frozen('game-runtime'),journal=frozen('session-journal40');
let phase='start';
(async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rules-phone-')),dir=path.join(tmp,'journal');
 let browser,db,store,v,play;
 const open=()=>{db=desktop.openCampaigns(dir,house.open(),C.house43);store=journal.open(dir)};
 const close=()=>{store?.close();db?.close()};
 const read=()=>store.read(play).snapshot.state.play;
 const errors=[],calls=[];
 try{
   const file=path.join(tmp,'app.html');
   if(compare&&!process.argv[3])fs.writeFileSync(file,require('../game/build.cjs').assemble());
   else fs.copyFileSync(path.join(root,'ANDND-Play.html'),file);
   open();
   browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--mute-audio','--disable-background-networking']});
   const p=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width:320,height:640}});
   p.setDefaultTimeout(4500);p.on('pageerror',e=>errors.push(e.name));
   await p.exposeFunction('fixture',(id,q)=>{
     if(q.op==='hello'){
       assert.equal(q.ruleEffects,1);assert(db.ruleEffects);
       return {id,status:'ready',rules:1,ruleEffects:1};
     }
     if(play)assert.equal(play,q.play);
     calls.push(q.op);play=q.play;
     const reply=JSON.parse(playReply(db,id,q));v=reply.view;return reply;
   });
   await p.addInitScript(()=>{
     window.localAndroid=true;window.views=0;
     window.ZeroLink={ready:()=>true,cancel(){},send(id,raw){
       fixture(id,JSON.parse(raw)).then(r=>{if(r.view)window.views++;window.andndZeroReply(id,JSON.stringify(r))});
       return true;
     }};
   });
   const el=k=>p.locator('#session-'+k),tap=k=>el(k).tap();
   const screen=name=>p.waitForFunction(k=>CampaignApp.screen==='session'+k,name);
   const boot=async()=>{await p.goto(pathToFileURL(file).href);await p.waitForFunction(()=>DMConnect.ruleEffects)};
   const fit=async()=>assert(await p.evaluate(()=>[...document.querySelectorAll('.ar-page')].every(e=>e.scrollWidth<=e.clientWidth+1)));
   const advance=async k=>{
     const before=await p.evaluate(()=>views);
     await tap(k);await p.waitForFunction(n=>views===n+1&&CampaignApp.screen==='sessionPlay',before);
   };
   const pick=async(re,expected)=>{
     const i=v.actions.findIndex(a=>re.test(a.label));assert(i>=0,String(re));
     const key='action-'+i;
     if(!await el(key).isVisible())await p.locator('.cp-powers summary').tap();
     if(expected)assert.match(await el(key).innerText(),expected);
     await advance(key);
   };
   const flag=k=>'rules-value-'+k;
   const ritual=/^Detect Magic.*Ritual/,quick=/Ritual · 1 action \(6s\) · no slot/;
   phase='pair';await boot();await tap('new');await tap('optional-rules');
   assert.match(await p.locator('#rules-desc-extendedBuffs').innerText(),/first fight/);
   await tap(flag('extendedBuffs'));await tap('rules-apply');
   await tap('fighter');await tap('preview');await screen('Review');await advance('start');
   assert.equal(v.actor,'hero');assert.equal(v.rulePreferences.values.extendedBuffs,true);
   phase='companion';await pick(/^Control /);
   assert.equal(v.actor,'ally');assert.equal(v.role,'wizard');
   for(let i=0;i<3&&!v.actions.some(a=>ritual.test(a.label));i++){
     await pick(/^Go /);await pick(/^Confirm/);
   }
   if(compare){
     for(const width of [320,390]){
       await p.setViewportSize({width,height:width===320?640:844});
       const baseline=read(),labels=v.actions.filter(a=>a.verb==='ability').map(a=>a.label);
       const n=labels.findIndex(t=>ritual.test(t));
       assert(n>=0&&labels.length>1,JSON.stringify(labels));
       const other=labels.findIndex(s=>/^Detect Magic\b/.test(s)&&!ritual.test(s)&&/slot/i.test(s)&&!/no slot/i.test(s));
       assert(other>=0&&labels[other]!==labels[n], 'Missing distinct Detect Magic payment at '+width+' px');
       const select=async i=>{
         const item=el('quote-'+i),group=item.locator('..');
         if(!await item.isVisible())await group.locator('summary').tap();
         await item.tap();await fit();
         assert.equal(await el('quote-detail').locator('p').textContent(),labels[i]);
         assert.equal(await item.getAttribute('aria-pressed'),'true');
       };
       for(const journal of [false,true]){
         const before=calls.length;
         phase=width+(journal?' journal':' menu');
         if(journal){await tap('journal');await tap('journal-compare')}
         else{
           if(!await el('compare').isVisible())await p.locator('.cp-powers summary').tap();
           await tap('compare');
         }
         await screen('Compare');await fit();
         assert.deepEqual(await p.locator('[id^=session-quote-][data-area]').allTextContents(),labels);
         await select(other);await select(n);
         assert.equal(calls.length,before);
         if(journal){
           await advance('quote-use');assert(v.pending);
           const confirm=v.actions.find(a=>a.verb==='confirm');
           assert.equal(confirm.label,'Confirm · '+labels[n]);
           await p.locator('#areaBack').tap();await screen('Compare');
         }
         await p.locator('#areaBack').tap();await screen(journal?'Journal':'Play');
         if(journal){await p.locator('#areaBack').tap();await screen('Play')}
         assert.equal(v.actor,'ally');assert.deepEqual(read().sheets,baseline.sheets);
         assert.equal(read().clock,baseline.clock);
       }
       console.log('PASS comparison',width,'offers',labels.length,'same spell alternative',other>=0);
     }
     assert.deepEqual(errors,[]);return;
   }
   phase='standard cost';await pick(ritual,/10m 6s · no slot/);await pick(/^Cancel/);
   phase='toggle';await tap('optional-rules');
   assert.equal(await el(flag('extendedBuffs')).getAttribute('aria-pressed'),'true');
   assert.match(await p.locator('#rules-desc-quickRitual').innerText(),/6 seconds/);
   await tap(flag('quickRitual'));await fit();await advance('rules-apply');
   assert(v.rulePreferences.values.quickRitual&&v.rulePreferences.values.extendedBuffs);
   const before=read();
   phase='cancel';await pick(ritual,quick);await fit();
   assert.match(await el('action-'+v.actions.findIndex(a=>a.verb==='confirm')).innerText(),quick);
   await pick(/^Cancel/);
   assert.equal(read().clock,before.clock);
   assert.deepEqual(read().sheets,before.sheets);
   phase='pending';await pick(ritual,quick);
   close();open();await p.setViewportSize({width:390,height:844});await boot();await advance('resume-0');
   assert.equal(v.actor,'ally');assert(v.pending);
   phase='confirm';await pick(/^Confirm/,quick);
   const after=read();
   assert.equal(after.clock-before.clock,6);
   assert.deepEqual(after.sheets.ally.slots,before.sheets.ally.slots);
   assert.equal(after.senses[0].waiting,1);assert.equal(after.senses[0].caster,'ally');
   const journalCheck=async()=>{
     await tap('journal');await screen('Journal');await fit();
     assert.match(await p.locator('main').innerText(),/Detect Magic.*until combat or rest/i);
     await p.locator('#areaBack').tap();await screen('Play');
   };
   phase='journal';await journalCheck();await pick(/^Control /);
   assert.equal(v.actor,'hero');assert(!v.sheet.effects.some(x=>x.includes('Detect Magic')));
   phase='off';await tap('optional-rules');await tap(flag('extendedBuffs'));await tap(flag('quickRitual'));
   await advance('rules-apply');await pick(/^Control /);
   const saved=read();close();open();await boot();await advance('resume-0');
   phase='resume';assert.equal(v.actor,'ally');assert.deepEqual(read(),saved);
   assert(!v.rulePreferences.values.extendedBuffs&&!v.rulePreferences.values.quickRitual);
   await journalCheck();
   assert.equal(calls.filter(x=>x==='rules').length,2);assert.deepEqual(errors,[]);
   console.log('PASS release64a 320 → 390, creation, companion costs, cancel, pending resume, commit, recipient journal, opt-out, cold resume');
 }finally{await browser?.close();close();fs.rmSync(tmp,{recursive:true,force:true})}
})().catch(e=>{console.error('HOLD',phase,e.name,e.stack.match(/overnight-rules-phone.cjs:\d+/g));process.exitCode=1});
