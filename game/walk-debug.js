// Bounded numeric counters and monotonic offsets. No player identifiers,
// wall-clock timestamps or content. Column order is shared with the receiver.
;(()=>{
 'use strict';
 if(!globalThis.document||!globalThis.requestAnimationFrame)return;
 const key='andnd.performance.1',now=()=>performance.now();
 const number=x=>Number.isFinite(x)?Math.min(2147483647,Math.max(-1,Math.round(x))):-1;
 const blank=()=>Array(80).fill(0);
 let active=false,persistent=true,raf,observer,queue,origin,start,last,input,visibleAt,hiddenAt;
 let totals,first,reportCost=0;
 let r=blank(),ring=[],baseline=[],nativeAt,native,walkAt,landAt,post,stall,cool,deadline;
 // Only numeric, approved fields enter the rolling event log. Event clocks
 // include pauses, unlike the foreground-only legacy frame counters.
 const savedKey='andnd.performance.resume.2';
 let followup=0,manualId=0,progressAt=0,alerted=false;
 let events=[],serial=0,epoch=0,incidentAt=0,manualAt=-Infinity;
 let attempt,previous,interrupted,firstInput,persistTimer,lastOutcome;
 const offset=t=>Math.max(0,number(t-epoch));
 function begin(stage,parent=0,reason=0,count=-1,total=-1,t=now()){
   if(!active||!Number.isInteger(stage)||stage<1||stage>96)return 0;
   const id=++serial;
   events.push([id,Math.max(0,number(parent)),stage,offset(t),-1,0,
     Math.max(0,Math.min(63,number(reason))),number(count),number(total)]);
   if(events.length>96)events.shift();
   return id;
 }
 function end(id,outcome=1,reason,count,total,t=now()){
   if(!active||!id)return;
   const row=events[id-events[0]?.[0]];
   if(!row||row[5])return;
   row[4]=Math.max(row[3],offset(t));row[5]=Math.max(1,Math.min(8,number(outcome)));
   if(reason!=null)row[6]=Math.max(0,Math.min(63,number(reason)));
   if(count!=null)row[7]=number(count);
   if(total!=null)row[8]=number(total);
 }
 function event(stage,parent,outcome,reason,count,total){
   const id=begin(stage,parent,reason,count,total);
   end(id,outcome);return id;
 }
 const labels=['','Resume','Preparing local worker','Loading screen','Downloading from desktop','Waiting for worker',
   'Checking local save','Validating checkpoint','Reading journal','Checking save copies','Restoring state',
   'Replaying history','Returning reply','Decoding reply','Checking response','Applying decision','Drawing the map',
   'Waiting for frame','Controls ready','First input','Waiting for desktop','Checkpoint scheduled in background','Enabling controls','Opening reader'];
 const cache=['Checkpoint status unavailable','Checking checkpoint','Reader already open','No checkpoint','Outdated checkpoint','Invalid checkpoint','Checkpoint timed out','Checkpoint loaded','Verified checkpoint used','Backup restored'];
 const duration=ms=>ms<0?'unavailable':ms>=1000?(ms/1000).toFixed(2)+' s':ms+' ms';
 const sizeLabel=n=>n>=1e6?(n/1e6).toFixed(1)+'M':n>=1000?(n/1000).toFixed(1)+'K':String(n);
 function remember(){
   clearTimeout(persistTimer);persistTimer=0;
   try{localStorage.setItem(savedKey,JSON.stringify([previous,interrupted,attempt?.summary(),lastOutcome]))}catch{}
 }
 function resetResume(on){
   clearTimeout(persistTimer);persistTimer=0;
   events=[];epoch=now();followup=manualId=0;manualAt=-Infinity;incidentAt=firstInput=0;
   previous=interrupted=attempt=lastOutcome=null;
   document.getElementById?.('resume-debug')?.remove();
   if(!on){
     try{localStorage.removeItem(savedKey)}catch{}
     globalThis.AppTrace?.reset();return;
   }
   globalThis.AppTrace?.start();
   try{
     const [last,prior,pending,outcome]=JSON.parse(localStorage.getItem(savedKey)||'[]');
     // Never echo persisted text, even from a damaged record.
     const safe=a=>Array.isArray(a)&&a.length===30&&a.every(n=>Number.isInteger(n)&&n>=-1&&n<=2147483647);
     if(safe(last))previous=last;
     lastOutcome=outcome===1?1:0;
     if(safe(prior))interrupted=prior;
     if(safe(pending)){
       interrupted=pending;interrupted[0]=7;lastOutcome=7;
       const id=begin(1,0,15);
       event(pending[1],id,7,15);end(id,7);
       remember();setTimeout(()=>{if(active&&interrupted===pending){snapshot(now());emit(8)}},0);
     }
   }catch{}
 }
 function describe(a){
   const [outcome,stage,elapsed,wait,frame,hit,history,size]=a;
   const rows=a.slice(8).map((ms,i)=>({ms,name:labels[i+2]})).filter(x=>x.ms>=0&&x.name);
   const slow=rows.filter(x=>x.name!==labels[3]&&x.name!==labels[21]).sort((a,b)=>b.ms-a.ms)[0];
   return [(['','Ready','Failed','Cancelled','Paused','Rejected','Superseded','Interrupted'][outcome]||'Unknown')+
     ' · '+duration(elapsed)+(outcome===1?' to usable controls':' at '+(labels[stage]||'unknown stage')),
     'Loading screen '+duration(wait)+' · First frame '+duration(frame),
     (cache[hit]||cache[0])+(history<0?'':' · '+history+' decisions')+(size<0?'':' · '+sizeLabel(size)+' save characters'),
     ...(slow?['Slowest · '+slow.name+' '+duration(slow.ms)]:[]),
     ...rows.filter(x=>x.name!==labels[3]).map(x=>x.name===labels[21]?x.name:x.name+' · '+duration(x.ms))].join('\n');
 }
 function resume(retry=false){
   if(!active)return;
   attempt?.finish(6);firstInput=0;
   const t0=now(),id=begin(1,0,retry?10:0);
   event(24,id,1,0,t0);
   const times=Array(22).fill(-1);
   let stage=0,child,from=t0,wait,waiting,frame=-1,hit=0,history=-1,size=-1,lastPaint=-Infinity;
   let count=-1,total=-1;
   const current=()=>active&&attempt===api;
   function summary(outcome=0,t=now()){
     const a=times.slice();
     if(stage&&child)a[stage-2]=Math.max(0,a[stage-2])+number(t-from);
     return [outcome,stage,number(t-t0),wait==null?-1:number((waiting??t)-wait),frame,hit,history,size,...a];
   }
   function paint(t){
     if(t-lastPaint<100)return;
     const slot=document.getElementById?.('resume-debug');
     if(!slot)return;
     lastPaint=t;
     slot.textContent=(labels[stage]||'Resuming')+(total>=0&&stage===11?' · '+(count>0?count+' of ':'')+total+' decisions':'')+' · '+((t-t0)/1000).toFixed(1)+' s';
   }
   function close(t,outcome=1){
     if(!child)return;
     end(child,outcome,undefined,count,total,t);
     times[stage-2]=Math.max(0,times[stage-2])+Math.max(0,number(t-from));child=0;
   }
   function step(next,reason=0,n=-1,max=-1,t=now()){
     if(!current())return;
     if(next!==stage||n!==count)progressAt=now();
     t=Math.max(from,Math.min(t,now()));
     if(next===21){event(21,id,8);times[19]=0;return}
     if((next===11||next===10)&&max>=0)history=max;
     if(stage===11&&next===10&&total>=0)count=total;
     if(next===10&&n>=0)size=n;
     if(next===7||next===6||reason===8&&[2,7].includes(hit))hit=reason||hit;
     if(next===stage&&next===11){count=n;total=max;return}
     close(t);from=t;stage=next;count=n;total=max;
     child=begin(stage,id,reason,n,max,t);
     lastPaint=-Infinity;paint(now());
     if(!persistTimer)persistTimer=setTimeout(()=>{persistTimer=0;if(current())remember()},0);
   }
   const api={id,summary,step,paint,
     wait(){if(current()){wait=now();api.screen=begin(3,id);paint(wait)}},
     displayed(matching,usable,reason){
       if(!current())return;
       waiting=now();end(api.screen);step(17,reason);
       requestAnimationFrame(()=>requestAnimationFrame(function check(){
         if(!current())return;
         if(!matching())return api.finish(3);
         if(document.hidden)return requestAnimationFrame(check);
         if(frame<0){frame=number(now()-t0);step(22,reason)}
         if(!usable())return requestAnimationFrame(check);
         event(18,id,1,reason);firstInput=id;api.finish(1);
       }));
     },
     finish(outcome){
       if(!current())return;
       const t=now();close(t,outcome);end(api.screen,outcome);end(id,outcome);
       lastOutcome=outcome;
       if(outcome===1)previous=summary(outcome,t);else interrupted=summary(outcome,t);
       attempt=null;remember();
       setTimeout(()=>{if(active&&events.some(e=>e[0]===id)){snapshot(now());emit(6)}},0);
     }
   };
   alerted=false;attempt=api;api.step(2);return api;
 }
 function signal(t){
   if(!stall&&t>=cool)stall=t+350;
 }
 function touch(e){
   if(!active||document.hidden||!e.isTrusted)return;
   const t=now(),delay=Math.max(0,t-e.timeStamp);
   if(firstInput&&e.type==="pointerdown"){event(19,firstInput);firstInput=0}
   r[8]++;r[9]=Math.max(r[9],delay*1000);
   input??=t;
   if(delay>=100)signal(t);
 }
 function tasks(entries){
   if(!active||document.hidden)return;
   for(const e of entries)if(e.startTime>=visibleAt){
     r[11]++;r[12]=Math.max(r[12],e.duration*1000);r[13]+=e.duration*1000;
     if(e.duration>=100)signal(now());
   }
 }
 function snapshot(t){
   const begin=now();
   r[0]=t-origin;r[1]=t-start;r[3]=r[2]*10000/Math.max(1,r[1]);
   if(walkAt!=null&&r[15]!==3)r[16]=t-walkAt;
   if(landAt!=null&&r[15]===2)r[57]=t-landAt;
   try{if(queue)[r[32],r[33],r[34]]=queue()}catch{}
   r[51]=innerWidth;
   r[53]=performance.memory?.usedJSHeapSize/1024;r[54]=Number('__PERF_BUILD__');
   const sampled=t-nativeAt>=1000;
   if(sampled){
     nativeAt=t;native=null;
     try{
       const a=JSON.parse(globalThis.AndndPerf?.sample()||'null');
       if(Array.isArray(a)&&a.length===20)native=a;
     }catch{}
   }
   for(let i=0;i<20;i++)r[60+i]=!sampled&&i>=14&&i<=18?-1:native?.[i]??-1;
   r[55]+=(now()-begin)*1000+reportCost;reportCost=0;
   const row=r.map(number);
   ring.push(row);if(ring.length>20)ring.shift();
   if(totals&&row[15]){
     // Cumulative summary keeps costs and worst latencies past ring expiry.
     const next=row.slice();
     for(const i of [1,2,5,6,7,8,11,13,25,26,27,28,36,37,38,39,40,42,45,46,47,48,55,56,58,59])
       next[i]=number(totals[i]+row[i]);
     for(const i of [4,9,10,12,35,41,43,44,57])next[i]=Math.max(totals[i],row[i]);
     for(let i=74;i<=78;i++)next[i]=-1;
     next[19]=number(first+row[19]);next[14]|=totals[14];
     next[3]=number(next[2]*10000/Math.max(1,next[1]));next[15]=4;
     totals=next;
   }
   const next=blank();
   for(const i of [15,16,17,18,19,20,21,22,23,24,29,30,31,49,50,52,57])next[i]=r[i];
   r=next;start=t;
 }
 function emit(trigger,tail=false){
   const rows=tail?ring.slice(-2):[...baseline.filter(x=>!ring.includes(x)),...ring];
   if(totals&&!tail)rows.push(totals);
   const details=tail?events.slice(-16):events;
   const before=now();
   let ok=false;
   try{ok=!!globalThis.PerfDelivery?.enqueue([2,trigger,rows,details.map(e=>e.slice())])}catch{}
   reportCost+=(now()-before)*1000;return ok;
 }
 function tick(){
   if(!active||document.hidden)return;
   const t=now();
   raf=requestAnimationFrame(tick);
   if(last!=null){
     const d=t-last;
     r[2]++;r[4]=Math.max(r[4],d*1000);
     if(d>=33)r[5]++;
     if(d>=50)r[6]++;
     if(d>=100){r[7]++;signal(t)}
   }
   last=t;
   if(input!=null){r[10]=Math.max(r[10],(t-input)*1000);input=null}
   attempt?.paint(t);
   if(attempt&&!alerted&&t-Math.max(progressAt,visibleAt)>=5000){
     alerted=true;event(25,attempt.id,4,6);
     if(!incidentAt)incidentAt=t+350;
   }
   // The first report is already durable. Fold overlap into an ordinary
   // incident, and add a bounded tail only when there is new context.
   const tail=followup&&t>=followup;
   if(tail)followup=0;
   const trigger=incidentAt&&t>=incidentAt?7:post&&t>=post?2:deadline&&t>=deadline?4:stall&&t>=stall?1:tail&&serial>manualId?7:0;
   r[55]+=(now()-t)*1000;
   if(t-start>=1000||trigger)snapshot(t);
   if(trigger){
     emit(trigger,!!tail&&trigger===7&&!incidentAt);followup=0;if(trigger===7)incidentAt=0;stall=0;cool=t+5000;
     if(trigger===2){
       post=0;r[15]=0;baseline=[];walkAt=landAt=totals=null;
       for(const i of [16,17,18,19,20,21,22,23,24,57])r[i]=0;
     }
     if(trigger===4)deadline=0;
   }
 }
 function visibility(){
   if(!active)return;
   const t=now();
   if(document.hidden){
     cancelAnimationFrame(raf);followup=0;hiddenAt=t;last=input=null;
     snapshot(t);if(r[15]||stall)emit(3);
     stall=post=deadline=0;
     if(r[15]===3){r[15]=0;baseline=[];totals=null}
   }else{
     const pause=t-(hiddenAt??t);
     if(post)post+=pause;
     origin+=pause;if(walkAt!=null)walkAt+=pause;if(landAt!=null)landAt+=pause;
     visibleAt=start=t;hiddenAt=last=null;cool=0;
     if(r[15]===2)deadline=t+4000;
     cancelAnimationFrame(raf);raf=requestAnimationFrame(tick);
   }
 }
 function set(on,save=true){
   if(save)try{localStorage.setItem(key,on?'1':'0');persistent=true}catch{persistent=false}
   active=on;resetResume(on);cancelAnimationFrame(raf);observer?.disconnect();
   baseline=[];ring=[];r=blank();native=null;nativeAt=-Infinity;totals=null;reportCost=0;
   last=input=walkAt=landAt=hiddenAt=null;stall=cool=post=deadline=0;
   origin=visibleAt=start=now();
   try{globalThis.AndndPerf?.enabled(on)}catch{}
   try{globalThis.PerfDelivery?.enabled(on)}catch{}
   if(!on)return;
   try{
     observer=new PerformanceObserver(l=>tasks(l.getEntries()));
     observer.observe({entryTypes:['longtask']});
   }catch{}
   if(!document.hidden)raf=requestAnimationFrame(tick);else hiddenAt=start;
 }
 const capture={
   start(steps,period,flags,camera,plan){
     const t=now();
     // Split once at departure, preserving the previous leg's final
     // reply when another tap follows immediately.
     if(!post||t-walkAt>=20000){
       snapshot(t);if(post)emit(2);
       baseline=ring.slice(-2);walkAt=t;totals=blank();first=0;
     }else{
       snapshot(t);first=totals[19];
     }
     r[15]=1;r[18]=steps;r[20]=355/period;r[49]=camera;r[52]=flags;r[56]+=plan*1000;
     for(const i of [17,19,21,22,23,24,57])r[i]=0;
     post=deadline=0;landAt=null;
   },
   redirect(n,plan){r[15]=1;r[18]=n;r[21]++;r[56]+=plan*1000;landAt=null;deadline=0},
   progress(n,d){r[17]=n;r[19]+=Math.max(0,d)*100},
   landing(){if(r[15]===1){landAt=now();r[15]=2;deadline=landAt+4000}},
   end(){
     if(walkAt==null||!r[15])return;
     const t=hiddenAt??now();
     if(landAt!=null)r[57]=t-landAt;
     r[16]=t-walkAt;r[15]=3;post=t+1600;deadline=0;
   },
   draw(ms,count,batches,zoom){r[40]++;r[41]=Math.max(r[41],ms*1000);r[42]+=ms*1000;
     r[43]=Math.max(r[43],count/3);r[44]=Math.max(r[44],batches);r[50]=zoom*100},
   chunks(reused,built){r[45]+=reused;r[46]+=built},
   terrain(reuse){r[reuse?45:46]++},
   screen(keep){r[keep?47:48]++},
   camera(mode){r[49]=mode},
   worker(a,pending,rev){
     if(!Array.isArray(a))return;
     r[22]=a[0];r[23]=a[1];r[24]=a[2];r[29]=a[7];
     for(let i=3;i<=6;i++)r[i+22]+=a[i];
     r[58]+=a[8];r[59]+=a[9];
     r[35]=Math.max(r[35],(performance.timeOrigin+now()-a[10])*1000);
     if(Number.isFinite(pending))r[31]=pending;if(Number.isFinite(rev))r[30]=rev;
   },
   unpack(ms,restored,orders){
     r[36]+=ms*1000;r[37]+=restored||0;
     if(orders)for(const x of orders){r[38]+=x.order.length;r[39]+=x.extra.length}
   },
   error(bit){r[14]|=bit;signal(now())}
 };
 globalThis.WalkDebug=Object.freeze({
   begin,end,event,resume,get resuming(){return attempt},
   lastResume(){
     const last=lastOutcome===1?previous:interrupted;
     return [last&&describe(last),lastOutcome===1&&interrupted&&'Last interruption · '+describe(interrupted)]
       .filter(Boolean).join('\n')||'No resume recorded.';
   },
   incident(){if(active&&!incidentAt)incidentAt=now()+350},
   manual(){const t=now();if(!active||t-manualAt<1500)return false;manualAt=t;
     manualId=event(69,globalThis.AppTrace?.current,1,43);
     snapshot(t);const ok=emit(5);
     if(ok){followup=t+750;incidentAt=stall=0}
     return ok},
   get active(){return active},get trace(){return active&&!document.hidden?capture:null},
   finished(){if(active)capture.end()},
   queue(fn){queue=fn},toggle(){set(!active)},
   label(){
     if(!persistent)return 'Change applies until restart.';
     if(!active)return 'Recording stopped. Pending reports cleared.';
     const s=globalThis.PerfDelivery?.status();
     return 'Send timing and device stats to your desktop · '+(s?.pending||0)+' queued'+(s?.last?' · sent previously':'');
   }
 });
 for(const name of ['pointerdown','pointerup'])addEventListener(name,touch,{passive:true,capture:true});
 addEventListener('error',()=>{if(active)capture.error(1)});
 addEventListener('unhandledrejection',()=>{if(active)capture.error(2)});
 document.addEventListener('visibilitychange',visibility);
 let on=true;
 try{on=localStorage.getItem(key)!=='0'}catch{persistent=false}
 set(on,false);
})();
