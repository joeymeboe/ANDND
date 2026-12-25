'use strict';
const el=id=>document.getElementById(id);
const hud=el('hud'),modal=el('modal'),canvas=el('world'),maraBtn=el('mara'),goalTag=el('goal');
const cam=new Lens(),hero={x:-.8,y:-1,yaw:2.55,phase:0,stride:0},mara={...bakerSpot,yaw:-.58};
let world,paused='',keys=new Set();
let boardPivot=null;
let pointers=new Map(),afterWalk=null,noticeId=0,last=0,dirty=true,saveAt=0,story=0,legacyMode;
const game={hero,mara,ally:null,steps:[],battle:null,wolf:null};
const waitingAlly=()=>game.ally?.waiting?game.ally:null;
const storeKey='briarwick.demo.1';
let prefs={street:{angle:-.17,pitch:.63,zoom:1},board:{angle:0,pitch:Math.PI/2,zoom:1}};
const lensKey=()=>cam.board?'board':'street';
function toast(msg,ms=2700){
 clearTimeout(noticeId);el('toast').hidden=!msg;
 if(!msg)return;
 el('toast').textContent=msg;
 noticeId=setTimeout(()=>el('toast').hidden=true,ms);
}
function load(){
 try{
   const data=JSON.parse(localStorage.getItem(storeKey)); if(!data)return;
   legacyMode=data.mode;
   if([0,1,2,3].includes(data.story))story=data.story;
   if(data.player&&Number.isFinite(data.player.x)&&Number.isFinite(data.player.y))
     Object.assign(hero,avoidNPC(insideLane(data.player.x,data.player.y),mara),{yaw:data.player.yaw||0});
   for(const key of ['street','board']){
     const v=data.prefs?.[key];
     if(v&&[v.angle,v.pitch,v.zoom].every(Number.isFinite))prefs[key]=v;
   }
 }catch{}
}

function refit(){
 cam.fit(innerWidth,innerHeight);dirty=true;
}
function size(){
 const dpr=Math.min(devicePixelRatio||1,2,Math.sqrt(1460000/(innerWidth*innerHeight)));
 canvas.width=Math.round(innerWidth*dpr);canvas.height=Math.round(innerHeight*dpr);
 refit();cancelInput();
 if(game.battle)fitBoard();
}
function fitBoard(){
 if(!cam.board)return;
 const rect=document.querySelector('.plan')?.getBoundingClientRect();
 if(!rect||rect.width<1)return;
 // Reserve the plan panel. Keep the whole route visible at the default zoom.
 const tall=innerWidth<innerHeight, W=tall?innerWidth:rect.left-70, H=tall?rect.top-88:innerHeight;
 cam.ox=tall?innerWidth*.5:75+W*.5;cam.oy=tall?88+H*.5:H*.5;
 // Measure the rotated hull, including the corners, before picking the default scale.
 let mx=3.36,my=3.38;
 for(const c of game.battle.cells){
   mx=Math.max(mx,Math.abs(c.x*cam.c+c.y*cam.s)+.56);
   my=Math.max(my,Math.abs(-c.x*cam.s+c.y*cam.c)*cam.a+.58);
 }
 cam.scale=cam.zoom*Math.max(14,Math.min((W-8)/(mx*2),(H-14)/(my*2)));
}
function frameCamera(){
 refit();if(cam.board)fitBoard();saveAt=performance.now()+420;
}
function resetCamera(){
 boardPivot=null;
 Object.assign(cam,{x:0,y:0,angle:0,pitch:Math.PI/2,zoom:1});
 frameCamera();
}
function stopMoving(){
 afterWalk=null;game.steps=[];hero.stride=0;
}
function cancelInput(){
 keys.clear();pointers.clear();
}
function closePanel(){
 paused='';hud.inert=false;modal.hidden=true;modal.className='';modal.replaceChildren();hud.hidden=false;el('markers').hidden=false;cancelInput();dirty=true;fitBoard();
}
const button=(id,text,kind='sub',ico='')=>'<button class="'+kind+'" id="'+id+'" data-action="'+id+'">'+(ico?icon(ico):'')+text+'</button>';
const roundBtn=(id,n,title)=>'<button id="'+id+'" class="round" aria-label="'+title+'" title="'+title+'" data-action="'+id+'">'+icon(n)+'</button>';
const pic=n=>'<img class="portrait" alt="" src="'+IMAGES[n]+'">';

function panel(id,title,eyebrow,html){
 paused=id;cancelInput();toast('');hud.hidden=true;el('markers').hidden=true;
 modal.className='';modal.hidden=false;
 modal.innerHTML='<section class="window '+id+'" role="dialog" aria-label="'+title+'"><div class="intro"><div><div class="kicker">'+eyebrow+'</div><h2>'+title+'</h2></div>'+roundBtn('close','close','Return')+'</div>'+html+'</section>';
}



// Use the same facade transform and doorway offset as art/street.py.
function doorPoint(offset=0){
 const [x,y,yaw,width]=laneHouses['house-bakery'],u=offset-width*.223;
 return {x:x+Math.cos(yaw)*u+.19*Math.sin(yaw),y:y+Math.sin(yaw)*u-.19*Math.cos(yaw)};
}




