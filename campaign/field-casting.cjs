'use strict';
// A transient view of the live field for the existing tactical spell owner.
// Initiative, occupancy, hit points, slots and the roll cursor remain in the
// encounter. No copied command log or persisted board.
const {Characters:C,CreatorCasting43:casting,createTactics}=require('./game-runtime.cjs');
const {check}=require('./rules-expansion/record.cjs');
const E=require('./dm-house-events43.cjs'),U=require('./unified-combat.cjs'),turns=require('./encounter-turns.cjs');
const focus=require('./session-senses43.cjs'),L=require('./dm-house-lifecycle43.cjs');
const ids=new Set(('blade-ward vicious-mockery dissonant-whispers bane faerie-fire bless shield-of-faith guiding-bolt '+
 'poison-spray misty-step burning-hands expeditious-retreat hex arms-of-hadar hunters-mark blur barkskin divine-favor '+
 'heroism frostbite mind-sliver shocking-grasp word-of-radiance thunderclap sword-burst thunderwave chill-touch '+
 'ray-of-sickness ice-knife shatter true-strike lightning-lure gust').split(' '));
const contests=/^pug-(grapple|topple|push|clinch|dash|shove|drive|mat)(-persona)?$/;
const techniques=/^flurry-(disrupt|topple)$/;
const marks=['mocked','frostbitten','chilled','sliver','guided','poisoned','warded'];
const at=(s,k,id)=>s.concentrations?.find(x=>x.spell===id&&x.targets.includes(k));
function field(s,p,rows,hooks){
 const P=require('./encounter-placement.cjs'),f=s.fight,k=s.actor;
 const grid=P.grid(f,s,k),units={},order=f.order.flatMap(key=>key==='enemies'?f.hp.map((_,i)=>turns.foeId(i)):[key]);
 const b={units,active:k,order,round:f.round,log:[],rolls:[],seed:0,sequence:s.revision,aim:null,pending:null,result:null};
 const t=createTactics(grid,null,null,{
   die:d=>{check(rows);return E.die(s,d)},
   hurt:(view,target,n,crit,source)=>{
     check(rows);
     if(target.hostile){
       const i=target.index;
       f.hp[i]=Math.max(0,f.hp[i]-require('./mystic10/powers-rules.cjs').absorbFoe(f,i,n));
       target.hp=f.hp[i];if(!target.hp)hooks.fallenFoe(s,f,i,k,rows);
     }else{
       hooks.hurt(s,target.id,n,'spell',rows);target.hp=s.sheets[target.id].hp;
     }
     target.dead=!target.hp;
   }
 });
 const api=t.projected;
 for(const id of f.party){
   const sheet=s.sheets[id],m=s.members[id],e=f.effects[id];
   if(!m.position||m.status!=='alive')continue;
   const u=units[id]=api.participant(sheet,id,P.pos(m.position),{},false);
   Object.assign(u,{action:!f.used,bonus:!f.bonus,levelCast:!!f.actionSpell,bonusCast:!!f.bonusSpell,
     reaction:!e.reacted,dodge:e.dodge,dead:false,move:turns.remaining(s,id)});
   for(const key of ['rageUntil','reckless','loadoutUsed'])if(e[key])u[key]=e[key];
   if(e.warded)u.warded=e.warded;
   if(e.roomAttack)u.attackAction=u.afterAttack=u.monkAttack=true;
   if(e.attacked)u.pugAfter=true;
   if(e.jab)u.pugJab=true;
   if(e.extra)u.extra=1;
   const buffs=s.buffs?.filter(x=>x.target===id);if(buffs?.length)u.buffs=structuredClone(buffs);
 }
 for(const [i,hp] of f.hp.entries()){
   if(!hp||!f.origins[i])continue;
   const motion=U.field(f,i),q=U.profile(f,p,i),id=turns.foeId(i),base={cls:'opponent',name:turns.foeName(f,p,i),ac:q.ac,
     maxHp:q.hp,speed:motion.speed/5,resistances:q.resist,features:[],size:q.size?.replace(/^./,c=>c.toUpperCase()),proneImmune:q.proneImmune};
   for(const stat of ['str','dex','con','int','wis','cha']){
     const value=q[stat+'Save']??(stat==='dex'?q.dex:undefined)??(Number.isInteger(q.scores?.[stat])?Math.floor((q.scores[stat]-10)/2):undefined);
     if(Number.isFinite(value))base[stat+'Save']=value;
     if(Number.isInteger(q.scores?.[stat]))base[stat+'Check']=Math.floor((q.scores[stat]-10)/2);
   }
   const u=units[id]=api.unit(id,P.pos(f.origins[i]),base,hp);
   Object.assign(u,{hostile:true,index:i,grabbedBy:f.grips?.[i],disruptedBy:f.disruptions?.[i]?.owner,prone:!!f.prone?.[i],slow:!!f.turns.slow?.[i],mobile:!motion.fixed&&motion.footprint===1&&motion.speed>0,reaction:!f.turns.reacted[i],...f.marks?.[id]});
 }
 for(const link of s.concentrations||[]){
   const u=units[link.caster];if(!u||!api.duration[link.spell])continue;
   const targets=link.targets.map(id=>units[id]).filter(Boolean);
   if(!targets.length)continue;
   if(casting.offensive(link.spell))casting.markFocus(u,link.spell,targets,b.round+link.left,link.ability);
   else{
     u.focus=link.spell;u.focusTarget=targets[0].id;u.expires=b.round+link.left;
     if(targets[1])u.focusSecond=targets[1].id;
     const flag=api.effect[u.focus];if(flag)for(const v of targets)v[flag]=true;
   }
 }
 casting.begin(b);
 return {b,t,api,grid};
}
function offer(s,p,choice,volatile=false){
 const a=s.sheets[s.actor],e=s.fight.effects[s.actor];
 if(!a.cards)return project(s,p,choice,undefined,volatile);
 if(a.cards.choice.length||e.poker||e.cardMenu&&e.cardMenu!=='spell')return;
 const ace=e.cardMenu==='spell';
 for(const card of ace?[e.card]:[...a.cards.hand,...a.cards.pile])
   project(s,p,choice,{card,...(ace?{ace:true}:{})},volatile);
}
function project(s,p,choice,payment,volatile){
 const f=s.fight,k=s.actor,a=s.sheets[k];
 if(!f.field?.unified||f.aim||f.volley||!a.hp)return;
 const {b,t,grid}=field(s,p),u=b.units[k];
 if(!u)return;
 if(payment)u.cardChoice=payment;
 const actions=t.actions(b).filter(x=>!x.reason&&(!payment||x.byCard)&&(
   payment&&['scorching-ray','fireball'].includes(x.id)||ids.has(x.id)||contests.test(x.id)||techniques.test(x.id)||x.change&&!/^(pair-|stow-second)/.test(x.id)||x.id==='quick-dash'));
 if(!actions.length)return;
 const known=(v,id)=>v.units[id]&&(!v.units[id].hostile||turns.visible(s,k,v.units[id].index));
 const terrain={...grid};
 if(actions.some(x=>x.mode==='cell')){
   terrain.offerCells=grid.cells.filter(c=>!c.block&&grid.place(c)===s.members[k].place&&grid.sight(b,u,c).visible);
 }
 const service={...t,actions:()=>actions,visible:known};
 require('./dm-house-board43.cjs').project({party:f.party,board:b},s.sheets,terrain,service,(_,intent,label)=>{
   const {aim}=intent;if(!aim)return;
   if(contests.test(aim.action)&&aim.target){
     const target=b.units[aim.target];
     if(target.profile.proneImmune&&/topple|shove|mat/.test(aim.action))return;
     if(!target.mobile||!Number.isInteger(target.profile.strSave)||!Number.isInteger(target.profile.dexSave))return;
   }
   const fire=['fireball','scorching-ray','burning-hands'].includes(aim.action);
   if(fire&&volatile)label+=' · Ignites powder!';
   if(aim.action==='fireball'){
     const impact=t.preview(b,aim).affected;
     if(!impact.some(id=>b.units[id].hostile))return;
     const allies=impact.filter(id=>!b.units[id].hostile);
     if(allies.length)label+=' · Also hits '+allies.map(id=>b.units[id].name).join(', ');
   }
   choice('field-cast',k,label,{spell:aim.action,aim,...(payment?{payment}:{})});
 });
}
function cast(s,p,cmd,rows,hooks){
 const f=s.fight,k=s.actor,{b,t,api,grid}=field(s,p,rows,hooks),u=b.units[k],aim=cmd.aim;
 if(cmd.payment)u.cardChoice=cmd.payment;
 const before=u.move;
 const seen=t.preview(b,aim);check(!seen.reason);
 const actors=Object.values(b.units);
 const result=api.cast(b,aim);
 if(result.affected.some(id=>b.units[id]?.hostile))hooks.endSanctuary(s,k,rows);
 if(cmd.payment){
   const e=f.effects[k];delete e.cardMenu;delete e.card;delete e.rank;
 }
 L.sync(s.sheets[k],u,s.members[k],s);
 f.used=!u.action;f.bonus=!u.bonus;
 if(u.levelCast&&!u.bonusCast)f.actionSpell=true;if(u.bonusCast)f.bonusSpell=true;
 if(u.loadoutUsed)f.effects[k].loadoutUsed=true;
 if(contests.test(aim.action)){
   const e=f.effects[k];
   if(u.pugAfter)e.attacked=true;
   if(u.extra)e.extra=true;else delete e.extra;
 }
 if(u.move>before)f.turns.extra=(f.turns.extra||0)+u.move-before;
 if(api.duration[aim.action]){
   focus.endFocus(s,k);
   if(u.focus){
     const targets=u.focusGroup??[u.focusTarget,u.focusSecond].filter(Boolean);
     (s.concentrations??=[]).push({spell:u.focus,caster:k,targets,left:u.expires-b.round,...(u.hexAbility?{ability:u.hexAbility}:{})});
   }
 }
 for(const v of actors){
   if(!v.hp)continue;
   const P=require('./encounter-placement.cjs'),dest=P.world(v);
   if(v.hostile){
     if(!v.reaction)f.turns.reacted[v.index]=true;
     if(v.prone)(f.prone??={})[v.index]=true;
     if(v.grabbedBy)(f.grips??={})[v.index]=v.grabbedBy;
     else if(f.grips)delete f.grips[v.index];
     if(v.disruptionRound)(f.disruptions??={})[v.index]={owner:v.disruptedBy,until:v.disruptionRound};
     if(String(dest)!==String(f.origins[v.index]))f.origins[v.index]=dest;
     const active=Object.fromEntries(marks.filter(x=>v[x]).map(x=>[x,v[x]]));
     if(Object.keys(active).length)(f.marks??={})[v.id]=active;
     else if(f.marks)delete f.marks[v.id];
   }else{
     if(String(dest)!==String(s.members[v.id].position))turns.commit(s,v.id,p,dest);
     if(v.warded)f.effects[v.id].warded=v.warded;
   }
 }
 E.effect(rows,'battle.field.'+aim.action,k,f.party,b.log.slice().reverse().join(' '),{rolls:b.rolls});
}
function bless(s,id){
 return casting.blessing({blessed:at(s,id,'bless'),baned:at(s,id,'bane')},()=>E.die(s,4));
}
function marked(s,k,i,crit,weapon){
 const link=s.concentrations?.find(x=>x.caster===k);
 if(!link)return 0;
 return casting.markDice(null,{focus:link.spell,focusTarget:link.targets[0]},
   {id:turns.foeId(i)},crit,(_,a,id,n,d)=>Array.from({length:n},()=>E.die(s,d)).reduce((a,b)=>a+b,0),weapon);
}
function expire(f){
 if(!f.marks&&!f.party.some(k=>f.effects[k]?.warded))return;
 const order=f.order.flatMap(key=>key==='enemies'?f.hp.map((_,i)=>turns.foeId(i)):[key]);
 casting.begin({units:{...f.marks,...f.effects},round:f.round,order,active:f.order[f.index]==='enemies'?turns.foeId(0):f.order[f.index]});
}
function exit(s){
 for(const link of s.concentrations||[])if(casting.offensive(link.spell))focus.endFocus(s,link.caster);
}
// The actor's current engagement is relevant even if Rage is chosen
// later in the same turn. No transient reader state enters a save.
const contexts=new WeakMap();
function track(s,cmd){if(cmd===undefined)contexts.delete(s);else contexts.set(s,cmd)}
function engaged(s,k){
 if(s.fight.effects[k].rageUntil)return true;
 return s.sheets[k].cls==='barbarian'&&current(s);
}
function current(s){
 const cmd=contexts.get(s);
 if(cmd===null)return false;
 if(cmd)cmd.stance=1;
 return true;
}
module.exports={offer,cast,at,bless,marked,expire,exit,track,engaged,current};
