'use strict';
// PHB 218. The force object has a 2x2 measured footprint, but is not a
// blocking creature. The single source retains its own HP, grip and guard.
const {agent,check,integer,unit,place,follow,Attacks,damage,distance,size,remove,Conditions,
  coords,key,ray,step,Roll}=require('../../dm-spell-agents.cjs');
const Support=require('../../spell-support.cjs');
const {blocked,land}=require('../../spell-world/space.cjs');
const Movement=require('../../spell-world/movement.cjs');
const id='bigbys-hand';
const footprint=(p,n=2)=>Array.from({length:n*n},(_,i)=>({q:p.q+i%n,r:p.r+Math.floor(i/n),z:p.z??0}));
function fit(s,map,where,p){
  const points=footprint(p);
  for(const a of points){
    map.position(a);
    check(!points.some(b=>key(a)!==key(b)&&blocked(s,where,a,b)));
  }
}
function march(s,map,where,origin,path){
  check(Array.isArray(path)&&path.length<=12);
  let p=origin;
  for(const to of path){
    check(step(s,map,where,p,to,2));
    fit(s,map,where,to);p=coords(to);
  }
  return p;
}
function contact(scene,p,t,u){
  const origins=footprint(p).filter(a=>footprint(u.position,u.width??1).some(b=>distance(a,b)<=5));
  check(origins.length);
  const lines=origins.map(a=>scene.ray(a,u.position,t)).filter(l=>l?.clear&&[0,2,5].includes(l.cover));
  check(lines.length);
  return Math.min(...lines.map(l=>l.cover));
}
function between(s,r,t,p){
  const owner=s.units[r.caster],target=s.units[t],a=owner.position,b=target.position;
  if(owner.place!==r.place||target.place!==r.place||target.dead||!distance(a,b)||(a.z??0)!==(b.z??0))return false;
  return footprint(p).some(x=>distance(a,x)>0&&distance(x,b)>0&&(x.z??0)===(a.z??0)&&
    (x.q-a.q)*(b.r-a.r)===(x.r-a.r)*(b.q-a.q)&&distance(a,x)+distance(x,b)===distance(a,b));
}
function defense(u,skill){
  check(['athletics','acrobatics'].includes(skill)&&integer(u.skills?.[skill]));
  return {ability:skill==='athletics'?'str':'dex',mod:u.skills[skill]};
}
function contest(s,r,t,skill,die,escape=false){
  const u=s.units[t];
  const hand=Roll.resolve({kind:'check',mod:8,dc:0,advantage:Number(!escape&&size(u)<=2)},die);
  const opponent=Support.abilityCheck(s,t,{...defense(u,skill),dc:hand.total+Number(escape)},die);
  return {hand,opponent,won:escape?opponent.passes:!opponent.passes};
}
// Both follow the same reviewed direction. Validate every step, including
// the far corners of the moving hand. A wall or an occupied cell stops a push.
function pushPlan(s,r,u,t,p,map,c){
  const {q,d}=c.direction;
  check([q,d].every(n=>[-1,0,1].includes(n))&&(q||d)&&integer(c.feet)&&
    c.feet>0&&c.feet%5===0&&c.feet<=5+5*r.modifier&&s.areas&&!s.shelters);
  const shift=a=>({q:a.q+q,r:a.r+d,z:a.z??0});
  const path=[],geometry=s.places[r.place];
  let from=u.position,hand=p;
  for(let i=0;i<c.feet;i+=5){
    const to=shift(from),next=shift(hand);
    if(![...footprint(to,u.width??1),...footprint(next)].every(x=>geometry.cells.some(y=>key(y)===key(x)))||
      !step(s,map,r.place,from,to,u.width??1)||!step(s,map,r.place,hand,next,2)||
      !land(s,s.revision,r.place,[{id:t,position:to}]).arrived)break;
    fit(s,map,r.place,next);
    const result=Movement.step(s,geometry,{kind:'forced',revision:s.revision,subject:t,path:[...path,to],feet:c.feet});
    if(result.events.some(e=>e.reason==='stopped'))break;
    check(!result.events.length);
    path.push(to);from=to;hand=next;
  }
  return {path,hand};
}
function plan(s,scene,r,map,c){
  const p=march(s,map,r.place,r.origin,c.path),mode=c.mode,t=c.target;
  if(mode==='move'){check(t===null);return {p,mode}}
  const u=unit(s,scene,r.place,t);
  check(scene.known(r.caster,t));
  if(mode==='interpose'){
    check(u.kind!=='object'&&between(s,r,t,p));
    return {p,mode,t};
  }
  const cover=contact(scene,p,t,u);
  if(mode==='fist'){
    Attacks.validate(s,{actor:r.caster},{ids:[t]});
    return {p,mode,t,cover};
  }
  if(mode==='crush'){
    check(r.grip===t&&!c.path.length);
    return {p,mode,t};
  }
  check(size(u)>=0);
  if(mode==='push'){
    defense(u,'athletics');
    return {p,mode,t,skill:'athletics',move:pushPlan(s,r,u,t,p,map,c)};
  }
  check(mode==='grapple'&&size(u)<=4);
  defense(u,c.defend);
  return {p,mode,t,skill:c.defend};
}
function execute(s,scene,r,d,die){
  const {mode,t,p}=d;
  r.origin=p;
  if(mode!=='crush'){delete r.grip;delete r.guard}
  if(mode==='move')return [];
  if(mode==='interpose'){r.guard=t;return [{id:t,mode}]}
  if(mode==='fist'){
    const event=Attacks.attackOnly(s,{actor:r.caster},{attack:r.attack,ability:r.stat},
      {ids:[t],cover:[d.cover]},die);
    if(event.attack.passes)damage(s,scene,event,die,'force',8,4+2*(r.rank-5));
    return [event];
  }
  if(mode==='crush'){
    const event=damage(s,scene,{id:t},die,'bludgeoning',6,2+2*(r.rank-5),r.modifier);
    if(s.units[t].dead)delete r.grip;
    return [event];
  }
  const result=contest(s,r,t,d.skill,die);
  const event={id:t,mode,...result};
  if(result.won){
    if(mode==='grapple'){
      if(Conditions.immunities(s,t).has('grappled'))event.immune=true;
      else r.grip=t;
    }else{
      const {path,hand}=d.move;
      if(path.length){
        const {world,events}=Movement.step(s,s.places[r.place],
          {kind:'forced',revision:s.revision,subject:t,path,feet:path.length*5});
        check(!events.length);s.units=world.units;s.areas=world.areas;
      }
      r.origin=hand;event.path=path;
    }
  }
  return [event];
}
function measure(s,q,scene,a,map,stats){
  check(q.targets.length<=1&&a.command.target===(q.targets[0]??null)&&integer(s.units[q.actor].maxHp));
  const origin=place(s,q,scene,a,map,120,2);
  const r={caster:q.actor,place:a.place,origin,...stats};
  return plan(s,scene,r,map,a.command);
}
function apply(s,scene,r,d,die){
  const hp=s.units[r.caster].maxHp;
  Object.assign(r,{anchor:true,object:{ac:20,hp,maxHp:hp,str:26,dex:10,width:2,occupies:false}});
  s.effects.push(r);
  return execute(s,scene,r,d,die);
}
function command(s,e,scene,draw){
  return follow(s,e,scene,id,'command','bonus',draw,(out,r,map,die)=>{
    check(r.caster===e.actor&&e.turn>r.turn&&key(e.origin)===key(r.origin));
    const d=plan(out,scene,r,map,e.command);
    r.turn=e.turn;
    return execute(out,scene,r,d,die);
  });
}
function escape(s,e,scene,draw){
  return follow(s,e,scene,id,'escape','action',draw,(out,r,map,die)=>{
    check(r.grip===e.actor);
    contact(scene,r.origin,e.actor,out.units[e.actor]);
    defense(out.units[e.actor],e.defend);
    const result=contest(out,r,e.actor,e.defend,die,true);
    if(result.won)delete r.grip;
    return [result];
  });
}
function active(s,caster,instance){
  return s.effects.find(r=>r.caster===caster&&r.instance===instance&&r.spell===id&&
    !r.suppressed&&Conditions.inTime(s,r));
}
// This is a source-derived restriction. Suppression, destruction and loss of
// concentration cannot leave a separate grapple condition behind on the unit.
function held(s,target){
  return s.effects.some(r=>r.spell===id&&r.grip===target&&active(s,r.caster,r.instance)&&
    !s.units[target].dead&&s.units[target].place===r.place&&footprint(r.origin).some(p=>
      footprint(s.units[target].position,s.units[target].width??1).some(q=>distance(p,q)<=5)));
}
function guard(s,caster,instance,target,to){
  const r=active(s,caster,instance);
  if(!r||r.guard!==target)return null;
  check(between(s,r,target,r.origin));
  const u=s.units[target];
  check(integer(u.scores?.str));
  const crossing=!!to&&footprint(to,u.width??1).some(x=>footprint(r.origin).some(y=>key(x)===key(y)));
  const toward=!!to&&distance(to,s.units[caster].position)<distance(u.position,s.units[caster].position);
  return {cover:2,blocked:crossing&&u.scores.str<=26,difficult:crossing&&toward&&u.scores.str>26};
}
// Host calls this on each measured move. Do not let an old guard grant cover
// from the wrong direction or a later return to reach restore a lost grip.
function track(s,e,scene){
  return follow(s,e,scene,id,'track','event',null,(out,r,map)=>{
    check(e.actor===r.caster&&key(e.origin)===key(r.origin));
    if(r.guard){
      check(e.path.length<=1);
      const p=march(out,map,r.place,r.origin,e.path);
      check(between(out,r,r.guard,p));r.origin=p;
    }else{
      check(r.grip);
      if(!held(out,r.grip))delete r.grip;
    }
    return [];
  });
}
function injury(s,e,scene){
  return follow(s,e,scene,id,'injury','event',null,(out,r)=>{
    check(e.actor===r.caster&&key(e.origin)===key(r.origin)&&e.objectDamage===true&&
      integer(e.amount)&&e.amount>0&&integer(e.serial)&&e.serial>(r.lastInjury??0));
    r.lastInjury=e.serial;
    r.object.hp=Math.max(0,r.object.hp-e.amount);
    if(!r.object.hp)remove(out,r);
    return [{hp:r.object.hp}];
  });
}
module.exports=Object.freeze({...agent({id,level:5,range:120,material:'hand-kit',measure,apply}),
  command,held,guard,escape,track,injury});
