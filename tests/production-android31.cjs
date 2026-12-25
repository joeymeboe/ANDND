// Run only on an isolated Android 15 emulator. Android-controls pins both the
// installed byte stream and the dedicated fixture signer. Only a disposable local test folder. No provider.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process'),{setTimeout:pause}=require('node:timers/promises');
const {guard,launch,stop,runFixture,read,wait,rpc,touch}=require('./android-controls.cjs');
const [serial,apk]=process.argv.slice(2);
const {TEST_PHASE:phase,AVD31:dir}=process.env;
const adb=(...args)=>execFileSync(path.join(process.env.ANDROID_HOME,'platform-tools/adb'),['-s',serial,...args],{timeout:22000,maxBuffer:4096*1024});
const shell=(...args)=>adb('shell',...args).toString().trim();
const screen=k=>wait('AreaUI.screen==='+JSON.stringify(k));
const states=()=>read('AreaUI.vault.data.slots.map(s=>Area.hash(Area.canonical(s)))');
const active=()=>read('AreaUI.vault.current');
const board=()=>read('AreaUI.vault.current.board');
const marker=n=>path.join(dir,n);
const promise='I promise Tess to mend the orange sail.';
const dial=sel=>'(()=>{const pick='+JSON.stringify(sel)+';return document.querySelector(pick)||document.querySelector(".t-overlay > div")?.shadowRoot?.querySelector(pick)})()';
const focus=()=>read('(()=>{let n=document.activeElement;while(n.shadowRoot?.activeElement)n=n.shadowRoot.activeElement;return n.dataset.tac||n.dataset.sq||n.dataset.do||n.id||n.localName})()');
async function snapshot(name,ms=430){
 await pause(ms);
 fs.writeFileSync(marker(name+'.png'),adb('exec-out','screencap','-p'),{mode:0o600});
 console.log('VIEW',name,await read('AreaUI.screen'),await focus());
}
async function point(sel){
 const n=dial(sel);
 await wait('(()=>{const x='+n+';return !!x&&!x.disabled&&!!x.getClientRects().length})()');
 const pt=await read('(()=>{const x='+n+';x.scrollIntoView({block:"nearest",inline:"nearest"});const r=x.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()');
 return pt;
}
async function press(sel,keyboard=false){
 const where=await point(sel);
 if(!keyboard)await touch(where,310);
 else{
   a(await read('(()=>{const e='+dial(sel)+';e.focus();return e.getRootNode().activeElement===e})()'));
   shell('input','keyevent','KEYCODE_ENTER');await pause(350);
 }
}
const enter=sel=>press(sel,true);
async function cold(expected,view){
 await pause(2200);
 await stop();await screen(view);
 a.deepEqual(await states(),expected);
 console.log('PASS process restart',view,expected.length,'slot hashes unchanged');
}
async function prepare(){
 await screen('shelf');a.equal((await states()).length,0);
 await press('#ferry');await screen('read');await press('#areaAsk');await screen('ask');
 await read('document.querySelector("#areaText").focus();true');
 await rpc('Input.insertText',{text:promise});
 await wait('AreaUI.vault.current.draft==='+JSON.stringify(promise));
 await press('#sendDM');await screen('read');
 a.equal((await active()).play.pending.action.text,promise);
 const expected=await read('(()=>{const {area,play}=AreaUI.vault.current;return Area.hash(Area.canonical(AreaPlay.step(area,play,AreaPlay.request(area,play,{verb:"confirm"}))))})()');
 fs.writeFileSync(marker('expected'),expected,{flag:'wx',mode:0o600});
 const before=await states();
 await cold(before,'read');a.equal((await active()).play.pending.action.text,promise);
 await press('#areaMenu');await press('#areaHome');await screen('shelf');
 await press('#areaLibraryMenu');await press('#areaStill');
 await read('window.briarBack();true');await screen('shelf');
 await read('(()=>{const orig=crypto.getRandomValues.bind(crypto);crypto.getRandomValues=v=>{if(v instanceof Uint32Array&&v.length===1){delete crypto.getRandomValues;v[0]=1832;return v}return orig(v)};return true})()');
 await press('#beacon');await screen('board');await wait('!!document.querySelector(".sq-board canvas")');
 a.equal((await states())[0],before[0]);a.equal((await board()).startSeed,1832);
 await snapshot('explore');
 await enter('[data-sq=engage]');await wait('!!document.querySelector("[data-tac=spells]")');
 await snapshot('turn',800);
}
async function aim(){
 const slot=await board();a.equal(slot.battle.active,'hero');
 await enter('[data-tac=spells]');await snapshot('spells');
 await enter('[data-do=spell][data-id=magic-missile]');await snapshot('spell');
 await enter('[data-do=cast]');await snapshot('target',650);
 await enter('.t-field .sq-cell[data-unit=guardian]');await snapshot('confirm',450);
 const current=await board();a(current.battle.aim);a.deepEqual(current.battle.units,slot.battle.units);
 const notice=await read('document.querySelector(".t-live").textContent');
 a.equal(notice.match(/Lv 1/g)?.length,1);
 console.log('Decision',notice);
 const before=await states();a.equal(before.length,2);
 await cold(before,'board');await snapshot('restart',820);
 a.equal(await focus(),'cancel');
 a.equal(await read('document.querySelector(".t-live").textContent'),notice);
 await enter('[data-tac=cancel]');await snapshot('cancel',2100);
 const after=await board();a.deepEqual(after.battle.units,slot.battle.units);a.deepEqual(after.battle.rolls,slot.battle.rolls);
 a.equal(await focus(),'spells');
 console.log('PASS recovery, Cancel returned to Spells without debit or roll');
}
const saved='I promise Tess to bring the blue crocus.',draft='Head up to the lookout',sample='2d30'.repeat(8);
async function openDraft(text){
 await press('#areaMenu');await press('#areaNew');await press('#areaFresh');await screen('read');
 await press('#areaAsk');await screen('ask');
 await read('document.querySelector("#areaText").focus();true');
 await rpc('Input.insertText',{text});await wait('AreaUI.vault.current.draft==='+JSON.stringify(text));
 await read('document.querySelector("#areaText").blur();true');await pause(600);
}
async function draftCheck(){
 await screen('ask');
 a.equal(await read('document.querySelector("#areaText").value'),draft);
 a.equal(await read('DMFolder.ready()'),false);
 a(await read('![sessionStorage,localStorage].some(s=>JSON.stringify(s).includes('+JSON.stringify(sample)+'))'));
 await press('#desktopDM');await wait('!!document.querySelector("dialog.dm-connect input")');
 a.equal(await read('document.querySelector("dialog.dm-connect input").value'),'');
}
async function typing(){
 await screen('board');a.equal((await states()).length,2);a(!(await board()).battle.aim);
 await enter('[data-tac=pause]');await enter('[data-tac=leave-map]');await screen('read');
 await press('#areaMenu');await press('#areaHome');await screen('shelf');
 await press('#resume-0');await screen('read');
 await openDraft(saved);
 await finishTyping();
}
async function finishTyping(){
 if(await read('!!document.querySelector("dialog.dm-connect")'))await read('document.querySelector("dialog.dm-connect button").click();true');
 a.equal((await active()).draft,saved);
 await enter('#sendDM');await screen('read');await enter('#choice-0');
 a.equal((await active()).play.memory.filter(m=>m.text===saved).length,1);
 await openDraft(draft);
 const hashes=await states();a.equal(hashes.length,4);
 fs.writeFileSync(marker('drafts.json'),JSON.stringify(hashes),{mode:0o600,flag:'wx'});
 await cold(hashes,'ask');await draftCheck();
 console.log('PASS interrupted draft, unpaired with one earlier acknowledged action and one pending action');
}
async function picker(){
 if(!await read('!!document.querySelector("dialog.dm-connect input")'))await draftCheck();
 await read('document.querySelector("dialog.dm-connect input").focus();true');
 await rpc('Input.insertText',{text:sample});
 await enter('dialog.dm-connect button.link-gold');
 await pause(1800);
 a(shell('dumpsys','activity','activities').match(/(?:topResumedActivity|mResumedActivity).*documentsui/i));
 console.log('PASS local Android folder picker opened for synthetic review');
}
async function noReplay(){
 const file='/sdcard/Documents/ANDND_31_TEST/ANDND-ask.txt';
 const wire=fs.readFileSync(marker('review31.txt'),'utf8');
 a.equal(shell('cat',file),wire);
 a.equal(shell('stat','-c','%Y',file),fs.readFileSync(marker('ask31.time'),'utf8').trim());
 const {DMLink}=require('../campaign/game-runtime.cjs');
 const packet=await DMLink.open(await DMLink.pairing(sample),'ask',wire);
 a.equal(packet.kind,'review');a.equal(packet.mode,'story');a.equal(packet.version,2);
 a.equal(Object.keys(packet).sort().join(','),'fingerprint,id,kind,mode,operation,session,version');
 console.log('PASS local Android document tree holds the same single review with no words or operation retried');
}
async function recoverDraft(){
 await draftCheck();await noReplay();
 a.deepEqual(await states(),JSON.parse(fs.readFileSync(marker('drafts.json'),'utf8')));
 a.equal(await read('AreaUI.vault.data.slots[2].play.memory.filter(m=>m.text==='+JSON.stringify(saved)+').length'),1);
 await read('document.querySelector("dialog.dm-connect button").click();true');
 await wait('!document.querySelector("dialog.dm-connect")');
 await press('#areaBack');await screen('read');await press('#areaMenu');await press('#areaHome');await screen('shelf');
 await press('#resume-1');await screen('board');
 console.log('PASS no prior pairing retained. All four original slot hashes unchanged.');
}
async function stage(){
 a.equal((await states()).length,4);
 await snapshot('returned',700);
 const initial=await board();
 a(!initial.battle.aim);
 await enter('[data-tac=spells]');await snapshot('catalog',1200);
 await enter('[data-do=spell][data-id=magic-missile]');await snapshot('review',1200);
 await enter('[data-do=cast]');await snapshot('select',1750);
 await enter('.t-field .sq-cell[data-unit=guardian]');await snapshot('ready',2700);
 a.deepEqual((await board()).battle.units,initial.battle.units);
 a((await board()).battle.aim);await pause(2200);
 const file=marker('prepared-four.json');
 if(fs.existsSync(file)){
   a.deepEqual(await states(),JSON.parse(fs.readFileSync(file,'utf8')));
 }else fs.writeFileSync(file,JSON.stringify(await states()),{mode:0o600,flag:'wx'});
 console.log('PASS prepared two pending choices at upgrade boundary');
}
async function resume(){
 await screen('board');
 const recorded=JSON.parse(fs.readFileSync(marker('prepared-four.json'),'utf8'));
 a.deepEqual(await states(),recorded);a.equal(await focus(),'cancel');
 a(await read('AreaUI.vault.data.still&&document.querySelector("#areaRoot").classList.contains("ar-still")'));
 const pending=(await board()).battle;
 await snapshot('upgraded',2100);
 await enter('[data-tac=confirm]');await snapshot('result',1800);
 const committed=(await board()).battle;
 a.equal(committed.units.hero.slots[0],pending.units.hero.slots[0]-1);
 a(committed.rolls.length>pending.rolls.length&&!committed.aim);
 await cold(await states(),'board');a.deepEqual((await board()).battle,committed);
 await enter('[data-tac=pause]');await enter('[data-tac=leave-map]');await screen('read');
 await press('#areaMenu');await press('#areaHome');await screen('shelf');
 const other=(await states())[1];a.equal((await states())[0],recorded[0]);
 await press('#resume-0');await screen('read');a.equal((await active()).play.pending.action.text,promise);
 await press('#choice-0');
 await cold(await states(),'read');
 a.equal(await read('Area.hash(Area.canonical(AreaUI.vault.current.play))'),fs.readFileSync(marker('expected'),'utf8'));
 a.equal((await active()).play.memory.filter(m=>m.text===promise).length,1);a.equal((await states())[1],other);
 await press('#areaMenu');await press('#areaHome');await screen('shelf');await press('#resume-3');
 await screen('ask');await draftCheck();await noReplay();
 a.deepEqual((await states()).slice(2),recorded.slice(2));
 a.equal(await read('AreaUI.vault.data.slots[2].play.memory.filter(m=>m.text==='+JSON.stringify(saved)+').length'),1);
 a.equal(await read('AreaUI.vault.data.slots[0].play.memory.filter(m=>m.text==='+JSON.stringify(promise)+').length'),1);
 console.log('PASS matching draft and last acknowledged action after in-place upgrade, pairing blank');
 console.log('PASS Android upgrade, one slot and one promise committed, independent saves and predicted story digest unchanged after restart');
}
async function voice(){
 if(await read('AreaUI.screen==="ask"')){
 if(await read('!!document.querySelector("dialog.dm-connect")'))await read('document.querySelector("dialog.dm-connect button").click();true');
 await press('#areaBack');await screen('read');
 await press('#areaMenu');await press('#areaHome');await screen('shelf');
 await enter('#resume-1');
 }
 await screen('board');await wait('!!document.querySelector("[data-tac=move]")');
 const signal=async (name)=>{
   await snapshot(name,1500);console.log('STATUS',name,await read('document.querySelector(".t-live").textContent'));
   await snapshot(name+'Later',2800);
 };
 await signal('resumeVoice');
 const before=await board();
 await enter('[data-tac=move]');await signal('moveVoice');
 const cell='.t-field .sq-cell[aria-label*="· 5 ft to move"]';
 const expected=await read(dial(cell)+'.getAttribute("aria-label")');
 a.match(expected,/Reachable/);
 await enter(cell);await signal('selectedVoice');
 a((await board()).battle.aim);
 a.deepEqual((await board()).battle.units,before.battle.units);
 const cost=await read('document.querySelector("[data-tac=confirm]").textContent.trim()');
 a.match(cost,/5 ft/);console.log('MOVE',expected,cost);
 await cold(await states(),'board');await signal('coldVoice');
 a.equal(await focus(),'cancel');
 await enter('[data-tac=cancel]');await signal('cancelVoice');
 const after=await board();
 a.deepEqual(after.battle.units,before.battle.units);
 a.deepEqual(after.battle.rolls,before.battle.rolls);
 a.equal(await focus(),'move');a(!after.battle.aim);
 console.log('PASS stopped on selected destination. One 5-foot move ready before restart. No roll or debit after cancellation.');
}
runFixture(async()=>{
 a(/^\/tmp\/andnd31-android\.[\w]+$/.test(dir));a(path.resolve(apk).startsWith(dir+'/fixture/'));
 const ver=['resume','voice'].includes(phase)?'0.31':'0.30';
 guard(ver);
 a.equal(adb('emu','avd','name').toString().split(/\r?\n/)[0],'ANDND_TEST_31');
 a.equal(shell('settings','get','secure','accessibility_enabled'),'1');
 a(shell('dumpsys','accessibility').includes('Service[label=TalkBack'));
 await launch();await pause(900);
 console.log('WebView',await read('navigator.userAgent.match(/Chrome\\/[^ ]+/)?.[0]'),'TalkBack active');
 const tests={prepare,aim,typing,finishTyping,picker,recoverDraft,stage,resume,voice};
 a(Object.hasOwn(tests,phase));await tests[phase]();
});
