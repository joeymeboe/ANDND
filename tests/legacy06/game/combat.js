// Sparring is separate from Mara's story. One action and four steps per turn.
// Running sequences advance from the game clock so pause, editing and sleep
// freeze enemy movement, hit feedback and responses together.
const Combat=(()=>{
 const moves=4, wolfMax=14, heroMax=18;
 function distance(a,b){
   const q=a.q-b.q,r=a.r-b.r;return Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r));
 }
 function setup(b){
   for(const cell of b.cells)cell.block=false;
   b.goal=null;b.wolf=b.cellAt(0,1);b.wolf.block=true;
   b.budget=moves;
   b.duel={hp:heroMax,foe:wolfMax,action:true,guard:false,phase:null,enemy:false,pop:null};
 }
 function status(){
   return '<div class="order duelOrder">'+pic('hero')+'<div><span class="kicker">Hero</span><br><span id="health"></span><i></i></div></div>';
 }
 function commands(){
   const skill=(id,key,name,details)=>button(id,icon(key)+'<b>'+name+'</b><small>'+details+'</small>','skill');
   return '<div class="abilities">'+skill('spark','bolt','Spark','4 dmg · 3 hex')+skill('pulse','pulse','Pulse','7 dmg · 1 hex')+skill('guard','shield','Guard','Block + riposte')+'</div>';
 }
 function sync(b){
   const d=b.duel,active=!!d.phase,walking=game.steps.length>0;
   const range=distance(b.current,b.wolf),preview=b.route.length>0;
   const current=el('health');
   current.innerHTML=icon('heart')+d.hp+' / '+heroMax;
   current.nextElementSibling.style.setProperty('--hp',(d.hp/heroMax)*100+'%');
   el('round').textContent=(d.enemy?'Wolf':'Turn '+b.turn);
   const badge=el('enemy');
   badge.innerHTML='<span>Wolf</span> '+d.foe+' / '+wolfMax+'<i></i>';
   badge.style.setProperty('--hp',d.foe/wolfMax*100+'%');
   const showSkills=!preview&&!walking;
   hud.querySelector('.planActions').hidden=showSkills;
   hud.querySelector('.abilities').hidden=!showSkills;
   const used=!d.action||active||walking;
   el('spark').disabled=used||range>3;el('pulse').disabled=used||range>1;el('guard').disabled=used;
   el('turn').disabled=active||walking;
   el('turn').classList.toggle('ready',(!d.action||!b.budget)&&!active&&!walking);
   el('cost').textContent=walking?'Moving…':preview?b.route.length+' planned · '+(b.budget-b.route.length)+' left':d.enemy?'Wolf’s turn':b.budget+' steps · '+(d.action?'1 action':'0 actions');
   let note=el('guide');
   if(walking||preview)return;
   if(active)note.textContent=d.phase.note;
   else if(!d.action)note.textContent=d.guard?'Guard up. End Turn to counter.':b.budget?'Move or end your turn.':'End Turn to act again.';
   else note.textContent=range>3?'Move closer or guard.':range===1?'Wolf next to you. Choose an action.':'Wolf in range. Cast Spark or move.';
 }
 function phase(d,kind,duration,note,next,view={}){
   d.phase={kind,duration,note,next,elapsed:0,progress:0,...view};updatePlan();
 }
 function pop(d,who,text){
   d.pop={who,text,age:0};el('feedback').textContent=text;
 }
 function finish(b,won){
   const count=b.turn, hp=b.duel.hp;
   endBattle(false);
   const outcome=won?'The wolf retreats':'You yield';
   panel('result',outcome,'Combat demo','<p>'+count+(count===1?' turn':' turns')+' · '+hp+' / '+heroMax+' health left</p><p>Your quest and street position are unchanged.</p>'+button('again','Fight again','gilt','combat')+button('return','Return to Bell Lane','sub','back'));
 }
 function recover(b){
   const d=b.duel;d.phase=null;d.enemy=false;d.action=true;d.guard=false;b.turn++;b.budget=moves;
   updatePlan();
 }
 function resolve(b){
   const d=b.duel;
   if(!d.foe||!d.hp){
     phase(d,'finish',.72,d.foe?'The wolf wins.':'The wolf backs away.',()=>finish(b,!d.foe));return;
   }
   if(d.enemy){phase(d,'rest',.48,d.guard?'Guard held.':'The wolf falls back.',()=>recover(b));return}
   d.phase=null;updatePlan();
 }
 function enemy(b){
   const d=b.duel;d.enemy=true;
   b.route.length=0;b.pins.length=0;b.locked=0;
   const from=b.wolf;
   from.block=false;
   const path=b.find(from,b.current)||[];
   from.block=true;
   const steps=path.slice(0,Math.min(2,Math.max(0,path.length-1)));
   function advance(){
     if(!steps.length){
       if(distance(b.current,b.wolf)!==1){phase(d,'rest',.55,'The wolf closes in.',()=>recover(b));return}
       phase(d,'bite',.56,'The wolf lunges!',()=>{
         if(d.guard){
           d.foe=Math.max(0,d.foe-3);pop(d,'wolf','−3 counter');
         }else{
           d.hp=Math.max(0,d.hp-5);pop(d,'hero','−5');
         }
         resolve(b);
       });return;
     }
     const next=steps.shift();
     phase(d,'step',.33,'The wolf advances.',()=>{
       b.wolf.block=false;b.wolf=next;next.block=true;
       Object.assign(game.wolf,{x:next.x,y:next.y});advance();
     });
     Object.assign(d.phase,{from:b.wolf,to:next});
   }
   phase(d,'start',.32,'Wolf’s turn',advance);
 }
 function handle(id,b){
   if(id==='combat'||id==='fight'||id==='again'){closePanel();beginBattle(true);return true}
   if(!b?.duel||!['spark','pulse','guard','turn'].includes(id))return false;
   const d=b.duel;
   if(d.phase||game.steps.length)return true;
   if(id==='turn'){enemy(b);return true}
   if(!d.action||b.route.length)return true;
   if(id!=='guard'&&distance(b.current,b.wolf)>(id==='spark'?3:1))return true;
   d.action=false;
   hero.yaw=Math.atan2(game.wolf.x-hero.x,hero.y-game.wolf.y);
   if(id==='guard'){
     d.guard=true;pop(d,'hero','Guard');
     phase(d,'guard',.36,'Raising a ward…',()=>resolve(b));return true;
   }
   const hits=id==='spark'?4:7;
   phase(d,id,.48,id==='spark'?'Casting Spark…':'Casting Pulse…',()=>{
     d.foe=Math.max(0,d.foe-hits);pop(d,'wolf','−'+hits);resolve(b);
   });return true;
 }
 function tick(b,dt){
   const d=b.duel,p=d.phase;
   if(d.pop){d.pop.age+=dt;if(d.pop.age>.9)d.pop=null}
   if(!p)return;
   p.elapsed+=dt;p.progress=Math.min(1,p.elapsed/p.duration);
   if(p.kind==='walk'){
     const dx=p.to.x-p.from.x,dy=p.to.y-p.from.y;
     hero.x=p.from.x+dx*p.progress;hero.y=p.from.y+dy*p.progress;
     hero.yaw=Math.atan2(dx,-dy);hero.phase+=dt*17;hero.stride=1;
   }else if(p.kind==='step'){
     const t=p.progress;
     for(let key of ['x','y'])game.wolf[key]=p.from[key]+(p.to[key]-p.from[key])*t;
     game.wolf.phase+=dt*16;game.wolf.stride=1;
   }else if(p.kind==='bite'){
     const amp=.38*Math.sin(Math.PI*p.progress);
     game.wolf.x=b.wolf.x+(hero.x-b.wolf.x)*amp;game.wolf.y=b.wolf.y+(hero.y-b.wolf.y)*amp;
   }
   if(p.progress>=1){game.wolf.stride=0;p.next()}
 }
 function markers(b){
   const bar=el('enemy'),wolf=game.wolf;
   const pos=cam.xy(wolf,1.26),foot=cam.xy(wolf),target=cam.xy(hero,.8);
   const gap=cam.scale*.83*cam.a+6;
   // If the orbit puts the hero directly above the wolf, move its label clear.
   const above=pos.y-gap-32,below=foot.y+gap;
   const overlapsHero=Math.abs(target.x-pos.x)<cam.scale*.46+43 &&
     Math.abs(target.y-above-16)<cam.scale*.51+19;
   const low=innerWidth<innerHeight?cam.oy*2-88:innerHeight;
   const flip=(above<5||overlapsHero)&&below+34<low;
   const x=clamp(pos.x,47,innerWidth-47),y=Math.max(5,flip?below:above);
   bar.style.transform='translate('+Math.round(x)+'px,'+Math.round(y)+'px) translateX(-50%)';
   const f=b.duel.pop,fb=el('feedback');
   fb.hidden=!f;
   if(f){
     const at=cam.xy(f.who==='wolf'?wolf:hero,1.05);
     fb.style.transform='translate('+Math.round(at.x)+'px,'+Math.round(at.y-f.age*28)+'px) translate(-50%,-50%)';
     fb.style.opacity=Math.min(1,4*(.9-f.age));
   }
 }
 return {setup,status,commands,sync,handle,tick,markers,moves,distance,phase,pop};
})();
