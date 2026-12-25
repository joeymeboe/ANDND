// Real file download, file chooser and older encrypted files, fully offline.
'use strict';
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await browser.newPage({viewport:{width:360,height:780},offline:true,isMobile:true,hasTouch:true});
 p.setDefaultTimeout(7000);
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push('network')});
 const tap=id=>p.locator('#'+id).tap(),screen=name=>p.waitForFunction(name=>AreaUI.screen===name,name);
 const slots=()=>p.evaluate(()=>AreaUI.vault.data.slots);
 const pick=async bytes=>{
   const [chooser]=await Promise.all([p.waitForEvent('filechooser'),tap('areaRestore')]);
   await chooser.setFiles({name:'ANDND-play.json',mimeType:'application/json',buffer:Buffer.from(bytes)});
 };
 const plain=async()=>assert.equal(await p.locator('#areaPass').count(),0);
 const save=async()=>{
   const [d]=await Promise.all([p.waitForEvent('download'),tap('areaBackup')]);
   assert.equal(d.suggestedFilename(),'ANDND-play.json');await plain();
   const raw=fs.readFileSync(await d.path(),'utf8');
   assert.equal(JSON.parse(raw).backup,3);return raw;
 };
 try{
   await p.goto(pathToFileURL(path.resolve('ANDND-Play.html')).href);
   await tap('beginQuest');await tap('pause');await tap('adventures');await tap('ferry');
   await tap('areaAsk');await p.locator('#areaText').fill('I climb');await tap('sendDM');await screen('read');
   const [start]=await slots();assert(start.play.pending);
   const pass='old file fixture',old=await p.evaluate(pass=>AreaStore.backup(AreaUI.vault.current,pass),pass);
   await tap('areaMenu');const first=await save();await tap('areaResume');
   await tap('choice-0');await tap('areaMenu');await tap('areaHome');
   const [newer]=await slots();assert.notDeepEqual(newer.play,start.play);
   await tap('areaLibraryMenu');const second=await save();await tap('areaBack');await screen('shelf');
   await pick(first.slice(0,-8));await p.waitForFunction(()=>document.querySelector('#cryptStatus')?.textContent.includes('Could not'));
   await plain();assert.deepEqual(await slots(),[newer]);
   await pick(second);await screen('read');await plain();assert.deepEqual(await slots(),[newer]);
   await tap('areaMenu');await tap('areaHome');await pick(first);await screen('read');await plain();
   const after=await slots();assert.equal(after.length,2);assert.deepEqual(after[0],newer);
   assert.notEqual(after[1].play.play,start.play.play);assert.deepEqual(after[1].play.pending,start.play.pending);
   await p.reload();await screen('read');assert.deepEqual(await slots(),after);
   console.log('PASS menu and options exports, damaged file rejected, identical save reused, older decision restored separately without a password, reload preserved both.');
   await tap('areaMenu');await tap('areaHome');await pick(old);await screen('restore');
   await p.locator('#areaPass').fill('wrong password');await tap('areaCrypt');
   await p.waitForFunction(()=>document.querySelector('#cryptStatus')?.textContent.includes('Could not'));
   assert.deepEqual(await slots(),after);
   await p.locator('#areaPass').fill(pass);await tap('areaCrypt');await screen('read');await plain();
   assert.deepEqual((await slots())[2].play.pending,start.play.pending);
   await tap('areaMenu');await save();assert.deepEqual(errors,[]);
   console.log('PASS older encrypted file alone requested its original password, wrong password changed nothing, reopened and re-exported as a password-free file.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
