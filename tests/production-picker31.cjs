// Run only on the exact offline API 35 test image prepared by android-returns31.
// Do not emit DOM text, private data, the file list or any profile identifier.
'use strict';
const a=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {guard,runFixture,launch,read,wait,stop}=require('./android-controls.cjs');
const {AreaStore:V}=require('../campaign/game-runtime.cjs');
const serial=process.argv[2],dir=process.env.AVD31,pause=require('node:timers/promises').setTimeout;
const adb=(...args)=>require('node:child_process').execFileSync(path.join(process.env.ANDROID_HOME,'platform-tools/adb'),['-s',serial,...args],{timeout:16000,maxBuffer:4194304}).toString();
const marker=()=>read('Area.hash(Area.canonical(AreaUI.vault.data.slots))');
let phase='guard';
async function select(selector){
 phase=selector;
 const code='document.querySelector('+JSON.stringify(selector)+')';
 await wait('!!'+code+'?.getClientRects().length');
 a(await read('(()=>{const n='+code+';n.scrollIntoView({block:"center"});n.focus();if(n!==document.activeElement||n.disabled)return false;n.click();return true})()'));
 await pause(240);

}
async function choose(){
 for(let pass=0;pass<6;pass++){
   await pause(650);
   const text=adb('exec-out','uiautomator','dump','/dev/tty');
   const nodes=(text.match(/<node [^>]+>/g)||[]).filter(n=>/package="com\.(?:google\.)?android\.documentsui"/.test(n));
   const file=nodes.find(n=>n.includes('text="ANDND-Trial31.json"'));
   const nav=nodes.find(n=>n.includes('text="Downloads"'))||nodes.find(n=>n.includes('content-desc="Show roots"'));
   const target=file||nav;
   if(!target){phase='picker-controls-'+nodes.length;continue}
   const [x,y,r,b]=target.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/).slice(1).map(Number);
   a(r>x&&b>y);adb('shell','input','tap',String((x+r)>>1),String((y+b)>>1));
   if(file)return;
 }
 throw Error('No test file in picker');
}
async function check(){
 guard('0.31');a(adb('emu','avd','name').startsWith('ANDND_TEST_31'));
 const expected=fs.readFileSync(path.join(dir,'twelve.sha256'),'utf8');a.match(expected,/^[0-9a-f]{64}$/);
 phase='slots';await launch();a.equal(await marker(),expected);
 const slots=await read('AreaUI.vault.data.slots');a.equal(slots.length,12);for(const s of slots)V.inspect(s,true);
 console.log('PASS previous twelve-slot fixture unchanged, histories and boards validated under integrated asset.');
 const view=await read('AreaUI.screen');
 if(view==='read'){await select('#areaMenu');await select('#areaHome')}
 if(await read('AreaUI.screen==="shelf"'))await select('#areaLane');
 phase='creator';
 if(await read('!!Bell.state&&!paused'))for(const id of ['pause','restart','confirm'])await select('#'+id);
 a(!await read('!!PartyLedger.loadDraft()'));
 if(!await read('document.querySelector(".creation details")?.open'))await select('.creation summary');
 await select('#loadOptions');phase='choose';await choose();
 await select('#pickPugilist');await select('#saveBuildDraft');
 phase='verify';await wait('!!PartyLedger.loadDraft()?.draft?.custom');
 const check=()=>read('(()=>{const o=PartyLedger.loadDraft();return o.draft.cls==="pugilist"&&Characters.create(o.draft).level===5&&o.draft.custom.revision===35})()');
 a(await check());await pause(1300);await stop();
 a(await check());a.equal(await marker(),expected);
 console.log('PASS Android local JSON picker, pinned class, draft and cold recovery. All 12 unrelated slots remained byte-equivalent after canonicalization.');
}
runFixture(async()=>{try{await check()}catch(e){
 console.error('HALT',phase,e.name,e.stack?.split('\n').map(l=>l.match(/production-picker31.cjs:(\d+)/)?.[1]).filter(Boolean));process.exitCode=1;
}});
