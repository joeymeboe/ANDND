'use strict';
// Restricted desktop host. Only a projected frame crosses into the panel.
// Keep both closures, the authenticated reader and all receipts on this side.
const {open:compare}=require('./room-crossing38.cjs');
const {load}=require('./production-source/intro-next-handoff.cjs');
const {Area}=require('./game-runtime.cjs');
const {check,fields,digest,integer}=require('./rules-expansion/record.cjs');
const tag=v=>digest(Area.canonical(v));
const unavailable=()=>new Error('Room review unavailable.');

function open(role,latest,publish){
 try{
   check(role==='editor'&&typeof latest==='function'&&typeof publish==='function');
   const owner=load();
   let active=null,epoch=0,revision=0,editor;
   // Load the independently retained checkpoint before drawing and again
   // on selection. A different authority with an identical frame is stale.
   function read(){
     const now=active;
     check(now);
     const {scope,sample,named}=structuredClone(latest());
     fields(scope,['anchor','order','checkpoint']);
     check(typeof named==='boolean'&&typeof scope.anchor==='string'&&/^[0-9a-f]{64}$/.test(scope.anchor));
     const h=sample.current;
     check(now===active&&scope.order===h.order&&tag(scope.checkpoint)===tag(h.checkpoint));
     const key=tag([scope,named,sample.viewRevision]);
     check(now.key===null||now.key===key);
     Object.assign(now,{key,scope,named,current:h});
     check(integer(sample.viewRevision,0,Number.MAX_SAFE_INTEGER));
     sample.viewRevision+=revision;
     return sample;
   }
   function discard(){
     const old=active;
     active=null;epoch++;revision++;
     editor?.discard();
     old?.signal.abort();
   }
   editor=compare(role,read);
   async function capture(){
     discard();
     const now=active={key:null,signal:new AbortController()},sequence=epoch;
     try{
       if(!editor)editor=compare(role,read);
       const {frame,ticket,paused}=await editor.capture();
       if(sequence!==epoch)return null;
       check(!paused&&frame&&ticket);
       const close=()=>{if(now===active)discard()};
       function dispatch(ordinal){
         if(now!==active||now.busy)return false;
         now.busy=true;
         let selected=false,committed=false;
         try{
           const result=editor.activate(ticket,ordinal);
           selected=true;
           const {current:h,named,scope}=now;
           const mode=named?'review-named':'review-approach';
           const {proof,next}=owner.visit(h.order*41+h.cursor,
             {play:h.slot.play,position:h.position},h.action,mode);
           const leg=h.cursor+1;
           check(tag(next.play)===result.play&&tag(next.position)===result.position);
           check(now===active&&result.expected.cursor===leg);
           // Consume before calling the writer, including on a lost reply.
           // Publication is a synchronous, host-local compare-and-swap.
           close();
           check(epoch===sequence+1);
           committed=publish({...scope,expected:result.expected,previous:result.previous,
             movement:tag(proof),entry:tag({play:next.play,proof,leg})})===true;
           return committed;
         }catch{return false}
         finally{
           close();
           // A comparison is spent even if publication failed. Re-read
           // the durable authority on a new capture after an uncertain write.
           if(selected&&!committed&&epoch===sequence+1)editor=null;
         }
       }
       return {frame,dispatch,discard:close,signal:now.signal.signal};
     }catch{if(now===active)discard();return null}
   }
   async function present(surface){
     const panel=await capture();
     if(!panel||panel.signal.aborted)return false;
     try{
       const cancelled=new Promise(resolve=>panel.signal.addEventListener('abort',()=>resolve(null),{once:true}));
       const choice=await Promise.race([surface(panel.frame,panel.signal),cancelled]);
       return integer(choice,0,panel.frame.portals.length-1)&&panel.dispatch(choice);
     }catch{return false}
     finally{panel.discard()}
   }
   return Object.freeze({present,discard});
 }catch{throw unavailable()}
}

// Run this function in a restricted, offline panel. It resolves once, with
// a single ordinal or null. The host pairs that result with the exact
// closure from capture(), never with whichever panel happens to be current.
function show(host,frame,mount,signal){
 return new Promise(resolve=>{
   let panel=null,done=false;
   const marker=document.createComment('room');
   const observer=new MutationObserver(()=>{
     if(!host.isConnected||!host.contains(panel?.board??marker))cancel();
   });
   function finish(value){
     if(done)return false;
     done=true;
     observer.disconnect();
     for(const name of ['blur','pagehide','resize'])window.removeEventListener(name,cancel);
     document.removeEventListener('visibilitychange',hidden);
     host.removeEventListener('pointercancel',cancel,true);
     signal?.removeEventListener('abort',cancel);
     marker.remove();
     panel?.dispose();
     resolve(value);
     return true;
   }
   function cancel(){finish(null)}
   function hidden(){if(document.hidden)cancel()}
   if(signal?.aborted||document.hidden||!host.isConnected)return cancel();
   host.replaceChildren(marker);
   observer.observe(document.documentElement,{childList:true,subtree:true});
   for(const name of ['blur','pagehide','resize'])window.addEventListener(name,cancel);
   document.addEventListener('visibilitychange',hidden);
   host.addEventListener('pointercancel',cancel,true);
   signal?.addEventListener('abort',cancel,{once:true});
   async function draw(){
     const views=await Promise.all(frame.views.map(async v=>{
       if(!v.image.startsWith('data:image/png;base64,'))throw new Error();
       const image=new Image();
       image.src=v.image;
       await image.decode();
       return {...v,image};
     }));
     if(done||document.hidden||!host.isConnected||!host.contains(marker))return cancel();
     panel=mount(host,{...frame,views},finish,{onViewChange:cancel});
     panel.stop.addEventListener('click',cancel,{once:true});
   }
   draw().catch(cancel);
 });
}
module.exports={open,show};
