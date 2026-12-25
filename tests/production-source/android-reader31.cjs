// No real plays, screenshots, page dumps, provider or physical device. Input
// is pinned against the user's local staging register. After these isolated
// starts the UI alone must reproduce the desktop actor histories.
'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const {guard,launch,stop,runFixture,read,wait}=require('../android-controls.cjs');
const {Area:A,AreaPlay:P}=require('../../campaign/game-runtime.cjs');
const {exercise,build,tag}=require('./route-matrix.cjs');
const [serial,apk]=process.argv.slice(2);
const {AVD31:dir,ANDROID_HOME:sdk}=process.env;
const adb=(...args)=>execFileSync(path.join(sdk,'platform-tools/adb'),['-s',serial,...args],{timeout:20000}).toString().trim();
let where='guard',step=0;
async function main(){
 assert(/^\/tmp\/andnd31-android\.[\w]+$/.test(dir));assert(path.resolve(apk).startsWith(dir+'/fixture/'));
 guard('0.31');
 assert.equal(adb('emu','avd','name').split(/\r?\n/)[0],'ANDND_TEST_31');
 assert.equal(adb('shell','settings','get','secure','accessibility_enabled'),'0');
 await launch();
 const {access}=require('../../private/campaigns/production-maps/access31.cjs');
 const registered=access(),area=A.read(JSON.stringify(registered.area)),m=build();
 const freeze=path.resolve(__dirname,'../../private/campaigns/production-maps/expectations-'+tag(m)+'.json');
 assert.equal(fs.readFileSync(freeze,'utf8'),A.canonical(m));
 const current=()=>read('AreaUI.vault.current.play');
 const hashes=()=>read('AreaUI.vault.data.slots.map(s=>Area.hash(Area.canonical(s)))');
 const base=await hashes();assert(base.length>=4&&base.length<=6);
 const progress=[];
 async function press(id){
   assert(/^[A-Za-z0-9-]+$/.test(id));
   const result=await read('(()=>{const e=document.getElementById('+JSON.stringify(id)+');if(!e||e.disabled||!e.getClientRects().length)return false;e.scrollIntoView({block:"center"});e.focus();if(document.activeElement!==e)return false;e.click();return true})()');
   assert(result);
 }
 async function cold(){
   const prior=await hashes();
   await new Promise(resolve=>setTimeout(resolve,1200));await stop();
   await wait('AreaUI.screen==="read"');
   assert.deepEqual(await hashes(),prior);
 }
 for(let idx=0;idx<2;idx++){
   where='start';step=0;
   const play=String(idx+5).repeat(24),seed=[0,19][idx];
   const opener=P.create(area,{play,seed,rng:2});
   const ref=exercise(area,m,idx,seed,opener).slot.play;
   const who=idx?'ally':'hero',other=idx?'hero':'ally';
   const steps=ref.history.map(h=>h.action);
   steps.push({verb:'switch'},{verb:'switch'},{verb:'report',fact:ref.known[who][0]},{verb:'switch'});
   const before=(await hashes()).slice(0,4+idx);
   let resume=0;
   if(base.length>4+idx){
     const existing=await read('AreaUI.vault.data.slots['+(4+idx)+'].play');
     assert.equal(existing.play,play);
     resume=existing.revision;
     if(resume!==steps.length)assert.deepEqual(await current(),existing);
   }else{
   const added=await read('(()=>{const b='+JSON.stringify({area,play:opener,board:null,draft:''})+';AreaStore.inspect(b,true);const v=AreaUI.vault;v.commit(AreaStore.add(v.data,b));return v.current.play.revision===0})()');
   assert(added);await cold();
   }
   let s=opener,count=0;
   for(const x of steps){
     where='command';step++;
     if(step>resume){
     if(x.verb==='report'){
       await press('areaJournal');await wait('AreaUI.screen==="journal"');await press('report-0');
     }else if(x.verb==='switch'){
       await press(s.actor===who?'actor-'+other:'actor-'+who);
     }else{
       const i=P.options(area,s).findIndex(o=>o.verb===x.verb&&o.id===x.id);
       assert(i>=0);await press('choice-'+i);
     }
     }
     s=P.step(area,s,P.request(area,s,x));
     if(x.verb==='go')count++;
     if(step<resume)continue;
     if(resume===steps.length){assert.deepEqual(await read('AreaUI.vault.data.slots['+(4+idx)+'].play'),s);break}
     await wait('AreaUI.screen==="read"&&AreaUI.vault.current.play.revision==='+step);
     if(s.pending||count===16&&x.verb==='go'||s.revision===ref.revision||step===steps.length)await cold();
     where='projection';assert.deepEqual(await current(),s);
     const v=P.view(area,s);
     assert.deepEqual(await read('Array.from(document.querySelectorAll("#areaRoot button[id^=choice-]"),e=>e.id)'),v.actions.filter(o=>o.verb!=='advance').map(o=>'choice-'+o.n));
     if(step===ref.revision+1||step===steps.length){
       assert.equal(v.facts.length,Number(step===steps.length));
       await press('areaJournal');await wait('AreaUI.screen==="journal"');
       assert.deepEqual(await read('Array.from(document.querySelectorAll("#areaRoot article.ar-note"),e=>e.textContent)'),v.journal.slice().reverse().map(e=>e.words+e.line));
       await press('areaBack');assert.deepEqual(await current(),s);
     }
   }
   where='isolation';assert.equal(count,32);assert.deepEqual((await hashes()).slice(0,before.length),before);
   assert.deepEqual(s.owners,ref.owners);assert.deepEqual(s.rolls,ref.rolls);
   progress.push(step);
 }
 assert.deepEqual(progress,[44,45]);
 console.log('PASS two separate Android saves, 89 visible control activations with matching receipts, 64 crossings, 10 process kills and 4 independent control saves intact.');
 console.log('PASS both orders, changed lead, all holdings, both pending checks, permitted choices and absent traveler journals before and after direct reports.');
 console.log('Scope is the local reader fixture and focus activation, with injected pristine opening states, no real campaign or tactical authorization.');
}
// The general fixture runner prints page text on an uncaught failure. Consume
// failures inside it and print only an opaque phase and command ordinal.
runFixture(async()=>{try{await main()}catch(e){
 console.error('HALT',where,step,e.stack?.split('\n').map(l=>l.match(/android-reader31.cjs:(\d+)/)?.[1]).filter(Boolean));process.exitCode=1;
}});
