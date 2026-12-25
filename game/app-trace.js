// Numeric app events, decoded by tools/diagnostics-coverage.cjs. An observed
// dispatch, a validated reply and a chance to paint are separate evidence.
;(()=>{
 'use strict';
 const d=globalThis.WalkDebug;
 if(!d)return;
 const screens={sessionHome:37,settings:38,lastResume:69,reportUploads:69,sessionContent:41,sessionNew:42,
   sessionHero:42,sessionAbilities:42,sessionReview:42,sessionBuildFile:42,sessionReplace:42,
   sessionGrowth:43,sessionGrowthReview:43,sessionAppearance:44,sessionPortrait:44,sessionRules:45,
   sessionEarlier:46,sessionSavedData:46,sessionCopies:47,sessionRetry:47,sessionWait:48,
   sessionPlay:49,sessionJournal:50,sessionCompanionSheet:52,sessionCompare:54,sessionArea:54,sessionRoller:55};
 const controls={areaBack:57,areaSettings:38,areaDistance:38,areaUpdate:39,areaDebug:69,areaResumeReport:69,
   'session-link':40,'session-relink':40,'session-unlink':40,'session-content':41,'session-new':42,
   'session-save-draft':78,'session-optional-rules':45,'session-earlier':46,'session-recover':47,
   'session-journal':50,'session-inventory':51,'session-companion-sheet':52,'session-game-log':56,
   'session-report':69,'session-home':37,'session-appearance':44};
 const startup='andnd.performance.launch.2';
 let current=0,launch=0,task=0,screenStage=0,misses=0,firstMiss=0,generation=0,display=0;
 const pending=new Map(),queued=new WeakMap();
 function reset(){
   generation++;current=launch=task=misses=display=0;
   for(const timer of pending.values())clearTimeout(timer);
   pending.clear();
   try{localStorage.removeItem(startup)}catch{}
 }
 function start(){
   if(!d.active||screenStage||launch)return;
   const id=launch=d.begin(32,0,44);
   // Defer the launch marker until after script evaluation. Process death
   // before this task or before WebView creation is not observable here.
   setTimeout(()=>{
     if(id!==launch)return;
     try{
       if(localStorage.getItem(startup)==='1'){d.event(70,id,7,36);d.incident()}
       localStorage.setItem(startup,'1');
     }catch{d.event(72,id,2,31)}
   },0);
 }
 function context(id){
   current=id;
   const batch=++task;
   setTimeout(()=>{if(batch===task)current=0},0);
 }
 function mark(stage,outcome=1,why=18,parent=current){
   if(!d.active)return 0;
   const id=d.event(stage,parent,outcome,why);
   if(outcome===2)d.incident();
   return id;
 }
 function begin(stage,why=44,parent=current){return d.begin(stage,parent,why)}
 function end(id,outcome=1,why=45){
   if(!id||!d.active)return;
   clearTimeout(pending.get(id));pending.delete(id);
   d.end(id,outcome,why);
   if(outcome===2)d.incident();
 }
 function defer(input){
   if(!d.active)return 0;
   const id=begin(76,23,mark(59,4,23));
   if(input)queued.set(input,id);
   pending.set(id,setTimeout(()=>{
     if(!pending.delete(id)||document.hidden)return;
     mark(76,4,53,id);d.incident();
   },1500));
   return id;
 }
 function settle(input,outcome,why){
   if(!input)return;
   const id=queued.get(input);
   if(id){queued.delete(input);end(id,outcome,why);if(outcome===1)context(id)}
 }
 function shown(stage,parent=current){
   if(!d.active)return;
   const id=mark(stage,stage===71?7:1,stage===71?51:19,parent);
   if(display)end(display,6,24);
   const frame=display=begin(36,19,id),token=generation;
   requestAnimationFrame(()=>requestAnimationFrame(()=>{
     if(token!==generation||frame!==display)return;
     display=0;
     end(frame,document.hidden?7:1,document.hidden?26:20);
     if(launch&&!document.hidden){
       end(launch,1,20);launch=0;
       setTimeout(()=>{try{localStorage.removeItem(startup)}catch{}},0);
     }
   }));
 }
 function applied(id){
   if(id&&d.active){end(id,1,62);context(id)}
 }
 function screen(name){
   screenStage=Object.hasOwn(screens,name)?screens[name]:name.startsWith('sessionDM')?53:71;
   shown(screenStage,current||d.resuming?.id||launch);
 }
 function control(id){
   if(!d.active)return;
   const stage=Object.hasOwn(controls,id)?controls[id]:id.startsWith('session-dm-')?53:
     id.startsWith('session-resume-')?48:id.startsWith('session-action-')?64:
     id.startsWith('area')?69:screenStage||71;
   context(mark(stage,stage===71?7:1,stage===71?51:18,mark(35,1,18)));
 }
 function click(e){
   if(!d.active||document.hidden||!e.isTrusted)return;
   const target=e.target;
   const el=target?.closest?.('button,select,input,textarea,summary,label,a,[role="button"],canvas');
   const id=mark(34,el?.disabled?5:el?1:7,el?.disabled?17:el?41:16,0);
   context(id);
   const delay=performance.now()-e.timeStamp;
   if(delay>=100)d.event(80,id,4,46,delay);
   if(el){
     misses=0;
     if(el.onclick)mark(35,7,59);
     return;
   }
   // No unhandled classification for canvas gestures or text controls.
   const t=performance.now();
   if(t-firstMiss>1200||!misses){firstMiss=t;misses=0}
   if(++misses>=3){misses=0;mark(34,7,37,id);d.incident()}
 }
 function host(code){
   if(!Number.isInteger(code)||code<1||code>14)return;
   mark(code<=4?83+code:82+code,code===14?2:code===5?7:1,code===14?30:code===1?56:35,0);
 }
 function report(){
   return d.manual()?'Issue report queued.':'No new report queued.';
 }
 globalThis.AppTrace=Object.freeze({start,reset,mark,begin,end,applied,defer,settle,shown,screen,control,host,report,
   back(){mark(57)},get current(){return current}});
 if(d.active)start();else reset();
 const listen=(type,fn)=>addEventListener(type,fn,{capture:true,passive:true});
 listen('click',click);
 listen('pointerup',e=>{
   if(d.active&&e.isTrusted&&!document.hidden&&e.target?.closest?.('canvas'))context(mark(75,1,42,0));
 });
 listen('pointercancel',()=>mark(75,3,40));
 listen('change',()=>mark(82,1,57));
 listen('resize',()=>mark(77,1,57));
 listen('error',()=>mark(74,2,38));
 listen('unhandledrejection',()=>mark(74,2,39));
 listen('webglcontextlost',()=>mark(61,2,54));
 listen('webglcontextrestored',()=>mark(61,1,55));
 listen('pagehide',()=>mark(33,1,28));
 listen('pageshow',()=>mark(33,1,29));
 document.addEventListener('visibilitychange',()=>{
   mark(33,1,document.hidden?26:27);
   if(document.hidden){current=misses=0;for(const id of pending.keys())end(id,7,26)}
 });
})();
