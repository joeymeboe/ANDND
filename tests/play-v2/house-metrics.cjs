'use strict';
const pkg='io.joey.andndtest.audit54';
const round=n=>Number.isFinite(n)&&n>=0?Math.round(n*100)/100:null;
function launch(text){
 const ok=/^Status:\s*ok\s*$/m.test(text);
 const get=key=>{const n=text.match(new RegExp('^'+key+':\\s*(\\d+)\\s*$','m'));return ok&&n?Number(n[1]):null};
 return {ok,state:ok?text.match(/^LaunchState:\s*(COLD|WARM|HOT)\b/m)?.[1]??null:null,
    totalMs:get('TotalTime'),waitMs:get('WaitTime')};
}
function delay(begin,end){return Number.isFinite(begin)&&Number.isFinite(end)?round(end-begin):null}
function timings(snapshot,store){
 const rows=snapshot?.rows||[],transactions=store||[];
 let successful=0;
 const commands=rows.map((r,index)=>{
   const ok=r.ok===true,accepted=ok&&r.accepted===true;
   const clean=ok&&r.dirty===true&&!r.failed&&!r.overlap&&Number.isFinite(r.clean)&&r.clean>=r.replied;
   const begin=snapshot.origin+r.sent,end=snapshot.origin+r.clean;
   const matches=clean?transactions.filter(t=>t.primary&&t.end>=begin&&t.begin<=end):[];
   const t=matches.length===1?matches[0]:null;
   const unique=t?.complete===true&&t.begin>=begin&&t.end<=end&&t.end>=t.begin;
   const kind=r.op==='resume'?(successful?'same-document':'first-in-document'):null;
   if(ok)successful++;
   return {n:index+1,op:r.op,phase:r.phase,resume:kind,
     workerOK:ok,workerResponseMs:ok?delay(r.sent,r.replied):null,
     callResponseMs:accepted?delay(r.begin,r.returned):null,
     save:r.failed?'error':r.overlap?'overlap':clean?'clean':r.dirty?'pending':'not-observed',
     dispatchToCleanMs:clean?delay(r.sent,r.clean):null,replyToCleanMs:clean?delay(r.replied,r.clean):null,
     strictWindowMs:unique?delay(t.begin,t.end):null};
 });
 return {documentReadyObservedMs:round(snapshot?.ready),pageObserver:!!snapshot,
   callObserver:!!snapshot?.attached,transactionObserver:!!store,
   completedStrictPrimaryMs:transactions.filter(t=>t.primary&&t.complete).map(t=>delay(t.begin,t.end)).filter(n=>n!==null),
   strictAborted:transactions.filter(t=>t.primary&&t.complete===false).length,commands};
}
// A renderer needs both a WebView process identity and a current Android
// service record bound to this exact fixture package. Do not count zygotes.
const child=/^(?:[\w.]*webview[\w.]*|com\.android\.chrome|io\.joey\.andndtest\.audit54):(?:sandboxed_process|privileged_process|renderer)/i;
function processes(ps,services){
 const all=new Map();
 for(const line of ps.split(/\r?\n/)){
   const hit=line.trim().match(/^(\d+)\s+(\S+)$/);if(hit)all.set(Number(hit[1]),hit[2]);
 }
 const main=[...all].filter(([,name])=>name===pkg);
 if(main.length!==1)return null;
 const host=main[0][0],linked=new Set();
 for(const record of services.split(/^\s*\*\s+ServiceRecord\{/m).slice(1)){
   const header=record.split('\n',1)[0];
   if(!/SandboxedProcessService|PrivilegedProcessService|WebView.*Service/i.test(header))continue;
   const app=record.match(/^\s*app=ProcessRecord\{[^\n}]*?\s(\d+):([^\s/}]+)/m);
   if(!app)continue;
   const pid=Number(app[1]);
   if(!child.test(app[2])||!child.test(all.get(pid)||''))continue;
   const owns=header.includes(' '+pkg+'/')||header.includes(' c:'+pkg+'}')||
     record.split('\n').some(l=>/\b(?:client|Client)[=: ]/.test(l)&&l.includes(' '+host+':'+pkg+'/'));
   if(owns)linked.add(pid);
 }
 const other=[...all].filter(([id,name])=>child.test(name)&&!linked.has(id)).length;
 return {host,children:[...linked].sort((a,b)=>a-b),other};
}
function pss(s,pid,main){
 const m=s.match(/\*\* MEMINFO in pid (\d+) \[([^\]]+)\]/);
 if(!m||Number(m[1])!==pid||!(main?m[2]===pkg:child.test(m[2])))return null;
 const total=s.match(/\bTOTAL PSS:\s*([\d,]+)\b/);
 const n=Number(total?.[1].replaceAll(',',''));
 return Number.isSafeInteger(n)&&n>0?n:null;
}
async function sample(shell){
 const list=async()=>processes(await shell('ps','-A','-o','PID,NAME'),await shell('dumpsys','activity','services'));
 const roster=await list();
 if(!roster)return null;
 const ids=[roster.host,...roster.children];
 const data=await Promise.all(ids.map(async (id,i)=>pss(await shell('dumpsys','meminfo','--local','-s',String(id)),id,i===0)));
 // A recycled PID or launch transition invalidates a process-group reading.
 // Linux high-water RSS is a distinct per-process measure. Never add
 // maxima from processes sampled at different moments or call it PSS.
 const highWater=ids.map(id=>{
  try{
   const status=shell('cat','/proc/'+id+'/status');
   if(Number(status.match(/^Pid:\s*(\d+)/m)?.[1])!==id)return null;
   const n=Number(status.match(/^VmHWM:\s*(\d+)\s+kB/m)?.[1]);
   return Number.isSafeInteger(n)&&n>0?n:null;
  }catch{return null}
 });
 const check=await list(),stable=JSON.stringify(check)===JSON.stringify(roster);
 const full=stable&&roster.children.length>0&&roster.other===0&&data.every(Number.isFinite);
 return {stable,peakRssKiB:stable?highWater:null,appKiB:stable?data[0]:null,linkedRenderers:roster.children.length,unattributed:roster.other,
   linkedKiB:stable&&roster.children.length&&data.every(Number.isFinite)?data.reduce((a,b)=>a+b,0):null,
   groupKiB:full?data.reduce((a,b)=>a+b,0):null};
}
function memory(samples){
 const valid=samples.filter(s=>Number.isFinite(s?.groupKiB)),app=samples.filter(s=>Number.isFinite(s?.appKiB));
 return {attempts:samples.length,completeSamples:valid.length,peakSampledGroupPssKiB:valid.length?Math.max(...valid.map(s=>s.groupKiB)):null,
   peakSampledAppPssKiB:app.length?Math.max(...app.map(s=>s.appKiB)):null,
   sampledWindowMs:samples.map(s=>s?.spanMs??null),samples};
}
module.exports={pkg,launch,timings,processes,pss,sample,memory};
