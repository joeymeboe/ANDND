// Local commands resolve at reader acceptance. Sync uses a separate queue.
// The existing ZeroTier bridge remains the sole network client.
function HouseOffline(hooks){
 'use strict';
 const {online,connected=online,exchange,notify}=hooks;
 if(location.origin!=='https://appassets.androidplatform.net'||!globalThis.Worker||!globalThis.indexedDB)return null;
 const states=new Map(),waiting=new Map(),queue=new Set(),faults=new Set(),kept=new Set();
 const syncing=new Set(),retrying=new Set();
 globalThis.WalkDebug?.queue(()=>[queue.size,syncing.size,waiting.size]);
 const transfers=new Map(),deferred=new Map(),rescues=new Set();
 // A local move may win the journal race after the desktop has already
 // confirmed an immutable snapshot. Keep one such reply per active slot
 // until the worker advances the upload or the connection changes.
 let confirmed=new Map();
 let snapshots=false,oldest=0;
 const reasons={
   conflict:'Different desktop history · both copies kept',reader:'Matching desktop reader required',
   restore:'Desktop could not verify the save',storage:'Check desktop backup storage',
   origin:'Campaign origin differs',chain:'Save history needs review',stamp:'Decision version differs',
   decision:'Decision history differs',revision:'Save revision differs',preferences:'Settings history differs',
   state:'Save comparison failed',invalid:'Desktop rejected the backup',bytes:'Transfer interrupted',
   'backup-record':'Original kept · phone record needs review','backup-size':'Backup exceeds transfer size',
   'backup-receipt':'Could not verify desktop receipt',LOCAL_QUOTA:'Check phone storage',
   LOCAL_STORAGE:'Phone storage unavailable',connection:'Waiting for desktop reply',worker:'Preparing backup'
 };
 function progress(id,text){
   clearTimeout(transfers.get(id)?.timer);
   const item={text};transfers.set(id,item);
   if(text)item.timer=setTimeout(()=>{
     if(transfers.get(id)===item&&connected()){
       item.text='Backup stalled · '+text;notify();
     }
   },30000);
 }
 function pauseBackup(id,reason,index){
   const prior=deferred.get(id),attempt=(prior?.attempt||0)+1;
   const transient=['storage','worker','connection','bytes','LOCAL_QUOTA','LOCAL_STORAGE','backup-receipt'].includes(reason);
   const until=transient?performance.now()+Math.min(30000,1000*2**Math.min(attempt-1,5)):Infinity;
   deferred.set(id,{attempt,until,text:(reasons[reason]||reasons.invalid)+
     (Number.isSafeInteger(index)?' · change '+(index+1):'')+(transient?' · retrying':'')});
   progress(id,null);syncing.delete(id);queue.add(id);notify();
 }
 const imports=new Set(),legacy=new Set(),remoteSessions=new Set(),copies=new Map(),stages=new Map();
 let retryAt=0;
 let worker,serial=0,generation,extended=false,mineReady=false,ready=false,loading=true,broken=false,manifest=null,percent=null,
     busy=false,scheduled,hosted=0,retry=0,quietAt=0,playing=0,receipt=null,batch=false;
 // Coalesce bursts, never the actual operations. A saved play's ordered
 // outbox lives in IndexedDB and is rediscovered on reconnect or restart.
 const quietMs=1200;
 function activity(){
   // Take short gaps between actions when there is a backlog.
   const backlog=[...states.values()].some(s=>s.pending>=16);
   const now=performance.now();
   if(!oldest)oldest=now;
   quietAt=Math.min(now+(backlog?150:quietMs),snapshots?oldest+3000:Infinity);
 }
 function idle(){return (snapshots||!playing)&&performance.now()>=quietAt}
 function flush(play){
   if(remoteSessions.delete(play)&&!legacy.has(play))queue.add(play);
   quietAt=0;kick();
 }
 const owner=play=>'andnd.house.local.2.'+play;
 function ids(){
   try{
     const list=JSON.parse(localStorage.getItem('andnd.campaign.bookmarks.1')||'[]');
     return list.filter(x=>DMLink.hex(x,32)).reverse();
   }catch{return []}
 }
 function reserved(play){
   try{return !!localStorage.getItem(owner(play))}catch{return true}
 }
 function dirty(play){
   const state=states.get(play);
   return !!(state?.saving||state?.saveError);
 }
 function failed(play){return states.get(play)?.saveError}
 function writing(play){
   return dirty(play)||[...waiting.values()].some(t=>t.play===play&&t.mutates);
 }
 function record(play,status){
   if(!play||!status)return false;
   const prior=states.get(play);
   if(prior?.seq!=null&&(!Number.isSafeInteger(status.seq)||status.seq<=prior.seq))return false;
   states.set(play,status);
   return true;
 }
 const drains=new Map();
 function retrySave(play){
   if(!drains.has(play)){
     drains.set(play,call('retrySave',{play}).then(()=>!writing(play),()=>false)
       .finally(()=>{drains.delete(play);notify()}));
   }
   return drains.get(play);
 }
 function fail(){
   globalThis.WalkDebug?.trace?.error(4);
   for(const play of states.keys())if(writing(play))states.get(play).saveError='LOCAL_STORAGE';
   broken=true;ready=false;worker?.terminate();
   for(const {reject} of waiting.values())reject(Error('LOCAL_SAVE'));
   waiting.clear();notify();
   settle();
 }
 // Pin the exact local response for the lifetime of this ticket. An
 // extension can ignore an older accepted offer without advancing this base.
 let retained;
 function unpack(task,data){
   const trace=globalThis.WalkDebug?.trace,started=trace&&performance.now();
   const view=data.value;
   if(data.reused){
     for(const path of data.reused){
       let source=task.base,target=view;
       for(let i=0;i<path.length-1;i++){
         source=source[path[i]];target=target[path[i]];
       }
       const key=path.at(-1);
       target[key]=source[key];
     }
     if(data.cellOrders)for(const {i,order,extra} of data.cellOrders){
       const before=task.base.chart.chart.floors[i].cells,cells=new Array(order.length);
       for(let j=0;j<order.length;j++){
         const k=order[j];
         cells[j]=k<before.length?before[k]:extra[k-before.length];
       }
       view.chart.chart.floors[i].cells=cells;
       if(!extra.length&&cells.length===before.length&&typeof ContextMap!=='undefined')
         ContextMap.reordered?.(cells,before);
     }
     if(data.waypointPack)try{WaypointTree.attach(view,data.waypointPack)}catch{/* read on demand */}
   }
   trace?.unpack(performance.now()-started,data.reused?.length,data.cellOrders);
   if(task.localView)retained={id:data.id,play:task.play,view};
   return view;
 }
 function call(op,data={},movement,onResumeStage){
   return new Promise((resolve,reject)=>{
     if(broken)return reject(Error('LOCAL_SAVE'));
     const id=++serial;
     const base=movement&&retained?.play===data.play&&retained.view.stamp===data.command.stamp?
       retained.view:null;
     if(base)data.base={id:retained.id,revision:base.revision};
     const resume=op==='play'&&data.command.op==='resume';
     const trace=resume?globalThis.WalkDebug?.resuming:null;
     const stage=resume?onResumeStage:null;
     trace?.step(5);
     const app=globalThis.AppTrace;
     if(app&&globalThis.WalkDebug?.active&&!trace){
       const sync=op==='request'||op==='receive',save=op==='play'&&data.command.op!=='resume';
       const parent=sync?app.begin(67,48,0):save?app.begin(66,47):app.current;
       const work=app.begin(65,44,parent);
       const done=resolve,failed=reject;
       resolve=value=>{
         app.end(work,1,62);
         if(sync||save)app.end(parent,sync?8:1,62);
         done(value);
       };
       reject=error=>{
         const retry=error?.message==='BACKGROUND_RETRY';
         app.end(work,retry?4:2,retry?21:32);
         if(sync||save)app.end(parent,retry?4:2,error?.message==='LOCAL_SAVE'?31:32);
         failed(error);
       };
     }
     waiting.set(id,{resolve,reject,trace,stage,play:data.play,movement,base,localView:op==='play',mutates:op==='play'&&data.command.op!=='resume',content:['load','offset','append'].includes(op)});
     if(movement)movement.id=id;
     try{worker.postMessage({id,op,...data,...(trace||stage?{resumeTiming:true}:{}),...(movement&&globalThis.WalkDebug?.active?{timing:true}:{})})}catch{waiting.delete(id);reject(Error('LOCAL_SAVE'))}
   });
 }
 function mark(play){
   const span=globalThis.AppTrace?.begin(72,50);
   try{
     if(localStorage.getItem(owner(play))!=='1')localStorage.setItem(owner(play),'1');
     if(!reserved(play))throw Error('LOCAL_SAVE');
     globalThis.AppTrace?.end(span);
   }catch(error){globalThis.AppTrace?.end(span,2,31);throw error}
 }
 async function inspect(play,width){
   try{
     await call('status',{play,width});
     if(states.get(play)?.ready){mark(play);faults.delete(play)}
     else if(reserved(play))faults.add(play);
   }catch{faults.add(play)}
   notify();
 }
 async function activate(){
   const saves=ids();
   for(const id of saves)await inspect(id,saves.length===1?(innerWidth<370?320:390):undefined);
   // Let resume and its first return finish before a cold sync reader
   // starts verifying the same history. No delay to local availability.
   if(saves.length)activity();
 }
 // Boot owns discovery. Selected saves can join or preempt the menu scan
 // once the reader and ownership list are known. Never race a download
 // against discovery, and never use a menu status as gameplay authority.
 const scans=new Map();
 let selected,started;
 const discovered=new Promise(resolve=>{started=resolve});
 function scan(id){
   if(!scans.has(id))scans.set(id,inspect(id));
   return scans.get(id);
 }
 async function loaded(id){
   if(!loading||!id)return boot;
   selected=id;
   await discovered;
   if(selected!==id)return boot;
   if(ready&&!broken)await scan(id);
   if(!local(id))await boot;
 }
 const boot=(async()=>{
   try{
     worker=new Worker('/house-worker.js');
     worker.onerror=worker.onmessageerror=fail;
     worker.onmessage=({data})=>{
       if(data.saveState===true){
         // Notices carry no gameplay authority, even if a ticket is active.
         const {play,status}=data;
         if(!states.has(play)&&![...waiting.values()].some(t=>t.localView&&t.play===play))return;
         if(record(play,status)){
           if(!dirty(play)&&status.pending){queue.add(play);kick()}
           notify();
         }
         return;
       }
       const task=waiting.get(data.id);if(!task)return;
       if(data.resumeStage){
         const [stage,reason,count,total,time]=data.resumeStage;
         task.trace?.step(stage,reason,count,total,time-performance.timeOrigin);
         task.stage?.(stage,count,total);return;
       }
       task.trace?.step(13);
       if(data.timing)globalThis.WalkDebug?.trace?.worker(data.timing,data.status?.pending,data.value?.revision);
       if(!data.ok&&!data.retry)globalThis.WalkDebug?.trace?.error(8);
       if(data.ok&&task.movement&&Object.hasOwn(data,'rows')){
         // A newer target can supersede an offer, never a committed prefix.
         try{task.movement.receive(data.rows)}
         catch{
           task.movement.finish();
           waiting.delete(data.id);
           task.reject(Error('LOCAL_SAVE'));
         }
         return;
       }
       if(data.ok&&task.movement&&(Number.isSafeInteger(data.arrival)||Number.isSafeInteger(data.accepted))){
         const m=task.movement;
         if(!m.done&&m.version===data.version){
           if(data.arrival){
             m.offer=data.arrival;
             if(m.landed===m.offer)m.ready?.();
           }else if(m.landed===data.accepted){
             // Acknowledge before resolving. Subsequent commands stay
             // behind this ticket on the worker's serial queue.
             m.finish();
             waiting.delete(data.id);
             record(task.play,data.status);
             task.resolve(unpack(task,data));
           }
         }
         return;
       }
       if(data.ok&&task.movement&&Number.isSafeInteger(data.limit)){
         if(task.movement.version===(data.version??0))task.movement.limit(data.limit);
         return;
       }
       waiting.delete(data.id);
       if(data.status&&task.play)record(task.play,data.status);
       if(data.retry){task.reject(Error(data.reason||'BACKGROUND_RETRY'));return}
       if(!data.ok){task.reject(Error(data.reason||'LOCAL_SAVE'));return}
       ready=data.ready;generation=data.generation;
       if(task.content){extended=data.extended;mineReady=data.mineReady===true}
       if(data.baked&&data.value?.frame)try{
         RoomMesh.prime(data.value.frame,data.baked);
       }catch{/* Rebuild from the approved orbit on any cache failure. */}
       task.resolve(unpack(task,data));
     };
     const plays=await call('load',{warm:ids().length>0,width:innerWidth<370?320:390});
     for(const id of plays)rescues.add(id);
     const raw=localStorage.getItem('andnd.campaign.bookmarks.1'),existing=ids().reverse();
     if(raw!==null&&JSON.stringify(existing)!==raw)throw Error('LOCAL_SAVE');
     if(ready){
       const known=new Set(existing),all=new Set([...existing].reverse().concat(plays));
       started();
       while(all.size){
         const id=all.has(selected)?selected:all.values().next().value;
         all.delete(id);
         await scan(id);
         // Let the selected request enter the worker before more menu work.
         if(all.size)await new Promise(resolve=>setTimeout(resolve,0));
       }
       // Re-read after the awaits so a newly remembered bookmark survives.
       const now=ids().reverse(),added=plays.filter(id=>!known.has(id)&&!now.includes(id)&&local(id));
       if(added.length){
         localStorage.setItem('andnd.campaign.bookmarks.1',JSON.stringify(now.concat(added)));
         if(manifest)for(const id of added)queue.add(id);
         document.dispatchEvent(new Event('house-bookmarks'));
       }
       if(existing.length||plays.length)activity();
     }
   }catch{fail()}
   finally{started();loading=false;scans.clear();notify();kick();if(online())hooks.afterSync?.()}
 })();
 function local(play){return ready&&!faults.has(play)&&(!play||states.get(play)?.ready===true)}
 function dm(play){
   if(loading||broken||writing(play))return false;
   if(local(play))return states.get(play)?.state==='synced';
   return !faults.has(play)&&!reserved(play)&&(!manifest||legacy.has(play)||remoteSessions.has(play));
 }
 function conflict(play){return states.get(play)?.state==='conflict'&&!kept.has(play)}
 function copyLabel(play){
   const bytes=copies.get(play);
   if(!connected())return 'Download paused · check ZeroTier on both devices';
   const stage=stages.get(play);
   if(performance.now()<retryAt){
     const problem={request:'Couldn’t prepare phone storage',exchange:'Desktop save unavailable',
       receive:'Couldn’t verify or store the download'}[stage]||'Phone copy interrupted';
     return problem+' · retrying automatically';
   }
   if(!bytes&&stage==='exchange')return 'Requesting save from desktop…';
   if(!bytes)return 'Preparing phone copy…';
   if(bytes.done===bytes.total)return 'Verifying phone copy…';
   return 'Downloading save · '+Math.floor(bytes.done*100/bytes.total)+'%';
 }
 function label(play){
   const s=states.get(play);
   if(s?.saveError)return s.saveError==='LOCAL_QUOTA'?'Not saved · free phone storage':'Phone save failed · keep the app open';
   if(s?.saving)return 'Saving on phone…';
   if(s?.contentNeeded)return 'World data needed · reconnect to download and resume';
   const hold=deferred.get(play)?.text;
   if(hold)return hold;
   if(connected()&&transfers.get(play)?.text)return transfers.get(play).text;
   if(faults.has(play)||!loading&&!local(play)&&reserved(play))return 'Phone save unavailable · kept for recovery';
   if(s?.state==='conflict')return kept.has(play)?'Phone copy · upload paused':'Two saves · choose a copy';
   if(!local(play)){
     if(legacy.has(play)||remoteSessions.has(play))return 'Older save · desktop only';
     if(!loading&&!connected())return 'Reconnect once to download this save';
     if(manifest&&(stages.has(play)||copies.has(play)||queue.has(play)||[...imports].some(task=>task.play===play)))return copyLabel(play);
     if(s?.state==='incompatible')return 'Save unavailable on this desktop';
   }
   if(s?.pending){
     if(snapshots||!connected())return 'Saved on phone · backup queued · '+s.pending+' change'+(s.pending===1?'':'s');
     const phase=!connected()?'Saved on phone':retrying.has(play)?'Retrying sync':
       syncing.has(play)?'Syncing':'Saved on phone';
     return phase+' · '+s.pending+' pending';
   }
   if(local(play))return s.state==='synced'?'Ready offline · synced':'Ready offline';
   return loading?'Checking phone…':'Desktop required';
 }
 function needsCopy(id){
   return !local(id)&&!faults.has(id)&&!reserved(id)&&!legacy.has(id)&&!remoteSessions.has(id);
 }
 function status(){
   if(loading)return 'Checking offline saves…';
   if(broken)return 'Offline storage unavailable';
   if(percent!==null&&!ready)return 'Preparing offline play · '+percent+'%';
   if(!ready)return '';
   const list=ids(),pending=list.reduce((n,id)=>n+(states.get(id)?.pending||0),0);
   const issue=list.find(failed)||list.find(dirty)||list.find(id=>deferred.has(id));
   if(issue)return label(issue);
   if(list.some(id=>states.get(id)?.state==='conflict'))return 'Separate copies · sync paused';
   if(pending){
     const dirty=list.filter(id=>states.get(id)?.pending);
     return dirty.length===1?label(dirty[0]):dirty.length+' backups pending';
   }
   const first=[...imports].find(task=>!task.fresh)?.play??list.find(needsCopy);
   if(first)return !connected()?'Waiting to download save':manifest?copyLabel(first):'Desktop required';
   if(list.some(id=>!local(id)))return 'Ready for new games · check each save';
   return 'Ready offline';
 }
 function kick(ms=0){
   clearTimeout(scheduled);
   if(!loading&&!busy&&!broken&&(!playing||snapshots)&&manifest&&Number.isFinite(ms))
     scheduled=setTimeout(pump,Math.max(ms,Math.max(quietAt,retryAt)-performance.now()));
 }
 // A stored "incompatible" result can predate a desktop upgrade. Only a
 // response from this connection can authorize resuming on the old host.
 // A local campaign never waits here, including while a sync is in flight.
 function settle(error){
   for(const task of imports){
     const {play,fresh}=task;
     const problem=broken||faults.has(play)?'LOCAL_SAVE':error;
     if(problem)task.finish(problem);
     else if(fresh?ready:local(play)||legacy.has(play))task.finish();
   }
 }
 function suspend(){
   confirmed=new Map();
   manifest=null;batch=false;legacy.clear();
   for(const id of transfers.keys())progress(id,null);
   settle('IMPORT_INTERRUPTED');
 }
 function prepare(play,fresh,signal){
   if(generation!==manifest.generation)throw Error('IMPORT_INTERRUPTED');
   return new Promise((resolve,reject)=>{
     // Bound only the wait screen. An in-flight copy may finish safely
     // after Back, a lost link or a slow validation. Never delete a page.
     let timer;
     const progress=()=>{
       clearTimeout(timer);
       timer=setTimeout(()=>finish('IMPORT_INTERRUPTED'),30000);
     };
     const abort=()=>finish('Interrupted');
     function finish(reason){
       clearTimeout(timer);
       imports.delete(task);signal?.removeEventListener('abort',abort);
       if(reason)reject(Error(reason));else resolve();
     }
     const task={play,fresh,finish,progress};
     imports.add(task);signal?.addEventListener('abort',abort,{once:true});
     progress();
     if(!fresh)queue.add(play);
     retryAt=0;flush();notify();
   });
 }
 function refresh(m,canBatch=false,reconnect=false,canSnapshot=false){
   const changed=reconnect||!manifest||m?.generation!==manifest.generation||batch!==canBatch||snapshots!==canSnapshot;
   snapshots=canSnapshot;
   manifest=m||null;
   batch=canBatch;
   if(changed){
     confirmed=new Map();
     legacy.clear();deferred.clear();
     if(snapshots)for(const id of rescues)queue.add(id);
   }
   if(!m){suspend();return}
   if(!loading&&generation!==m.generation){settle('IMPORT_INTERRUPTED');return}
   for(const id of ids()){
     if(remoteSessions.has(id)||legacy.has(id))continue;
     // One reconciliation at connection time. A routine liveness probe
     // must not trigger another download or replace a clean checkpoint.
     if(changed||states.get(id)?.state!=='synced')queue.add(id);
   }
   kick();
 }
 function available(){return !hosted&&manifest&&online()&&generation===manifest.generation}
 async function pump(){
   if(busy||!available())return;
   busy=true;
   let delay=0;
   try{
     if(!extended){
       const m=manifest;
       let offset=await call('offset',{manifest:m});
       while(!extended&&available()&&m.generation===generation){
         const reply=await exchange({op:'house-read',v:2,generation,offset,count:16});
         if(reply.status!=='house')throw Error();
         const next=await call('append',{manifest:m,chunks:reply.chunks});
         if(next>offset)for(const task of imports)task.progress();
         offset=next;
         percent=Math.floor(100*offset/m.size);notify();
       }
       if(ready){
         percent=null;await activate();
         for(const id of ids())queue.add(id);
         for(const task of imports)if(task.fresh)queue.delete(task.play);
         if(imports.size)quietAt=0;
         settle();
       }
     }
     while(ready&&available()&&queue.size&&idle()){
       oldest=0;
       const selected=imports.values().next().value;
       const eligible=id=>!(deferred.get(id)?.until>performance.now());
       const play=receipt?.play??(selected&&queue.has(selected.play)&&eligible(selected.play)?selected.play:[...queue].find(eligible));
       if(!play){
         delay=Math.min(...[...queue].map(id=>deferred.get(id).until-performance.now()));break;
       }
       queue.delete(play);
       const rescueOnly=faults.has(play)||states.get(play)?.state==='conflict';
       if(remoteSessions.has(play)||rescueOnly&&(!snapshots||!rescues.has(play))){receipt=null;continue}
       const snapshot=snapshots&&(local(play)||rescueOnly);
       try{
         // Local scheduling hint only. The existing sync packet and its
         // verification are identical for a first copy and a reconnect.
         const acquiring=!local(play)&&!rescueOnly;
         if(!receipt){
           if(acquiring)stages.set(play,'request');
           if(snapshot&&!transfers.get(play)?.text)progress(play,'Preparing backup');
           const request=await call('request',{play,batch,acquiring,snapshot,rescueOnly});
           if(!request&&rescueOnly){rescues.delete(play);progress(play,null);continue}
           if(!snapshot&&request.kind!=='get'){
             pauseBackup(play,'reader');continue;
           }
           if((!idle()&&!snapshot)||!available()){queue.add(play);break}
           if(acquiring){stages.set(play,'exchange');notify()}
           else if(states.get(play)?.pending&&!syncing.has(play)){
             syncing.add(play);retrying.delete(play);notify();
           }
           if(snapshot&&request.data){
             const end=request.offset+request.data.length;
             progress(play,request.kind==='rescue'?'Protecting original · '+Math.floor(request.offset*100/request.total)+'%':
               end===request.total?'Verifying backup':'Backing up · '+Math.floor(request.offset*100/request.total)+'%');
             notify();
           }
           const session=confirmed;
           const key=snapshot&&request.kind==='snapshot'?JSON.stringify(request):null;
           const prior=key&&session.get(play);
           const reuse=prior?.key===key;
           if(!reuse)session.delete(play);
           const result=reuse?{status:'sync',sync:prior.reply}:await exchange(request);
           if(result.status!=='sync')throw Error();
           if(result.sync?.state==='checking'){
             if(!transfers.get(play)?.text?.includes('Verifying backup'))progress(play,'Verifying backup');
             deferred.set(play,{attempt:0,until:performance.now()+2000});
             queue.add(play);notify();continue;
           }
           if(snapshot&&['held','incompatible'].includes(result.sync?.state)){
             pauseBackup(play,result.sync.state==='held'?result.sync.reason:'reader',result.sync.index);continue;
           }
           receipt={play,request,reply:result.sync,snapshot,session,key,reuse};
         }
         // A move may have started during the network round trip. Hold
         // the reply until the next break. The persisted operation stays
         // pending until the exact receipt is committed.
         if(!idle()&&!receipt.snapshot){queue.add(play);break}
         const pending=states.get(play)?.pending,installing=!local(play);
         const packet=receipt;receipt=null;
         if(installing&&packet.reply?.state==='checkpoint'){
           const {offset,total,data}=packet.reply,done=offset+data?.length;
           if(Number.isSafeInteger(done)&&Number.isSafeInteger(total)&&done>0&&done<=total){
             if(done>(copies.get(play)?.done??0))
               for(const task of imports)if(task.play===play)task.progress();
             copies.set(play,{done,total});notify();
           }
         }
         if(installing)stages.set(play,'receive');
         const {session,key,reuse,...wire}=packet;
         const more=await call('receive',{...wire,acquiring:installing});
         if(packet.reply?.state==='rescued')rescues.delete(play);
         deferred.delete(play);
         if(more&&session===confirmed&&key&&packet.reply?.state==='backed'&&
           packet.reply.play===play&&packet.reply.transfer===packet.request.transfer){
           // Re-run the usual worker verification and compare/exchange on
           // retry. This cache grants no progress and never clears a queue.
           session.set(play,{key,reply:packet.reply});
           if(reuse)deferred.set(play,{until:performance.now()+100});
         }else session.delete(play);
         if(!more||!packet.request.data||packet.reply?.state==='backed')progress(play,null);
         stages.delete(play);
         if(!more||local(play))copies.delete(play);
         if(more)queue.add(play);
         else if(!states.get(play)?.pending)queue.delete(play);
         if(local(play))mark(play);
         else if(!more&&!reserved(play)&&packet.reply.state==='incompatible')legacy.add(play);
         else if(!more)for(const task of imports)if(task.play===play)task.finish('IMPORT_INTERRUPTED');
         settle();
         if((pending||installing)&&states.get(play)?.state==='synced')hooks.afterSync?.();
         if(!more||!states.get(play)?.pending)syncing.delete(play);
         retrying.delete(play);
         if(!more||!states.get(play)?.pending||pending!==states.get(play)?.pending)notify();
       }catch(e){
         confirmed.delete(play);
         syncing.delete(play);retrying.add(play);
         if(snapshot){
           pauseBackup(play,Object.hasOwn(reasons,e.message)?e.message:
             e.message==='BACKGROUND_RETRY'?'worker':'connection');continue;
         }
         if(e.message==='LOCAL_SAVE'){faults.add(play);settle();notify();continue}
         queue.add(play);throw e;
       }
     }
     retry=0;retryAt=0;
   }catch(e){
     // A successful hello is not a successful save transfer. Preserve
     // backoff across re-probes and release a waiting Resume on failure.
     settle(e.message==='LOCAL_SAVE'?'LOCAL_SAVE':'IMPORT_INTERRUPTED');
     delay=Math.min(30000,1000*2**Math.min(retry++,5));
     retryAt=performance.now()+delay;
     notify();
   }finally{
     busy=false;
     if(available()&&(!extended||queue.size))kick(delay);
   }
 }
 // Reached counts are one-way. They never enter the host transport or
 // the request queue that the active writer is keeping exclusive.
 function travel(command,limit,receive){
   const {play}=command,movement={limit,receive,version:0,reached:0};
   if(command.op!=='walk'||!local(play)||conflict(play))throw Error('LOCAL_SAVE');
   if(failed(play))throw Error(failed(play));
   mark(play);playing++;activity();
   const reply=call('play',{play,command},movement).finally(()=>{
     globalThis.WalkDebug?.finished();
     playing--;activity();queue.add(play);notify();kick();
   });
   movement.finish=()=>{
     movement.done=true;
     worker.postMessage({id:movement.id,op:'reach',count:movement.reached,end:true,
       accepted:true,version:movement.version});
   };
   const trip={reply,landing(at,ready){
     const id=movement.id;
     if(waiting.get(id)?.movement!==movement||movement.done||movement.landed||
        !Number.isSafeInteger(at)||at<1||at<movement.reached)return false;
     movement.reached=movement.landed=at;
     movement.ready=ready;
     worker.postMessage({id,op:'land',at,version:movement.version});
     return true;
   },continue(at,target){
     const {id,version}=movement;
     // The page can reach the junction ahead of the worker. Send the
     // projected leg now. The writer validates the original landing first.
     if(waiting.get(id)?.movement!==movement||movement.done||
        movement.landed!==at||(movement.offer!=null&&movement.offer!==at)||!Number.isSafeInteger(at)||
        !Array.isArray(target)||target.length!==3||!target.every(Number.isFinite))return false;
     worker.postMessage({id,op:'extend',at,target,version});
     movement.version++;
     movement.landed=movement.offer=movement.ready=null;
     return true;
   },redirect(at,target){
     const id=movement.id;
     if(waiting.get(id)?.movement!==movement||movement.done||
        movement.landed||!Number.isSafeInteger(at)||at!==movement.reached+1||
        !Array.isArray(target)||target.length!==3||!target.every(Number.isFinite))return false;
     worker.postMessage({id,op:'redirect',at,target});
     movement.version++;movement.offer=null;
     return true;
   },reach(count,end=false){
     if(movement.done||!Number.isSafeInteger(count)||count<0)return;
     movement.reached=Math.max(count,movement.reached);
     if(end)movement.done=true;
     const id=movement.id;
     if(waiting.get(id)?.movement===movement)worker.postMessage({id,op:'reach',count,end});
   }};
   return trip;
 }
 async function route(command,signal,remote,onResumeStage){
   const play=command.play;
   if(!local(play))await boot;
   if(Object.hasOwn(command,'linkedSource')&&(command.op!=='resume'||!local(play)||
      command.linkedSource?.play!==play||conflict(play)))throw Error('LOCAL_RESTORE');
   if(signal?.aborted)throw Error('Interrupted');
   if(!local(play)&&!remoteSessions.has(play)){
     if(broken||faults.has(play)||reserved(play))throw Error('LOCAL_SAVE');
     if(manifest&&!legacy.has(play)&&(command.op==='resume'||command.op==='new'&&!ready)){
       if(command.op==='resume'){
         globalThis.WalkDebug?.resuming?.step(4,11);
         onResumeStage?.(4);
       }
       await prepare(play,command.op==='new',signal);
       if(signal?.aborted)throw Error('Interrupted');
     }
   }
   if((ready&&command.op==='new')||local(play)){
     if(conflict(play))throw Error('FORK');
     if(failed(play)&&command.op!=='resume')throw Error(failed(play));
     playing++;activity();
     try{
       mark(play);
       const view=await call('play',{play,command},undefined,onResumeStage);
       if(command.op!=='resume'||!dm(play))queue.add(play);
       notify();return view;
     }catch(error){
       if(/^LOCAL_/.test(error?.message))throw error;
       throw Error(error?.name==='QuotaExceededError'?'LOCAL_QUOTA':'LOCAL_SAVE');
     }
     finally{playing--;activity();kick()}
   }
   // Never silently switch back to the host if local progress could be missing.
   if(Object.hasOwn(command,'linkedSource')||command.op==='walk'||reserved(play)||faults.has(play))throw Error('LOCAL_SAVE');
   if(command.op!=='resume'||!legacy.has(play))throw Error('IMPORT_INTERRUPTED');
   globalThis.WalkDebug?.resuming?.step(20,11);
   onResumeStage?.(20);
   remoteSessions.add(play);
   hosted++;
   try{return await remote()}
   finally{hosted--;kick()}
 }
 async function resolve(play,choice,digest){
   if(!conflict(play)||writing(play))throw Error('FORK');
   await call('resolve',{play,choice,digest});
   if(choice==='phone')kept.add(play);
   else{queue.add(play);kick()}
   notify();
 }
 
 return {local,dm,route,travel,status,label,writing,failed,retrySave,needsCopy:()=>ids().some(needsCopy),refresh,suspend,kick,flush,conflict,resolve,loaded,
   linkedSource:async link=>{
     await boot;
     return !!link&&local(link.play)&&!conflict(link.play)&&await call('linked-source',{play:link.play,link})===true;
   },
   branches:play=>call('branches',{play}),get ready(){return ready},get mineReady(){return ready&&mineReady},get loading(){return loading}};
}
