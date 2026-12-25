// Local review panel. Input is the projection of the visible room and opaque
// control indices only. Navigation and permission checks stay with the host.
'use strict';
function mount(host,frame,dispatch,options={}){
 host.replaceChildren();
 host.style.cssText='height:100dvh;width:100vw;display:grid;grid-template-rows:1fr 106px 56px;background:#152732;color:#fff;overflow:hidden;';
 const box=document.createElement('div'),board=document.createElement('canvas'),buttons=document.createElement('div'),footer=document.createElement('div');
 const stop=document.createElement('button');
 box.style.cssText='min-height:0;display:grid;align-items:center;';
 board.width=frame.width;board.height=frame.height;
 board.style.cssText='width:100%;height:auto;touch-action:none;display:block';
 board.setAttribute('aria-label','Room');
 buttons.style.cssText='display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:49px;gap:4px;padding:1px 5px';
 footer.style.cssText='height:56px;display:grid;place-items:center';
 stop.textContent='Stop';stop.style.cssText='width:112px;height:46px;';
 box.append(board);footer.append(stop);host.append(box,buttons,footer);
 const pen=board.getContext('2d',{alpha:false});
 let angle=0,actors=structuredClone(frame.actors),pending=null,timer=null,serial=0,done=false,staged=null;
 let down=null,disposed=false;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const live=()=>!disposed&&host.isConnected&&box.parentElement===host&&!document.hidden;
 const view=()=>frame.views[angle],point=id=>view().points[id];
 function token(p,color,size,border){
   pen.beginPath();pen.arc(p[0],p[1],size,0,Math.PI*2);pen.fillStyle=color;pen.fill();pen.strokeStyle=border;pen.lineWidth=1.5;pen.stroke();
 }
 function draw(){
   pen.drawImage(view().image,0,0);
   for(const [index,obj] of frame.portals.entries()){
     const p=point(obj.point);
     token(p,obj.available?'#68dfc2':'#958d87',8,'#112732');
     pen.font='bold 11px sans-serif';pen.fillStyle='#0c2130';pen.textAlign='center';pen.fillText(index+1,p[0],p[1]+4);
   }
   if(pending){
     pen.beginPath();pen.strokeStyle='#c8ded6';pen.lineWidth=2;
     for(const item of pending.steps.slice(pending.index))pen.lineTo(...point(item.point));
     pen.stroke();
   }
   for(const [i,id] of actors.entries())if(id!==null)token(point(id),i?'#eab577':'#6d58ba',6,'white');
   stop.style.visibility=pending?'visible':'hidden';
   stop.disabled=!pending;
 }
 function reset(){
   if(timer!==null)cancelAnimationFrame(timer);
   down=null;serial++;timer=null;pending=null;staged=null;actors=structuredClone(frame.actors);
   if(!disposed)draw();
 }
 function schedule(id,cross){
   const option=frame.portals[id];
   if(!live()||done||pending||!option?.available)return;
   // Every projected route starts at the retained position. A staged
   // approach to a different opening cannot supply a new route origin.
   if(staged!==null&&staged!==option.at){actors=structuredClone(frame.actors);staged=null}
   const token=++serial;
   pending={id,cross,index:0,steps:staged!==null&&staged===option.at?[]:option.steps};
   const advance=()=>{
     if(!pending||token!==serial)return;
     if(!live()){reset();return}
     if(down){timer=requestAnimationFrame(advance);return}
     if(pending.index<pending.steps.length){
       // Preserve the same entry, outcome, and Stop window without moving
       // the tokens through intermediate poses under reduced motion.
       do{
         const step=pending.steps[pending.index++];actors[step.actor]=step.point;
       }while(reduced.matches&&pending.index<pending.steps.length);
       draw();timer=requestAnimationFrame(advance);return;
     }
     pending=null;timer=null;
     if(cross){
       done=true;
       try{if(dispatch(id)!==true){done=false;reset();return}}
       catch{done=false;reset();return}
     }else staged=option.at;
     draw();
   };
   draw();timer=requestAnimationFrame(advance);
 }
 function activate(id){schedule(id,true)}
 for(const [i,obj] of frame.portals.entries()){
   const el=document.createElement('button');el.textContent='Passage '+(i+1);el.disabled=!obj.available;
   el.style.cssText='min-width:44px;min-height:44px;line-height:1.2;font:14px system-ui;background:#214252;color:#e3ede7;border:1px solid #547080;border-radius:7px';
   el.onclick=()=>activate(i);buttons.append(el);
 }
 function locate(e){
   const b=board.getBoundingClientRect();
   return [(e.clientX-b.x)*board.width/b.width,(e.clientY-b.y)*board.height/b.height];
 }
 board.onpointerdown=e=>{
   if(!live()||done||!e.isPrimary||e.button!==0)return;
   down={start:locate(e),id:e.pointerId,busy:!!pending};board.setPointerCapture(e.pointerId);
 };
 board.onlostpointercapture=board.onpointercancel=e=>{if(down?.id===e.pointerId)reset()};
 board.onpointerup=e=>{
   if(!live()||done||down?.id!==e.pointerId)return;
   const {start:from,busy}=down,p=locate(e);down=null;
   if(Math.hypot(from[0]-p[0],from[1]-p[1])>10){
     if(pending)reset();
     const next=p[0]>from[0]?1:0;
     if(next!==angle){
       angle=next;draw();options.onViewChange?.();
     }
     return;
   }
   if(busy)return;
   const tests=[];
   for(const [id,o] of frame.portals.entries()){
     for(const [key,mode] of [[o.point,'portal'],[o.at,'approach']]){
       if(key===null||mode==='approach'&&!o.available)continue;
       const [x,y]=point(key);
       tests.push({id,mode,d:Math.hypot(p[0]-x,p[1]-y)});
     }
   }
   const best=tests.sort((a,b)=>a.d-b.d)[0];
   if(!best||best.d>17)return;
   if(best.mode==='portal')activate(best.id);
   else schedule(best.id,false);
 };
 stop.onclick=reset;
 const interrupt=()=>{if(!disposed&&!done)reset()};
 const background=()=>{if(document.hidden)interrupt()};
 document.addEventListener('visibilitychange',background);
 window.addEventListener('pagehide',interrupt);
 window.addEventListener('blur',interrupt);
 function dispose(){
   if(disposed)return;
   disposed=true;reset();
   document.removeEventListener('visibilitychange',background);
   window.removeEventListener('pagehide',interrupt);
   window.removeEventListener('blur',interrupt);
   for(const el of buttons.children)el.onclick=null;
   stop.onclick=board.onpointerdown=board.onpointerup=board.onpointercancel=board.onlostpointercapture=null;
   box.remove();buttons.remove();footer.remove();
 }
 draw();
 return {board,buttons,stop,reset,sample:()=>({busy:!!pending,actors:structuredClone(actors),angle,done,staged}),dispose};
}
module.exports={mount};
