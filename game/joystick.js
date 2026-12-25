// Only continuous street movement uses a joystick. Grids are tap-only.
const Joystick=(()=>{
 'use strict';
 const pad=document.createElement('div');
 pad.id='joystick';
 pad.setAttribute('role','group');
 pad.setAttribute('aria-label','Movement joystick. Drag to walk.');
 pad.hidden=true;
 const knob=document.createElement('i');
 pad.append(knob);
 document.body.append(pad);
 let owner=null,context='',dx=0,dy=0,centerX,centerY,range;
 const enabled=()=>legacyMode==='stick';
 const label=()=>enabled()?'Joystick · On':'Joystick · Off';
 function release(){
   const pointer=owner;
   owner=null;dx=dy=0;
   pad.classList.remove('held');knob.style.transform='';
   if(pointer!==null&&pad.hasPointerCapture(pointer))pad.releasePointerCapture(pointer);
 }
 function toggle(){
   release();
   legacyMode=enabled()?'tap':'stick';
   save();
 }
 function input(e){
   if(e.pointerId!==owner)return;
   const x=e.clientX-centerX,y=e.clientY-centerY,length=Math.hypot(x,y);
   const gain=clamp((length/range-.17)/.83,0,1)/Math.max(length,.01);
   dx=x*gain;dy=y*gain;
   const extent=Math.min(1,range/Math.max(1,length));
   knob.style.transform='translate('+(x*extent)+'px,'+(y*extent)+'px)';
 }
 function screen(){
   return '';
 }
 pad.addEventListener('pointerdown',e=>{
   if(owner!==null||!context||context!==screen()||e.button!==0)return;
   e.preventDefault();e.stopPropagation();
   const rect=pad.getBoundingClientRect();
   centerX=rect.left+rect.width/2;centerY=rect.top+rect.height/2;range=rect.width*.295;
   owner=e.pointerId;pad.setPointerCapture(owner);pad.classList.add('held');
   input(e);
 });
 pad.addEventListener('pointermove',input);
 for(const k of ['pointerup','pointercancel','lostpointercapture'])pad.addEventListener(k,e=>{
   if(e.pointerId!==owner)return;
   release();
 });
 pad.addEventListener('contextmenu',e=>e.preventDefault());
 window.addEventListener('blur',release);
 document.addEventListener('visibilitychange',release);
 window.addEventListener('resize',release);
 function frame(){
   const here=screen();
   if(context===here)return;
   release();context=here;pad.hidden=!here;
 }
 return {frame,label,toggle,release,get enabled(){return enabled()},
   get x(){return context==='lane'?dx:0},get y(){return context==='lane'?dy:0}};
})();
