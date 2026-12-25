// Anonymous, isolated controls only. The Python host authorizes the next
// movement, then waits for a paired receipt. No setup data enters Android.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {spawn,execFileSync}=require('node:child_process');
const {createInterface}=require('node:readline');
const {guard,launch,stop,runFixture,read,wait}=require('../android-controls.cjs');
const {Area:A,AreaPlay:P,AreaStore:V}=require('../../campaign/game-runtime.cjs');
const {load}=require('../../campaign/production-source/intro-next-handoff.cjs');
const {route}=require('./party-decisions31.cjs');
const {tag}=require('./route-matrix.cjs');
const {access}=require('../../private/campaigns/production-maps/access31.cjs');
let phase='guard',id=0,step=0,leg=0,child;
const [serial,apk]=process.argv.slice(2),root=process.env.AVD31;
const here=__dirname;
function contract(){
 const loader=load(),plans=[];let ordinal=0;
 for(let idx=0;idx<2;idx++){
   const list=[];
   const token=route(idx,(current,p)=>{
     if(!p.receipt)return;
     const mode=p.receipt.segment.mode==='named'?'review-named':'review-approach';
     const grant=loader.visit(ordinal++,current,p.action,mode);
     a.deepEqual(grant.next.position,p.next);
     list.push({play:grant.next.play,proof:tag(grant.proof),named:grant.exception});
   });
   a.equal(token,loader.grants[idx]);a.equal(list.length,41);
   plans.push(list);
 }
 return plans;
}
async function main(){
 const plans=contract(),area=A.read(JSON.stringify(access().area));
 const test=process.argv.includes('--contract');
 if(!test){
   a.equal(serial,'emulator-5576');a(path.resolve(apk).startsWith(root+'/fixture/'));
   guard('0.31');
   const adb=(...args)=>execFileSync(path.join(process.env.ANDROID_HOME,'platform-tools/adb'),['-s',serial,...args],{timeout:20000}).toString().trim();
   a.equal(adb('emu','avd','name').split(/\r?\n/)[0],'ANDND_TEST_31');
   a.equal(adb('shell','settings','get','secure','accessibility_enabled'),'0');
   await launch();
 }
 let count=0,recovered=0;
 phase='host';
 child=spawn(process.env.REVIEW_PYTHON,['-B',path.join(here,'android_bound31.py')],{stdio:['pipe','pipe','inherit']});
 const out=createInterface({input:child.stdout})[Symbol.asyncIterator]();
 const next=async()=>JSON.parse((await out.next()).value);
 const current=()=>read('AreaUI.vault.current.play');
 const hashes=()=>read('AreaUI.vault.data.slots.map(s=>Area.hash(Area.canonical(s)))');
 const initial=test?[]:await hashes();a(initial.length<=2);
 async function click(key){
   a(/^[a-zA-Z0-9-]+$/.test(key));
   a(await read('(()=>{const e=document.getElementById('+JSON.stringify(key)+');if(!e||e.disabled||!e.getClientRects().length)return false;e.scrollIntoView({block:"center"});e.focus();if(document.activeElement!==e)return false;e.click();return true})()'));
 }
 async function cold(){
   const prior=await hashes();await new Promise(r=>setTimeout(r,850));await stop();
   await wait('AreaUI.screen==="read"');a.deepEqual(await hashes(),prior);recovered++;
 }
 for(id=0;id<2;id++){
   phase='admit';step=0;leg=0;a.deepEqual(await next(),[id,0]);
   let s=P.create(area,{play:String(id+6).repeat(24),seed:[0,19][id],rng:2}),resume=0,named=0;
   const before=test?[]:(await hashes()).slice(0,id);
   if(!test){
     if(initial.length>id){
       const slot=await read('AreaUI.vault.data.slots['+id+']');V.inspect(slot,true);
       a.equal(slot.play.play,s.play);resume=slot.play.revision;
     }else{
       const b={area,play:s,board:null,draft:''};
       a(await read('(()=>{const b='+JSON.stringify(b)+';AreaStore.inspect(b,true);const v=AreaUI.vault;v.commit(AreaStore.add(v.data,b));return v.current.play.revision===0})()'));
       await cold();
     }
   }
   for(const t of plans[id]){
     phase='grant';leg++;named+=Number(t.named);
     const grant=await next();
     a.deepEqual(grant,[id,leg,t.proof,t.play.actor,Object.values(t.play.owners).filter(o=>['hero','ally'].includes(o)).length,
       t.play.history.filter(h=>h.action.verb==='report').length,named]);
     const remaining=t.play.history.slice(s.revision);a.equal(remaining.at(-1).action.verb,'go');
     for(const row of remaining){
       const x=row.action;step++;count++;phase=x.verb;
       if(!test&&step>resume){
         if(x.verb==='report'){
           const n=s.known[s.actor].indexOf(x.fact);a(n>=0);
           await click('areaJournal');await wait('AreaUI.screen==="journal"');await click('report-'+n);
         }else if(x.verb==='switch')await click(s.actor==='hero'?'actor-ally':'actor-hero');
         else if(x.verb==='group')await click('areaGroup');
         else{
           const n=P.options(area,s).findIndex(q=>q.verb===x.verb&&q.id===x.id);
           a(n>=0);await click('choice-'+n);
         }
       }
       s=P.step(area,s,P.request(area,s,x));
       if(!test&&step>=resume){
         await wait('AreaUI.screen==="read"&&AreaUI.vault.current.play.revision==='+s.revision);
         if(s.pending||x.verb==='go'&&[1,21,41].includes(leg))await cold();
         phase='observation';a.deepEqual(await current(),s);
         a.deepEqual(await read('Array.from(document.querySelectorAll("#areaRoot button[id^=choice-]"),e=>e.id)'),P.view(area,s).actions.filter(o=>o.verb!=='advance').map(o=>'choice-'+o.n));
       }
     }
     a.deepEqual(s,t.play);
     child.stdin.write(JSON.stringify([id,leg,t.proof])+'\n');
   }
   if(!test){
     const slot=await read('AreaUI.vault.data.slots['+id+']');a.deepEqual(slot.play,s);
     V.inspect(slot,true);a.deepEqual((await hashes()).slice(0,id),before);
   }
 }
 a.deepEqual(await next(),[2,82]);child.stdin.end();
 console.log('PASS',test?'detached contract':'Android offline reader',count,'story decisions, 82 protected transfer comparisons, two isolated histories, one new and one inherited synthetic setup,',recovered,'Android cold reopens.');
 console.log('Scope limited to approved named and approach reviews. Separate host owns ten sidesteps. No new campaign permission or production writer.');
}
runFixture(async()=>{try{await main()}catch(e){
 if(child)child.kill();
 console.error('HALT',phase,id,step,leg,e.name,e.stack?.split('\n').map(l=>l.match(/android-bound31.cjs:(\d+)/)?.[1]).filter(Boolean));process.exitCode=1;
}});
