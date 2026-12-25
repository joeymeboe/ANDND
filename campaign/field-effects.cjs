'use strict';
// Measurements and effects for placed combat. The turn owner supplies
// its own hit/damage and reaction machinery and commits the result once.
const E=require('./dm-house-events43.cjs'),U=require('./unified-combat.cjs');
const {Characters:C}=require('./game-runtime.cjs');
const {check}=require('./rules-expansion/record.cjs');
const P=()=>require('./encounter-placement.cjs');
const distance=(a,b)=>a&&b&&a[0]===b[0]?5*Math.max(Math.abs(a[1]-b[1]),Math.abs(a[2]-b[2])):Infinity;
function targets(s,center,radius){
 const f=s.fight,g=P().grid(f,s,s.actor),root=P().pos(center);
 const inside=at=>at&&distance(at,center)<=radius&&
  (!distance(at,center)||g.sight({units:{}},root,P().pos(at)).clear);
 return [
  ...f.party.filter(k=>s.members[k].status==='alive'&&inside(s.members[k].position)),
  ...f.hp.flatMap((hp,i)=>hp&&inside(f.origins[i])?[i]:[])];
}
function area(s,f,rows,ids,amount,type,dc,half,hooks){
 for(const id of ids){
  if(typeof id==='string'){
   if(!s.sheets[id].hp)continue;
   const save=E.test(s,id,'dex',dc,{save:true,rows});
   const damage=!half&&save.success?0:hooks.hurt(s,id,amount,type,rows,[],{save:'dex',half,saved:save.success});
   E.effect(rows,'area.'+type,id,f.party,s.sheets[id].name+' loses '+damage+' HP.',{check:save,damage});
  }else{
   const p=U.profile(f,hooks.profile,id),saved=E.die(s)+p.dex>=dc;
   let damage=saved?(half?Math.floor(amount/2):0):amount;
   if(p.immune.includes(type))damage=0;
   else if(p.resist.includes(type))damage=Math.floor(damage/2);
   f.hp[id]=Math.max(0,f.hp[id]-require('./mystic10/powers-rules.cjs').absorbFoe(f,id,damage));
   if(!f.hp[id])f.origins[id]=null;
   E.effect(rows,'area.'+type+'.'+id,'local',f.party,p.label+' loses '+damage+' HP.',{damage});
  }
 }
}
function fireball(s,cmd,rows,hooks){
 const k=s.actor,a=s.sheets[k],f=s.fight,p=C.profile(a);
 check(a.slots[2]>0&&p.prepared.includes('fireball'));
 const ids=targets(s,f.origins[cmd.key],20);
 a.slots[2]--;f.actionSpell=true;
 hooks.endSanctuary(s,k,rows);
 area(s,f,rows,ids,hooks.total(s,8,6),'fire',p.dc,true,hooks);
}
function teleport(s,i){
 const f=s.fight,from=f.origins[i],P0=P(),g=P0.grid(f,s,'foe'+(i+1)),root=P0.pos(from);
 const party=f.party.map(k=>s.members[k].position),occupied=[...party,...f.origins].filter(Boolean).map(P0.pos);
 const seats=[];
 for(let x=-6;x<=6;x++)for(let y=-6;y<=6;y++){
  const q={q:root.q+x,r:root.r+y};
  if(!g.fits(q,1,occupied)||g.place(q)!==g.place(root)||!g.sight({units:{}},root,q).visible)continue;
  const at=P0.world(q);
  seats.push({at,d:Math.min(...party.map(p=>distance(at,p)))});
 }
 const best=seats.sort((a,b)=>b.d-a.d)[0];
 if(best)f.origins[i]=best.at;
 return !!best;
}
function focused(s,id){
 const q=s.fight?.jewelFocus;
 return q?.until>s.clock&&s.fight.hp[q.source]&&q.kind===id?q:null;
}
function obscured(s,at){
 const d=focused(s,'Darkness');
 return !!d&&distance(d.center,at)<=15;
}
function concentration(s,before){
 const f=s.fight,q=f?.jewelFocus;
 if(!q||!before)return;
 const hp=f.hp[q.source],loss=before[q.source]-hp;
 if(!hp||q.until<=s.clock||loss>0&&E.die(s)+Math.floor((f.profiles[q.source].scores.con-10)/2)<Math.max(10,Math.floor(loss/2)))
  delete f.jewelFocus;
}
function jewel(s,f,p,i,rows,hooks){
 const turns=require('./encounter-turns.cjs');
 const n=E.die(s,p.jewels.length),name=p.jewels[n-1];
 const candidates=f.party.filter(k=>s.sheets[k].hp&&s.members[k].status==='alive'&&turns.feet(s,k,i)>0&&turns.feet(s,k,i)<=60)
  .sort((a,b)=>s.sheets[a].hp-s.sheets[b].hp);
 const k=candidates[0],m=s.members[k],e=f.effects[k];
 const note=line=>E.effect(rows,'jewel.'+i,'local',f.party,p.label+' · d10 '+n+' · '+name+' · '+line);
 const focus=()=>{f.jewelFocus={kind:name,target:k,source:i,until:s.clock+600,center:m.position}};
 if(name==='Health'){
  const old=f.hp[i];f.hp[i]=Math.min(p.hp,old+hooks.total(s,3,8,3));note('Heals '+(f.hp[i]-old)+' HP.');return;
 }
 if(name==='Teleportation'){note(teleport(s,i)?'Reappears across the room.':'No visible destination.');return}
 if(!k){note('No visible target.');return}
 const center=m.position,at=f.origins[i];
 const save=skill=>E.test(s,k,skill,14,{save:true,rows}).success;
 switch(name){
  case 'Fire':
   note('Fireball · Dexterity DC 14.');
   area(s,f,rows,targets(s,center,20),hooks.total(s,8,6),'fire',14,true,hooks);
   break;
  case 'Levitation':
   delete f.jewelFocus;if(!save('con'))focus();
   note(f.jewelFocus?'You rise out of melee reach.':'Constitution save succeeds.');break;
  case 'Charm':
   if(!save('wis'))e.charmedBy=i;
   note(e.charmedBy===i?'You cannot attack the caster.':'Wisdom save succeeds.');break;
  case 'Sleep':{
   let pool=hooks.total(s,9,8);
   const hp=id=>typeof id==='string'?s.sheets[id].hp:f.hp[id];
   const asleep=[];
   for(const id of targets(s,center,20).filter(v=>hp(v)>0).sort((a,b)=>hp(a)-hp(b))){
    if(hp(id)>pool)break;
    if(typeof id==='string'){
     if(/elf/i.test(s.sheets[id].origin))continue;
     f.effects[id].sleepUntil=s.clock+60;require('./session-senses43.cjs').endFocus(s,id);
     asleep.push(s.sheets[id].name);
    }else{
     (f.sleep??={})[id]=s.clock+60;
     if(f.jewelFocus?.source===id)delete f.jewelFocus;
     asleep.push(f.profiles[id].label);
    }
    pool-=hp(id);
   }
   note('Asleep · '+(asleep.join(', ')||'nobody'));break;
  }
  case 'Ice':{
   const hit=hooks.strike(s,6,C.profile(s.sheets[k]).ac+turns.cover(s,k,i),false,turns.feet(s,k,i)<=5);
   if(hit.hit){hooks.hurt(s,k,hooks.total(s,hit.crit?4:2,8),'cold',rows);e.frostUntil=f.round+1}
   note(hit.hit?'Ray of Frost hits.':'Ray of Frost misses.');break;
  }
  case 'Darkness':focus();note('Darkness fills a 15 ft radius.');break;
  case 'Lightning':{
   const dx=center[1]-at[1],dy=center[2]-at[2],d=Math.hypot(dx,dy);
   const ids=candidates.filter(id=>{
    const [,x,y]=s.members[id].position;
    return (x-at[1])*dx+(y-at[2])*dy>0&&Math.abs((x-at[1])*dy-(y-at[2])*dx)<=d/2;
   });
   note('Lightning Bolt · Dexterity DC 14.');area(s,f,rows,ids,hooks.total(s,8,6),'lightning',14,true,hooks);break;
  }
  case 'Acid':note('Acid Splash · Dexterity DC 14.');
   area(s,f,rows,candidates.filter(id=>distance(center,s.members[id].position)<=5).slice(0,2),hooks.total(s,2,6),'acid',14,false,hooks);break;
  default:check(false);
 }
}
module.exports={targets,area,fireball,jewel,concentration,focused,obscured};
