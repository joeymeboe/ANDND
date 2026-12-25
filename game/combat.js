// Quest board presentation. The rules commit the outcome before playback.
const Combat=(()=>{
 function phase(d,kind,duration,note,next,view={}){
   d.phase={kind,duration,note,next,elapsed:0,progress:0,...view};updatePlan();
 }
 function pop(d,who,text){
   d.pop={who,text,age:0};el('feedback').textContent=text;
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
   }else if(p.kind==='strike'){
     const reach=.32*Math.sin(Math.PI*p.progress);
     hero.x=b.current.x+(b.wolf.x-b.current.x)*reach;
     hero.y=b.current.y+(b.wolf.y-b.current.y)*reach;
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
 return {tick,markers,phase,pop};
})();
