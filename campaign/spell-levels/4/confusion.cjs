'use strict';
// PHB 224. One independent save per creature in the initial measured area.
// The turn owner, not the controlling player, determines all forced behavior.
const {agent,check,World,unit,save,integer,follow,Conditions,Attacks,damage,distance,remove,key}
  =require('../../dm-spell-agents.cjs');
const {land,blocked}=require('../../spell-world/space.cjs');
const Movement=require('../../spell-world/movement.cjs');
const id='confusion';
function measure(s,q,scene,a){
  const area={kind:'creature',shape:'sphere',size:10+5*(q.rank-4)};
  const {result}=World.bind(scene,q.actor,{kind:'point',range:90,sight:false,area},q.targets,a.origin);
  const victims=result.ids.filter(k=>!s.units[k].dead);
  for(const k of victims){
    const u=unit(s,scene,a.place,k);
    check(integer(u.saves?.wis)&&!Conditions.disease(s,k)?.confused&&
      !s.effects.some(r=>r.spell===id&&r.target===k&&r.caster!==q.actor&&Conditions.inTime(s,r)));
  }
  return {victims,radius:area.size};
}
function apply(s,scene,r,d,die){
  return d.victims.map(target=>{
    const result=save(s,scene,target,'wis',r.dc,0,die);
    if(!result.passes)s.effects.push({...r,target});
    return {id:target,save:result};
  });
}
const directions=[[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1]];
function wander(s,r,map,die){
  const u=s.units[r.target],face=die(8),[q,d]=directions[face-1],path=[];
  check(integer(u.remaining)&&u.remaining>=0&&s.areas&&!s.shelters&&(u.width??1)===1);
  const g=s.places[r.place];
  while(Conditions.traits(s,r.target).canMove&&s.units[r.target].remaining>=5){
    const v=s.units[r.target],from=v.position,to={q:from.q+q,r:from.r+d,z:from.z??0};
    if(!g.cells.some(p=>key(p)===key(to)))break;
    const edge=map.edge(from,to);
    const included=Object.values(s.areas).filter(a=>(!a.place||a.place===r.place)&&
      a.cells.some(p=>key(p)===key(to)));
    const difficult=included.some(a=>a.difficult)&&!Conditions.active(s,r.target,'freedom-of-movement');
    if(!edge?.walk||blocked(s,r.place,from,to)||included.some(a=>a.barrier)||
      edge.feet*(difficult?2:1)>v.remaining||
      !land(s,s.revision,r.place,[{id:r.target,position:to}]).arrived)break;
    const next=Movement.step(s,g,{kind:'walk',subject:r.target,path:[to],revision:s.revision});
    check(!next.events.length);
    s.units=next.world.units;s.areas=next.world.areas;path.push(to);
  }
  return {face,path};
}
// Use a host-reviewed ordinary melee profile. No implicit unarmed profile,
// hidden target filter, favorable tie break, second attack or inferred cost.
function strike(s,scene,r,die){
  const actor=r.target,u=s.units[actor],m=u.melee;
  if(!Conditions.traits(s,actor).canAct||!s.turn.actions)return {idle:true};
  check(m?.reviewed===true&&integer(m.reach)&&m.reach>0&&integer(m.attack)&&integer(m.count)&&m.count>=1&&
    integer(m.sides)&&m.sides>=2&&integer(m.flat)&&typeof m.magical==='boolean'&&
    ['str','dex'].includes(m.ability)&&['piercing','slashing','bludgeoning'].includes(m.type));
  const targets=[];
  for(const [k,v] of Object.entries(s.units)){
    if(k===actor||v.kind==='object'||v.place!==r.place||v.dead||v.occupies===false||
      v.illusion||!!v.ethereal!==!!u.ethereal||distance(u.position,v.position)>m.reach)continue;
    unit(s,scene,r.place,k);
    const line=scene.ray(u.position,v.position,k);
    if(line?.clear===false&&line.cover===Infinity)continue;
    check(line?.clear&&[0,2,5].includes(line.cover));
    targets.push({id:k,cover:line.cover});
  }
  if(!targets.length)return {idle:true};
  const t=targets[targets.length>1?die(targets.length)-1:0];
  s.turn.actions--;
  const event=Attacks.attackOnly(s,{actor},{...m,weaponAttack:m.weaponAttack!==false},{ids:[t.id],cover:[t.cover]},die);
  if(event.attack.passes)damage(s,scene,event,die,m.type,m.sides,m.count,m.flat,m.magical);
  return {strike:event};
}
function start(s,e,scene,draw){
  return follow(s,e,scene,id,'start-turn',null,draw,(out,r,map,die)=>{
    check(e.turn>r.turn&&!Conditions.disease(out,e.actor)?.confused);
    r.turn=e.turn;
    const roll=die(10);
    const behavior=roll===1?'random-movement':roll<=6?'idle':roll<=8?'random-melee':'ordinary';
    const outcome={roll,behavior};
    if(roll===1)Object.assign(outcome,wander(out,r,map,die));
    if(roll===7||roll===8)Object.assign(outcome,strike(out,scene,r,die));
    if(roll<=6||outcome.idle){
      out.turn.actions=0;out.turn.bonus=false;out.units[e.actor].remaining=0;
    }
    return [outcome];
  });
}
function end(s,e,scene,draw){
  return follow(s,e,scene,id,'end-turn',null,draw,(out,r,map,die)=>{
    check(r.turn===e.turn&&r.endedTurn!==e.turn&&typeof e.attempt==='boolean');
    r.endedTurn=e.turn;
    const result=e.attempt?save(out,scene,e.actor,'wis',r.dc,0,die):null;
    if(result?.passes)remove(out,r);
    return [{id:e.actor,save:result}];
  });
}
module.exports=Object.freeze({...agent({id,level:4,range:90,material:'nut-shells',measure,apply}),start,end});
