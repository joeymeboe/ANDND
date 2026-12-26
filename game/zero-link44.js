// A foreground connection to one desktop. The native client owns the address,
// the server pin and the installation credential. No private values enter JS.
function ZeroConnect44(bridge){
 'use strict';
 let capable=false,magic=false,orbit=false,rules=false,rulesUnavailable=false,plan=null,phase='connecting',flight=null,pending=null,timer,failures=0,listener=()=>{};
 const text={
   connecting:'Connecting to desktop over ZeroTier…',
   online:'Desktop connected · ZeroTier',
   offline:'Desktop unavailable. Check ZeroTier and keep your computer awake. Retrying…',
   denied:'Desktop did not recognize this installation. Check the registered phone.',
   paused:'Desktop disconnected.'
 };
 let ruleEffects=false,floor=false,stride=false,magicMap=false,magicBattle=false,packs=false,reasoning=false,routine=false,rolls=false;
 const diagnostics=typeof PerfDelivery==='undefined'?null:PerfDelivery;
 let performanceSchema=0;
 // Existing saves, transfers and foreground work always own the socket first.
 const available=()=>linked()&&(!flight||flight.diagnostic)&&!document.hidden;
 function interruptDiagnostic(){
   if(flight?.diagnostic){flight.preempted=true;flight.cancel()}
 }
 diagnostics?.attach(async report=>{
   if(!linked())return phase==='denied'?'failed':'offline';
   if(report[0]>performanceSchema)return 'incompatible';
   if(flight||document.hidden)return 'paused';
   const task=exchange({op:'performance',v:1,report}),job=flight;
   let response;
   try{response=await task}catch{return job?.preempted?'paused':'retrying'}
   return response.status==='performance'&&response.received===1?true:'failed';
 },interruptDiagnostic,()=>local?.status?.(),()=>phase);
 let backupReady=false,backupRead=false;
 const backup=typeof Party73Sync!=='undefined'?Party73Sync.attach(()=>backupReady&&linked()&&!document.hidden,
   q=>available()?background(q):Promise.reject(Error('busy'))):null;
 const reports=typeof HouseReports==='function'?HouseReports({online:available,packs:()=>packs,canAsk,
   exchange:background,done:()=>local?.kick()}):null;
 const local=typeof HouseOffline==='function'?HouseOffline({
   online:available,connected:linked,notify:()=>{listener();diagnostics?.refresh?.()},exchange:background,afterSync:()=>reports?.kick()
 }):null;
 async function background(q){
     interruptDiagnostic();
     if(flight||!linked())throw Error();
     const promise=exchange(q),job=flight;
     if(job)job.background=true;
     try{
       const reply=await promise;
       if(reply.status==='denied'){update('denied');throw Error()}
       return reply;
     }catch(e){
       if(!job?.preempted&&!document.hidden&&linked())failed();
       throw e;
     }finally{if(linked())schedule(45000)}
 }
 function status(play){
   const note=play&&local?local.label(play):local?.status();
   const label=local?.ready&&phase==='offline'?
     (local.needsCopy?.()?'Desktop unreachable · retrying over ZeroTier':'Offline'):text[phase];
   return note?label+' · '+note:label;
 }
 function foreground(){
   clearTimeout(timer);
   if(flight?.probe||flight?.background||flight?.diagnostic){flight.preempted=true;flight.cancel()}
 }
 function playable(id){return !!local&&(!!local.local(id)||!!id&&linked())}
 function canAsk(id){return linked()&&capable&&(!local||local.dm(id))}
 
 function linked(){return phase==='online'}
 function update(value){
   phase=value;diagnostics?.refresh?.();
   if(value==='denied'||value==='paused'||value==='offline')local?.suspend();
   listener();
 }
 function schedule(ms){
   clearTimeout(timer);
   if(!document.hidden&&phase!=='paused'&&phase!=='denied')timer=setTimeout(probe,ms);
 }
 function exchange(request,signal){
   return new Promise((resolve,reject)=>{
     if(flight||signal?.aborted||document.hidden){reject(Error());return}
     const span=request.op==='performance'?0:globalThis.AppTrace?.begin(68,request.op==='hello'?11:44);
     const id=DMLink.token().slice(0,32);
     const cancel=()=>{
       if(flight?.id!==id)return;
       try{bridge.cancel()}catch{}
       finish('');
     };
     const timeout=setTimeout(cancel,request.op==='hello'?11000:request.op==='performance'?8000:57000);
     function finish(raw){
       if(flight?.id!==id)return;
       clearTimeout(timeout);signal?.removeEventListener('abort',cancel);flight=null;
       try{
         const data=JSON.parse(raw);
         if(data.id!==id||signal?.aborted)throw Error();
         globalThis.AppTrace?.end(span,1,62);
         resolve(data);
       }catch{
         // A failed background probe is normal offline, not a gameplay incident.
         globalThis.AppTrace?.end(span,signal?.aborted?3:request.op==='hello'?7:2,33);
         reject(Error('Interrupted'))
       }
     }
     flight={id,cancel,finish,probe:request.op==='hello',diagnostic:request.op==='performance'};
     signal?.addEventListener('abort',cancel,{once:true});
     try{if(!bridge.send(id,JSON.stringify(request)))finish('')}catch{finish('')}
   });
 }
 window.andndZeroReply=(id,raw)=>{if(flight?.id===id)flight.finish(raw)};
 function failed(){
   if(phase==='paused')return;
   update('offline');
   schedule(Math.min(30000,1500*2**Math.min(failures++,5)));
 }
 async function probe(){
   clearTimeout(timer);
   if(document.hidden||phase==='paused'||phase==='denied')return;
   if(flight){schedule(1500);return}
   // The bundled script first runs before Android reports onPageFinished.
   if(!bridge.ready()){schedule(400);return}
   try{
     const reply=await exchange({op:'hello',version:44,...(diagnostics?{performance:1,perfSchema:2}:{}),...(backup?{expeditionBackup:1,expeditionRead:1}:{}),...(local?{sync:2,snapshot:1}:{}),ruleEffects:1,routine:1,rolls:1,dm:48,magic:1,orbit:1,floor:1,stride:1,magicMap:1,magicBattle:1,packs:1,reasoning:1});
     if(reply.status==='denied'){update('denied');pending=null;return}
     if(reply.status!=='ready')throw Error();
     performanceSchema=reply.performance===1?(reply.perfSchema===2?2:1):0;
     backupReady=reply.expeditionBackup===1;backupRead=backupReady&&reply.expeditionRead===1;
     routine=reply.routine===1;
     rolls=reply.rolls===1;
     magic=reply.magic===1;
     orbit=reply.orbit===1;
     floor=orbit&&reply.floor===1;
     stride=floor&&reply.stride===1;
     magicMap=magic&&floor&&reply.magicMap===1;
     magicBattle=magicMap&&reply.magicBattle===1;
     packs=reply.packs===1;
     reasoning=reply.dm===48&&reply.reasoning===1;
     rules=reply.rules===1;
     ruleEffects=rules&&reply.ruleEffects===1;
     rulesUnavailable=reply.rules===0;
     const reconnect=!linked();
     capable=reply.dm===48;plan=reply.plan;failures=0;
     local?.refresh(reply.sync===2?reply.manifest:null,reply.batch===1,reconnect,reply.snapshot===1);
     update('online');schedule(45000);
     reports?.kick();backup?.kick();
     diagnostics?.connected(performanceSchema);
     const next=pending;pending=null;
     if(next)next();
   }catch{if(!flight)failed()}
 }
 async function content(q){
   if(!linked()||!packs||!['content-index','content-read','content-status','content-receipt'].includes(q?.op))throw Error('offline');
   foreground();
   try{
     const reply=await exchange(q);
     if(reply.status==='denied')update('denied');
     if(reply.status!=='content'||!reply.content)throw Error('offline');
     return reply.content;
   }finally{schedule(linked()?45000:1500);local?.kick()}
 }
 function refresh(){
   if(phase==='paused'||phase==='denied'||document.hidden||flight)return;
   schedule(30);
 }
 function show({review}){
   pending=review;
   if(linked()){pending=null;review();return}
   failures=0;update('connecting');probe();
 }
 function close(){
   // Leaving a screen drops its pending navigation, never the enrollment.
   pending=null;return false;
 }
 function disconnect(){
   close();clearTimeout(timer);update('paused');flight?.cancel();
 }
 async function play(request,signal,longWait,onResumeStage){
   if(!local)throw Error('LOCAL_SAVE');
   return local.route(request,signal,()=>host(request,signal,longWait),onResumeStage);
 }
 async function host(request,signal,longWait){
   foreground();
   const slow=setTimeout(longWait,3000);
   try{
     const {stride:short,magicMap:ignored,magicBattle:ignoredBattle,routine:unused,rolls:unusedRolls,rollOperation,...command}=request;
     if(routine&&linked())command.routine=1;
     if(rolls&&linked()){
       command.rolls=1;
       if(command.op==='resume'&&rollOperation)command.rollOperation=rollOperation;
     }
     const reply=await exchange({...command,...(magic?{magic:1}:{}),...(orbit?{orbit:1}:{}),
       ...(floor?{floor:1}:{}),...(magicMap?{magicMap:1}:{}),...(magicBattle?{magicBattle:1}:{}),...(stride&&short===1?{stride:1}:{})},signal);
     if(reply.status==='denied'){update('denied');throw Error('CAMPAIGN_UNAVAILABLE')}
     update('online');schedule(45000);
     if(reply.status!=='ok'||!reply.view)throw Error('CAMPAIGN_UNAVAILABLE');
     return reply.view;
   }catch(e){
     if(e.message!=='CAMPAIGN_UNAVAILABLE'&&phase!=='paused'){
       if(signal.aborted)schedule(1000);else failed();
     }
     throw e;
   }finally{clearTimeout(slow)}
 }
 // An interrupted send can only be recovered by a separate status read.
 async function ask(request,signal){
   reports?.before(request);
   if(!canAsk(request?.play)||!['dm-review','dm-send','dm-status','dm-cancel'].includes(request?.op)||
      phase==='paused'||phase==='denied')throw Error();
   foreground();
   try{
     const reply=await exchange(request,signal);
     if(reply.status==='denied'){update('denied');throw Error()}
     update('online');
     if(reply.status==='unavailable'){capable=false;return {state:'unavailable',used:request.op!=='dm-review'}}
     if(reply.status!=='dm'||typeof reply.dm?.state!=='string'||typeof reply.dm.used!=='boolean')throw Error();
     if(['signed-out','sign-in-required'].includes(reply.dm.state)||
        (!reply.dm.used&&['limit','unavailable'].includes(reply.dm.state)))plan=reply.dm.state;
     else if(reply.dm.state==='reviewed')plan='ready';
     reports?.after(request,reply.dm);
     return reply.dm;
   }finally{schedule(phase==='online'?45000:1500);local?.kick()}
 }
 document.addEventListener('visibilitychange',()=>{
   if(document.hidden){clearTimeout(timer);flight?.cancel()}
   else refresh();
 });
 window.addEventListener('online',refresh);
 window.addEventListener('offline',()=>{
   if(phase==='paused'||phase==='denied')return;
   flight?.cancel();failed();
 });
 window.addEventListener('pagehide',()=>{clearTimeout(timer);flight?.cancel()});
 async function readBackup(key,branch){
   if(!backupRead||!available())throw Error('Backup unavailable');
   return LegacyRecovery.readBackup(key,branch,q=>backupRead&&available()?background(q):Promise.reject(Error('Interrupted')));
 }
 return {readBackup,available:true,linked,playable,canAsk,local,show,play,ask,content,get packs(){return packs&&linked()},get routine(){return !!local?.ready||routine&&linked()},get rolls(){return !!local?.ready||rolls&&linked()},get reasoning(){return reasoning&&linked()},get ruleEffects(){return !!local?.ready||ruleEffects&&linked()},get rules(){return !!local?.ready||rules&&linked()},get rulesUnavailable(){return rulesUnavailable&&linked()},get dm(){return capable},get plan(){return plan},close,disconnect,recovery:()=>null,status,refresh,
   watch(fn){listener=fn},get phase(){return phase}};
}
