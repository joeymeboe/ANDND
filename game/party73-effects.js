// Optional projection of a committed, witnessed action. No commands,
// damage, resource payments or random rolls are issued from this layer.
const Party73Effects=(()=>{
 'use strict';
 const empty=Object.freeze({dispose(){}});
 const recipes=new Map(Object.entries({
   missile:'missile force',bolt:'ray fire',blast:'beam force',burst:'ray psychic',
   fireball:'burst fire',shatter:'burst thunder',hands:'heal radiant',heal:'heal radiant',
   brace:'ward earth',wind:'heal air',rage:'aura fire',
   'psi:thrust':'ray psychic','psi:blast':'beam psychic','psi:touch':'splash acid',
   'psi:grip':'beam shadow','psi:harvest':'ray shadow','psi:borrow':'aura air',
   'psi:twist':'ward psychic','psi:ice':'ward ice','psi:focus':'glyph psychic',
   'psi:mend':'heal radiant','psi:restore':'heal nature','psi:joy':'ward radiant',
   'psi:stabilize':'heal radiant','exp-astral-mote':'missile radiant',
   'exp-moonlight':'aura radiant','exp-solar-flare':'burst fire',
   'exp-energy-drain':'beam shadow','exp-repeat-energy-drain':'beam shadow',
   'exp-vitality-transfer':'heal radiant','exp-energy-burst-positive':'burst radiant',
   'exp-energy-burst-negative':'burst shadow'
 }));
 function recipe(id,actor){
   const [base,power,element]=id.split(':');
   if(base==='psi'&&power==='beam'&&['acid','cold','fire','lightning','thunder'].includes(element))
     return 'beam '+(element==='cold'?'ice':element);
   if(base==='cantrip')return new Map([['cleric','burst radiant'],['bard','ray psychic'],
     ['mystic','ray psychic'],['tarocchi','missile force']]).get(actor.cls);
   return recipes.get(base==='psi'?base+':'+power:base);
 }
 function mount({room,previous,current,command,still}){
   if(!command||!previous||previous.areaId!==current.areaId||document.hidden||
      !previous.actions.some(a=>a.id===command.id&&a.target===command.target))return empty;
   const actor=previous.actors.find(a=>a.id===previous.active&&a.team==='party');
   if(!actor?.at)return empty;
   const effect=recipe(command.id,actor);
   if(!effect)return empty;
   // Outside combat, the reader encodes its chosen party recipient in
   // the final field. Resolve it only against this observed roster.
   const id=command.target??(command.kind==='power'?command.id.split(':').at(-1):actor.id);
   const target=previous.actors.find(a=>a.id===id);
   if(!target?.at)return empty;
   const [kind,material]=effect.split(' '),directed=['beam','ray','missile'].includes(kind);
   if(directed&&actor.id===target.id)return empty;
   const result=current.actors.find(a=>a.id===target.id);
   const phase=directed&&['bolt','blast','burst','cantrip'].includes(command.id.split(':')[0])&&
     result&&result.hp===target.hp&&(result.tempHp||0)===(target.tempHp||0)?'miss':'cast';
   const cue={id:Area.hash(command.id).slice(0,16),kind,material,phase,count:1,from:'actor',to:'target'};
   let disposed=false,frame=null,timeout=null,t=0;
   const media=matchMedia('(prefers-reduced-motion: reduce)'),reduced=!!still||media.matches;
   const start=performance.now(),duration=850;
   function draw(){}
   draw.worldFrames=poses=>{
     if(disposed||document.hidden)return [];
     function point(a){
       const [x,y]=a.at;
       const seat=a.team==='party'&&poses.find(p=>Math.floor(p.position[0])===x&&Math.floor(p.position[1])===y);
       const [u,v,z]=seat?seat.position:[x+.5,y+.5,0];
       return [u,v,z+.68];
     }
     const geometry=directed?{from:point(actor),targets:[point(target)]}:{point:point(target)};
     return [{cue,...geometry,t:reduced?.68:t,age:reduced?0:t*duration/1000,reduced,detail:reduced?0:2}];
   };
   const layer=room.effects(draw);
   if(!layer)return empty;
   function dispose(){
     if(disposed)return;
     disposed=true;
     if(frame!==null)cancelAnimationFrame(frame);
     if(timeout!==null)clearTimeout(timeout);
     document.removeEventListener('visibilitychange',dispose);
     media.removeEventListener('change',dispose);
     layer.dispose();
   }
   function tick(now){
     if(disposed)return;
     t=Math.max(0,(now-start)/duration);
     if(t>=1)return dispose();
     layer.redraw();frame=requestAnimationFrame(tick);
   }
   document.addEventListener('visibilitychange',dispose);
   media.addEventListener('change',dispose);
   if(reduced){layer.redraw();timeout=setTimeout(dispose,650)}
   else tick(start);
   return {dispose};
 }
 return Object.freeze({mount});
})();
