// Numeric diagnostic view. Only --rebuild writes summaries. Timing is relative to the recorder, never the wall clock.
'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const names=('elapsedMs spanMs frames fps10 gapUs over33 over50 over100 touches queuedUs responseUs longTasks longestUs longTotalUs errors phase walkMs steps planned distance100 rate redirects crossings projected written validateUs publishUs writeUs reducerUs saveChars revision pending queued syncing requests handoffUs decodeUs restored ordered extras drawCount drawMaxUs drawTotalUs triangles batches terrainReuse terrainBuild screenReuse screenBuild camera zoom100 width flags heapKiB buildCode selfUs planUs saveWaitMs packUs writes '+
  'api cores memoryClassMB lowRam processCpuMs threads gcCount gcTimeMs heapUsedKiB heapMaxKiB nativeUsedKiB availableMiB thermalStatus powerSave nativeFrames slowFramesOver32ms maxFrameUs maxGpuUs callbackDrops refreshHz').split(' ');
const phases=['idle','walking','saving','post','summary'];
function worstInterval(table){
 const peak=table.reduce((best,r)=>r.phase!==4&&Number.isFinite(r.gapUs)&&
   (!best||r.gapUs>best.gapUs)?r:best,null);
 if(!peak)return 'Worst interval gap unavailable';
 const ms=us=>Number.isFinite(us)?+(us/1000).toFixed(2)+' ms':'n/a';
 return 'Worst frame gap '+ms(peak.gapUs)+' · '+(phases[peak.phase]??'n/a')+
   ' · interval ending at '+peak.elapsedMs+' ms · build '+peak.buildCode+'\n'+
   'Same interval · longest task '+ms(peak.longestUs)+' · draw max '+ms(peak.drawMaxUs)+
   ' · write '+ms(peak.writeUs)+' · handoff '+ms(peak.handoffUs)+
   ' · recorded save wait '+(Number.isFinite(peak.saveWaitMs)?peak.saveWaitMs+' ms':'n/a')+
   ' · pending/queued/syncing '+[peak.pending,peak.queued,peak.syncing].join('/');
}
const {validPerformance,resumeTimelines,resumeLabels,diagnosis,saveDiagnosis}=require('../campaign/session-zero44.cjs');
const {stages,reasons}=require('./diagnostics-coverage.cjs');
const outcomes=['pending','completed','failed','cancelled','deferred','rejected','superseded','unknown','background'];
const why=['','cold','warm','missing','stale','invalid','timeout','primed','verified hit','recovered copy','retry','desktop','exploration','combat','pending decision','interruption'];
function timeline(events){
 const ids=new Set(events.map(e=>e[0]));
 return events.map(([id,p,s,t,end,o,r,count,total])=>{
   const parent=p?' ← '+p+(ids.has(p)?'':' (missing)'):'';
   const size=count>=0?' · '+count+(total>=0?'/'+total:''):total>=0?' · total '+total:'';
   return '#'+id+parent+' · '+t+'–'+(end<0?'?':end)+' ms · '+(resumeLabels[s]||stages[s]||'unknown stage '+s)+
     ' · '+outcomes[o]+(r?' · '+(why[r]||reasons[r]||'unknown reason '+r):'')+size;
 }).join('\n');
}
function groups(reports){
 const groups=new Map(),seen=new Set();
 for(const report of reports){
   const [,trigger,rows,events=[]]=report;
   const row=rows.findLast(r=>r[15]!==4)||rows.at(-1);
   function add(kind,identity,ms,size,connection,pace){
     const sizeBand=size<0?'size unknown':size<100000?'small':size<1000000?'medium':'large';
     const bucket=[kind,'API '+row[60],row[61]+' cores',row[62]+' MB',row[51]+' px',sizeBand,connection,pace].join(' · ');
     const key=JSON.stringify([bucket,row[54],identity]);
     if(seen.has(key))return;
     seen.add(key);
     if(!groups.has(bucket))groups.set(bucket,new Map());
     const builds=groups.get(bucket);
     if(!builds.has(row[54]))builds.set(row[54],[]);
     builds.get(row[54]).push(ms);
   }
   if(trigger===6){
     const a=resumeTimelines(events).at(-1);
     if(a?.ready&&a.root[5]===1&&a.total!==null){
       const has=(s,r)=>a.children.some(e=>e[2]===s&&(r===undefined||e[6]===r));
       const kind=has(11)?'replay':has(10,8)?'verified checkpoint':has(6,2)?'warm reader':'unknown cache';
       const size=a.children.find(e=>e[2]===10&&e[7]>=0)?.[7]??-1;
       add('Resume '+kind,[a.root,a.children],a.total,size,has(4)||has(20)?'desktop':has(8)?'local':'route unknown','tap');
     }
   }
   if(trigger===2){
     const leg=rows.findLast(r=>r[15]===4)||rows.findLast(r=>r[15]===3);
     if(leg&&leg[57]>=0)add('Landing '+leg[18]+' steps',leg,leg[57],leg[29],leg[33]>0?'sync active':'sync unobserved','pace '+leg[20]);
   }
 }
 const lines=['Selected diagnostic reports only. Sparse samples and incomplete device or connection data limit comparisons.'];
 for(const [bucket,builds] of groups){
   lines.push(bucket);
   let previous;
   for(const [build,values] of [...builds].sort(([a],[b])=>a-b)){
     values.sort((a,b)=>a-b);
     const n=values.length,median=(values[Math.floor((n-1)/2)]+values[Math.floor(n/2)])/2;
     const comparable=previous&&n>=3&&previous.n>=3&&!bucket.includes('-1')&&!bucket.includes('unknown')&&build>=0&&previous.build>=0;
     lines.push('Build '+build+' · n='+n+' · median '+median+' ms'+(n<3?' · sparse':'')+
       (comparable?' · change '+(median-previous.median)+' ms vs '+previous.build:''));
     previous={n,median,build};
   }
 }
 return lines.join('\n');
}
// A hint selects a fixed, disposable regression. Never copy event rows, save
// contents, timestamps, filenames or parameters from the phone into a test.
function proposals(report){
 if(!validPerformance(report))throw Error('Bad diagnostic report');
 const [,trigger,rows,events=[]]=report, kinds=new Set();
 if(trigger===6||trigger===8)kinds.add('resume');
 if(trigger===2||rows.some(row=>row[15]===1||row[15]===3))kinds.add('arrival');
 if(trigger===4)kinds.add('save');
 for(const [,,stage,,,result,reason] of events){
   if(result!==2&&result!==5&&![16,23,31,32,33,34,37,38,39,46,52,53,59,61].includes(reason))continue;
   if(stage<20||[46,47,48,70].includes(stage))kinds.add('resume');
   else if([62,54,81].includes(stage))kinds.add('combat');
   else if([58,59,60,76].includes(stage))kinds.add('arrival');
   else if([40,67,68].includes(stage)||reason===33)kinds.add('sync');
   else if([65,66,72,83].includes(stage)||reason===31)kinds.add('save');
   else kinds.add('input');
 }
 if(!kinds.size&&[1,7].includes(trigger))kinds.add('input');
 return [...kinds].sort();
}
function summary(dir,limit=1,detail=false,{compare=false,rebuild=false}={}){
 const files=fs.readdirSync(dir).filter(f=>/^[a-f0-9]{64}\.json$/.test(f))
   .map(f=>({f,time:fs.statSync(path.join(dir,f)).mtimeMs})).sort((a,b)=>b.time-a.time);
 const result=[],reports=[],samples=new Set(),seenEvents=new Set();
 for(const {f} of files.slice(0,limit)){
   const bytes=fs.readFileSync(path.join(dir,f));
   if(createHash('sha256').update(bytes).digest('hex')+'.json'!==f)throw Error('Report digest mismatch');
   const report=JSON.parse(bytes);
   if(!validPerformance(report))throw Error('Bad diagnostic report');
   reports.push(report);
   const [,reason,rows,events=[]]=report;
   if(rebuild)saveDiagnosis(path.join(dir,f),report);
   if(compare)continue;
   const triggers=['','stall','post-walk','background interruption','prolonged save','manual capture','resume','incident','interrupted'];
   result.push(triggers[reason]+' · '+rows.length+' samples · elapsed '+rows[0][0]+'–'+rows.at(-1)[0]+' ms');
   result.push(diagnosis(report));
   if(events.length){
     const fresh=events.filter(e=>{
       const key=JSON.stringify([rows[0][54],e]);if(seenEvents.has(key))return false;seenEvents.add(key);return true;
     });
     result.push('Rounded monotonic offsets. Cross-thread timing is approximate. Frame times show paint opportunities.');
     if(detail)result.push(timeline(fresh));
     if(fresh.length!==events.length)result.push('Identical event rows omitted from timeline.');
   }
   const select=detail?names:'buildCode elapsedMs spanMs phase walkMs steps fps10 gapUs responseUs longestUs drawMaxUs writeUs saveWaitMs pending queued syncing maxFrameUs maxGpuUs'.split(' ');
   const unique=rows.filter(row=>{
     const key=JSON.stringify(row);if(samples.has(key))return false;samples.add(key);return true;
   });
   if(unique.length!==rows.length)result.push('Identical counter rows omitted from detail.');
   const table=unique.map(row=>Object.fromEntries(names.map((n,i)=>[n,row[i]===-1?'n/a':row[i]])));
   result.push(worstInterval(table),select.join(' '));
   for(const sample of table){
     sample.phase=phases[sample.phase]??'n/a';
     result.push(select.map(n=>sample[n]).join(' '));
   }
   result.push('Unavailable throughout · '+(names.filter((n,i)=>rows.every(row=>row[i]===-1)).join(', ')||'none'));
 }
 if(compare)return groups(reports);
 const suggestions=[...new Set(reports.flatMap(proposals))];
 if(suggestions.length)result.push('Suggested local regression checks · report '+suggestions.map(k=>'--incident '+k).join(' '));
 return result.join('\n')||'No performance reports received.';
}
if(require.main===module){
 const dir=path.resolve(__dirname,'../private/phone-performance');
 const compare=process.argv.includes('--compare'),rebuild=process.argv.includes('--rebuild');
 console.log(fs.existsSync(dir)?summary(dir,compare||rebuild||process.argv.includes('--all')?64:1,process.argv.includes('--detail'),{compare,rebuild}):'No performance reports received.');
}
module.exports={summary,names,worstInterval,timeline,groups,proposals};
