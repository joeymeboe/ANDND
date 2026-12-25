// The custom Medium wolf uses dire wolf statistics on a one-hex base.
const WolfRules=(()=>{
 const heroMax=32, wolfMax=37, speed=6, key='andnd.wolf.spells.v1';
 const distance=(a,b)=>Math.max(Math.abs(a.q-b.q),Math.abs(a.r-b.r),Math.abs(a.q-b.q+a.r-b.r));
 const speedFor=d=>d.focus==='fly'?12:(d.profile?.speed??speed);
 const capacity=d=>speedFor(d)*(d.doubleDash?3:d.dashed?2:1);
 const ac=d=>(d.profile?.ac??12)+(d.guard?5:0);
 const fighter=d=>d.profile?.cls==='fighter';
 const prepared=(d,id)=>d.profile?d.profile.cls==='wizard'&&d.profile.prepared.includes(id):
   !!SpellPractice.get(id)&&!SpellPractice.get(id).optional;
 
 
 const aimed=id=>id==='fireball'||id==='misty-step';
 const hostile=id=>['fire-bolt','ray-of-frost','magic-missile','scorching-ray'].includes(id);
 const inBlast=(target,c)=>distance(target,c)<=4;
 function target(b,s,c) {
   if(!c||!b.cells.includes(c))return false;
   if(s.id==='strike')return fighter(b.duel)&&c===b.wolf&&distance(b.current,c)===1;
   if(s.id==='wind'||s.id==='surge')return fighter(b.duel)&&c===b.current;
   if(s.id==='misty-step')return !c.block&&c!==b.current&&distance(b.current,c)<=6;
   if(s.id==='fireball')return distance(b.current,c)<=30;
   return c===(hostile(s.id)?b.wolf:b.current);
 }
 // Changing speed changes the movement remaining, including Dash.
 
 
 
 // Fighter previews and commits use the same checks. Extra attacks belong to
 // a started Attack action and survive movement and an intervening bonus action.
 function featureReason(b,id) {
   const d=b.duel;
   if(!fighter(d)||!['strike','surge','wind'].includes(id))return 'Unavailable to this hero.';
   if(!d.hp||!d.foe||d.phase||d.enemy||d.pending||b.route.length)return 'Finish the current action first.';
   if(id==='strike'){
     if(!d.action&&!d.extra)return 'No attacks left.';
     if(distance(b.current,b.wolf)!==1)return 'Move within 5 ft of the wolf.';
   }
   if(id==='surge'){
     if(!d.surge)return 'Spent until a rest.';
     if(d.action)return 'Use your action first.';
   }
   if(id==='wind'){
     if(!d.wind)return 'Spent until a rest.';
     if(!d.bonus)return 'Bonus action spent.';
     if(d.hp>=d.profile.maxHp)return 'Already at full HP.';
   }
   return '';
 }
 
 
 
 
 function shieldSlot(b,a){
   const d=b.duel;
   if(!a.hit||!d.reaction||(!d.enemy&&!d.bonus)||!prepared(d,'shield'))return 0;
   return SpellPractice.slotsFor(d.book,SpellPractice.get('shield'))[0]||0;
 }
 
 
 return {target,aimed,inBlast,shieldSlot,speedFor,distance,key,heroMax,wolfMax,ac,capacity,fighter,featureReason,prepared};
})();
