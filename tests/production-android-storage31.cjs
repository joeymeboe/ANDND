// Offline sacrificial emulator only. The only exportable slot must match the
// shipped public Ferry introduction with no conversation, draft or history.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {guard,runFixture,read,launch,wait,stop}=require('./android-controls.cjs');
const {Area:A,AreaStore:V}=require('../campaign/game-runtime.cjs');
const sample=A.read(fs.readFileSync('game/ferry.json','utf8'));
const adb=(...args)=>require('node:child_process').execFileSync(path.join(process.env.ANDROID_HOME,'platform-tools/adb'),['-s',process.argv[2],...args],{timeout:18000,maxBuffer:4194304}).toString().trim();
const pause=require('node:timers/promises').setTimeout,app='io.joey.briarwick';
const hashes=()=>read('AreaUI.vault.data.slots.map(s=>Area.hash(Area.canonical(s)))');
let phase='guard';
async function click(id){
 phase=id;
 const elem='document.getElementById('+JSON.stringify(id)+')';
 await wait('!!'+elem+'?.getClientRects().length');
 a(await read('(()=>{const e='+elem+';e.focus();if(document.activeElement!==e||e.disabled)return false;e.click();return true})()'));
 await pause(220);
}
async function native(save){
 phase=save?'write document':'open document';
 for(let pass=0;pass<4;pass++){
   await pause(500);
   const dom=adb('exec-out','uiautomator','dump','/dev/tty');
   const rows=(dom.match(/<node [^>]+>/g)||[]).filter(n=>/package="com\.(?:google\.)?android\.documentsui"/.test(n));
   const pick=save?rows.find(n=>/text="save"/i.test(n)&&n.includes('enabled="true"')&&n.includes('android.widget.Button')):
     rows.find(n=>n.includes('text="ANDND-play.json"'));
   const target=pick||rows.find(n=>n.includes('text="Downloads"'))||rows.find(n=>n.includes('content-desc="Show roots"'));
   if(!target)continue;
   if(save&&pick)a(rows.some(n=>n.includes('text="ANDND-play.json"')));
   const [x,y,r,b]=target.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/).slice(1).map(Number);
   adb('shell','input','tap',String((x+r)>>1),String((y+b)>>1));
   if(pick)return;
 }
 throw Error('picker');
}
async function main(){
 guard('0.31');a.equal(adb('emu','avd','name').split(/\r?\n/)[0],'ANDND_TEST_31');
 await launch();
 let marks=await hashes();a(marks.length>=2&&marks.length<=4);
 const before=marks.slice(0,2);
 const current=()=>read('AreaUI.vault.current');
 if(marks.length===2){await click('areaMenu');await click('areaHome');await click('ferry')}
 const original=await read('AreaUI.vault.data.slots[2]');
 a.deepEqual(original.area,sample);a(!original.draft&&!original.board);
 const zero=original.play.revision===0;
 if(zero){
   V.inspect(original,true);a.deepEqual(await current(),original);
   a.equal(original.play.history.length,0);
   const exists=adb('shell','test ! -e /sdcard/Download/ANDND-play.json && echo vacant')==='vacant';
   if(exists){
     if(await read('AreaUI.screen==="read"'))await click('areaMenu');
     await click('areaBackup');await native(true);await pause(1000);
   }
   phase='public export';
   const bytes=adb('exec-out','cat','/sdcard/Download/ANDND-play.json');
   a.equal(JSON.parse(bytes).backup,3);a.deepEqual(await V.restore(bytes,undefined,[sample]),original);
   a(await read('!document.querySelector("#areaPass")'));
   if(await read('AreaUI.screen==="menu"'))await click('areaResume');
   await click('actor-ally');a.equal((await current()).play.revision,1);
   console.log('PASS Android ACTION_CREATE_DOCUMENT. Public format 3 file has no password and exactly reproduces the selected start.');
 }
 if((await hashes()).length===3){
   if(await read('AreaUI.screen==="read"'))await click('areaMenu');
   if(await read('AreaUI.screen==="menu"'))await click('areaHome');
   await click('areaRestore');await native(false);
   await wait('AreaUI.screen==="read"&&AreaUI.vault.data.slots.length===4');
 }
 phase='restore';
 const pair=await read('AreaUI.vault.data.slots.slice(2)');
 a.equal(pair[0].play.revision,1);a.equal(pair[0].play.actor,'ally');a.equal(pair[1].play.revision,0);
 a.equal(pair[1].play.actor,'hero');a.notEqual(pair[0].play.play,pair[1].play.play);
 a.deepEqual(pair[1],await current());for(const s of pair)V.inspect(s,true);
 a.deepEqual((await hashes()).slice(0,2),before);a(await read('!document.querySelector("#areaPass")'));
 console.log('PASS Android ACTION_OPEN_DOCUMENT. Earlier point restored to its own ID alongside newer choice. Both unrelated slots unchanged.');
 phase='pressure';marks=await hashes();
 a(await read(`(()=>{const value='x'.repeat(2097153),k=AreaStore.key;
 return !AreaDisk.exportPlay('tooLarge',value)&&!AreaDisk.write(k,0,AreaDisk.read(k,0),AreaDisk.read(k,1),value)})()`));
 a.deepEqual(await hashes(),marks);
 const pressure=adb('shell','am','send-trim-memory',app,'RUNNING_CRITICAL');
 a(!/error|failed/i.test(pressure));await pause(900);await stop();await wait('AreaUI.screen==="read"');
 a.deepEqual(await hashes(),marks);a.deepEqual(await current(),pair[1]);
 await click('actor-ally');a.equal((await current()).play.revision,1);
 const after=await hashes();a.deepEqual(after.slice(0,3),marks.slice(0,3));a.notEqual(after[3],marks[3]);
 console.log('PASS native generation and export over 2 MiB refused. Critical memory notification and cold restart retained all slots, selection and exact next action.');
}
runFixture(async()=>{try{await main()}catch(e){
 console.error('HALT',phase,e.name,e.stack?.split('\n').map(l=>l.match(/production-android-storage31.cjs:(\d+)/)?.[1]).filter(Boolean));process.exitCode=1;
}});
