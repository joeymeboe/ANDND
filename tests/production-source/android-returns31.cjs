// All source data stays inside the private authoring test. No screenshots or
// page dumps, service requests, device log exports or changes to real saves.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {guard,runFixture,launch,stop,wait,read}=require('../android-controls.cjs');
const {Area:A,AreaPlay:P,AreaStore:V}=require('../../campaign/game-runtime.cjs');
const {cases}=require('./returns31.cjs');
const [serial,apk]=process.argv.slice(2),dir=process.env.AVD31;
const adb=(...args)=>require('node:child_process').execFileSync(path.join(process.env.ANDROID_HOME,'platform-tools/adb'),['-s',serial,...args],{timeout:18000,maxBuffer:4194304}).toString().trim();
let phase='guard',step=0,index=0;
const digests=()=>read('AreaUI.vault.data.slots.map(s=>Area.hash(Area.canonical(s)))');
const selected=()=>read('AreaUI.vault.data.slots.indexOf(AreaUI.vault.current)');
const shot=()=>read('AreaUI.vault.current.play');
const reader=()=>wait('AreaUI.screen==="read"');
const click=async sel=>{
 a(await read('('+function(sel){
   const node=document.querySelector(sel);
   if(!node||!node.getClientRects().length||node.disabled)return false;
   node.scrollIntoView({block:'center'});node.focus();if(node!==document.activeElement)return false;
   node.click();return true;
 }.toString()+')('+JSON.stringify(sel)+')'));
};
async function cold(){
 const before=await digests();await new Promise(r=>setTimeout(r,1300));await stop();await reader();a.deepEqual(await digests(),before);
}
async function main(){
 a(/^\/tmp\/andnd31-android\.[\w]+$/.test(dir)&&path.resolve(apk).startsWith(dir+'/fixture/'));
 guard('0.31');a.equal(adb('emu','avd','name').split(/\r?\n/)[0],'ANDND_TEST_31');
 a.equal(adb('shell','settings','get','secure','accessibility_enabled'),'0');
 await launch();
 const {area,ledger,ends}=cases();
 const installed=await read('AreaUI.vault.data.slots'),initial=await digests();
 a(installed.length>=11&&installed.length<=12);
 for(const save of installed){V.inspect(save,true)}
 a(installed.slice(4).every(x=>x.area.digest===area.digest));
 const active=new Set(installed.slice(6,11).map(b=>b.play.ending).filter(Boolean));
 a.equal(active.size,1);
 const totals={checks:0,hidden:0,labels:0,journals:0,viewports:0};
 async function inspect(s){
    const v=P.view(area,s),unknown=area.facts.filter(f=>!s.known[s.actor].includes(f.id));
    const frame=await read('('+function(){
      const root=document.getElementById('areaRoot');
      const nodes=Array.from(root.querySelectorAll('[aria-label],button')).filter(e=>e.getClientRects().length);
      const choices=Array.from(root.querySelectorAll('[id^=choice-]'),e=>[e.id,e.innerText.trim(),e.disabled]);
      return {labels:nodes.map(n=>n.getAttribute('aria-label')||n.innerText),text:root.innerText,choices,show:AreaUI.screen};
    }.toString()+')()');
    const text=[...frame.labels,frame.text].join('\n');a.equal(frame.show,'read');
    a(frame.labels.every(s=>s?.trim()));totals.labels+=frame.labels.length;
    a.deepEqual(frame.choices,v.actions.filter(o=>o.verb!=='advance').map(o=>['choice-'+o.n,o.label,false]));
    a(v.outcome||frame.choices.length);
    for(const f of unknown){a(!text.includes(f.text));totals.hidden++}
    totals.viewports++;
    if(!v.pending){
      await click('#areaJournal');await wait('AreaUI.screen==="journal"');
      const jr=await read('({text:document.querySelector("#areaRoot").innerText,rows:Array.from(document.querySelectorAll("#areaRoot article.ar-note"),e=>e.textContent)})');
      a.deepEqual(jr.rows,v.journal.slice().reverse().map(j=>j.words+j.line));
      for(const f of unknown)a(!jr.text.includes(f.text));
      for(const fact of v.facts)a(jr.text.includes(fact));totals.journals++;
      await click('#areaBack');await reader();a.deepEqual(await shot(),s);
    }
 }
 for(const {slot,open,actions,end} of ledger){
   index=slot;phase='opening';step=0;const prior=await digests();
   if(slot===11&&prior.length===11){
     const b={area,play:open,board:null,draft:''};
     a(await read('(()=>{const b='+JSON.stringify(b)+';AreaStore.inspect(b,true);const v=AreaUI.vault;v.commit(AreaStore.add(v.data,b));return v.current.play.revision===0})()'));
     await cold();
   }else if(await selected()!==slot){
     if(await read('AreaUI.screen==="board"'))await click('[data-sq=exit]');
     await reader();await click('#areaMenu');await click('#areaHome');await click('#resume-'+slot);await reader();
   }
   if(await read('AreaUI.screen==="journal"'))await click('#areaBack');
   let s=open;
   const current=await shot(),skip=current.revision-s.revision;
   a(skip>=0&&skip<=actions.length);
   for(const x of actions){
     const previous=s;s=P.step(area,previous,P.request(area,previous,x));step++;
     if(step<=skip){if(step===skip)a.deepEqual(s,current);continue}
     phase='screen';a.deepEqual(await shot(),previous);await inspect(previous);
     phase='activation';
     if(x.verb==='switch')await click('#actor-'+(previous.actor==='hero'?'ally':'hero'));
     else{
       const i=P.options(area,previous).findIndex(o=>o.verb===x.verb&&o.id===x.id);a(i>=0);
       await click('#choice-'+i);
     }
     await wait('AreaUI.vault.current.play.revision==='+s.revision);a.deepEqual(await shot(),s);
     totals.checks++;
     if(x.verb==='finish'||x.verb==='check'&&previous.rolls.length===0)await cold();
   }
   phase='ending';await inspect(s);a.deepEqual(await shot(),end);
   active.add(s.ending);
   const after=await digests();for(let j=0;j<prior.length;j++)if(j!==slot)a.equal(after[j],prior[j]);
   console.log('PASS isolated route',slot,actions.length,'control steps and independent final state, no change to other saves.');
 }
 a.equal(active.size,3);a(ends.every(x=>active.has(x.id)));
 phase='log';const pid=adb('shell','pidof','io.joey.briarwick');a(/^\d+$/.test(pid));
 const messages=adb('shell','logcat','--pid='+pid,'-d','-t','500','-v','raw');
 a(area.facts.every(f=>!messages.includes(f.text)));
 console.log('PASS three distinct reader resolutions. Two leads, voluntary report followed by individual decisions, two failed checks and no earned reward repeated. Last process log contains no fact text.');
 console.log('PASS',JSON.stringify(totals),'visible controls and journals compared with the acting role. Final 12-slot vault.');
}
runFixture(async()=>{try{await main()}catch(e){
 console.error('HALT',phase,index,step,e.stack?.split('\n').map(l=>l.match(/android-returns31.cjs:(\d+)/)?.[1]).filter(Boolean));process.exitCode=1;
}});
