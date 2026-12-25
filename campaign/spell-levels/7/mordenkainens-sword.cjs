'use strict';
// PHB p. 262. The blade has a location, but no independent creature turn.
const {action}=require('../5/destructive-wave.cjs');
const {named}=require('../../dm-spell-instant.cjs');
const {Attacks,World,check,coords,damage,distance,follow,frame,integer,key,ray,step,unit}=require('../../dm-spell-agents.cjs');
const id='mordenkainens-sword';
function contact(s,scene,caster,place,origin,target){
  const u=unit(s,scene,place,target);
  check(scene.known(caster,target)===true&&distance(origin,u.position)<=5);
  const selection={ids:[target],cover:[ray(scene,origin,u.position,target).cover]};
  const visibility=Attacks.validate(s,{actor:caster},selection);
  return {selection,visibility:visibility??null,position:coords(u.position),ac:u.ac};
}
function measure(s,q,scene){
  const a=named(s,q),{place,target}=a;
  check(a.contactFree===true&&integer(s.turnNo)&&s.turnNo>=0&&q.targets.length===1&&target===q.targets[0]);
  const map=frame(s,scene,place);
  unit(s,scene,place,q.actor);
  const {point:origin,positions}=World.bind(scene,q.actor,{kind:'point',range:60,sight:false},[],a.origin);
  map.position(origin);
  const grant=s.casters[q.actor].grants.find(g=>g.id===id&&g.mode===q.mode&&g.provider===q.provider&&g.rank===q.rank);
  return {place,origin,positions,turn:s.turnNo,stat:grant.stat,...contact(s,scene,q.actor,place,origin,target)};
}
function strike(s,scene,r,selection,die){
  const hit=Attacks.attackOnly(s,{actor:r.caster},{attack:r.attack,ability:r.stat},selection,die);
  if(hit.attack.passes)damage(s,scene,hit,die,'force',10,3);
  return [hit];
}
function apply(s,c,result,draw,link,scene){
  const {place,origin,turn,stat,selection}=result.detail;
  Object.assign(link,{place,origin,turn,stat,attack:result.attack});
  // Use the measured scene for defenses while preserving one paid revision.
  const stage={...s,revision:scene.revision};
  const events=strike(stage,scene,link,selection,draw);
  Object.assign(s,stage,{revision:c.instance});
  return events;
}
function move(s,e,scene,draw){
  return follow(s,e,scene,id,'move','bonus',draw,(out,r,map,die)=>{
    check(e.actor===r.caster&&r.target===r.caster&&r.concentration===true&&e.turn>=r.turn&&
      e.turn>(r.lastMove??-1)&&key(e.origin)===key(r.origin)&&Array.isArray(e.path)&&e.path.length<=4);
    let p=map.position(r.origin);
    for(const cell of e.path){
      const to=map.position(cell);
      check(step(out,map,r.place,p,to));
      p=to;
    }
    if(e.path.length)check(scene.knownPoint(e.actor,p)===true&&
      ray(scene,out.units[e.actor].position,p).visible===true);
    r.origin=coords(p);r.lastMove=e.turn;
    const {selection}=contact(out,scene,r.caster,r.place,p,e.target);
    return strike(out,scene,r,selection,die);
  });
}
module.exports=Object.freeze({...action({id,level:7,components:'VSM',range:['point','feet',60],
  duration:['timed','minute',1],seconds:60,focus:true,target:{kind:'local'},
  material:{id:'miniature-platinum-sword',minCopper:25000},measure,apply}),move});
