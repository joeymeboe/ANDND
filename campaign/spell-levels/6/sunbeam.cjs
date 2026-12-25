// PHB 2014 p. 279. The hand is the moving origin of both the line and
// sunlight. Blindness is tied to the caster's next turn, never the victim's.
'use strict';
const {check,subject}=require('../../spell-rulings/host.cjs');
const {knownType,immunities}=require('../../spell-engine/conditions.cjs');
const purity=require('../4/aura-of-purity.cjs');
const {bind}=require('../../spell-world/targets.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const S=require('../../spell-world/surfaces.cjs');
const Z=require('../../spell-world/zones.cjs');
const R=require('../../spell-world/recurring.cjs');
const id='sunbeam';
function line(s,scene,actor,direction){
  const u=subject(s,actor),origin=S.point(u.position);
  R.frame(s,scene,u.place).position(origin);
  check(scene.entities.some(x=>x.id===actor&&S.same(x.position,origin)));
  const area={shape:'line',size:60,direction};
  const {result}=bind(scene,actor,{kind:'point',range:0,sight:false,area},[],origin);
  const disadvantage=[];
  for(const k of result.ids){
    const t=subject(s,k);
    check(t.place===u.place&&knownType(t.type)&&!t.dead&&t.kind!=='object'&&
      scene.entities.some(x=>x.id===k&&S.same(t.position,x.position)));
    if(t.type==='undead'||t.type==='ooze')disadvantage.push(k);
  }
  return {result,disadvantage};
}
function beam(s,link,{result,disadvantage},draw,scene){
  const prior=new Map();
  for(const k of result.ids){
    const better=purity.advantage(s,{...scene,revision:s.revision},k,['blinded']);
    if(!better&&!disadvantage.includes(k))continue;
    const u=s.units[k],mod=u.saveModifiers?.con??{};
    prior.set(k,u.saveModifiers);
    u.saveModifiers={...u.saveModifiers,con:{...mod,advantage:(mod.advantage??0)+Number(better),
      disadvantage:(mod.disadvantage??0)+Number(disadvantage.includes(k))}};
  }
  const events=R.hit(s,link,result,{ability:'con',count:6,sides:8,type:'radiant'},draw,scene);
  for(const [k,v] of prior)if(v===undefined)delete s.units[k].saveModifiers;
  else s.units[k].saveModifiers=v;
  for(const event of events){
    const target=event.id;
    if(event.save.passes||immunities(s,target).has('blinded')||s.units[target].dead)continue;
    const {spell,caster,rank,instance,start,until}=link;
    if(s.effects.some(x=>x.spell===id&&x.instance===instance&&x.target===target&&x.condition==='blinded'))continue;
    s.effects.push({spell,caster,rank,instance,target,start,until,concentration:true,
      condition:'blinded',conditionId:'sunbeam-'+instance+'-'+target,fromTurn:s.turnNo});
    event.blinded=true;
  }
  return events;
}
function create(s,link,data,draw,scene){s.last.events=beam(s,link,data,draw,scene)}
function start(s,e){
  const link=S.source(s,e,id);
  check(s.turn.active===e.actor&&e.actor===link.caster&&e.kind==='start');
  const world=structuredClone(s);
  world.effects=world.effects.filter(x=>x.spell!==id||x.instance!==link.instance||
    x.condition!=='blinded'||x.caster!==link.caster||x.fromTurn>=e.turn);
  check(world.effects.length<s.effects.length);
  world.revision++;return world;
}
function repeat(s,e,scene,draw){
  const {world,link}=R.action(s,e,id,scene);
  check(!s.effects.some(x=>x.spell===id&&x.instance===link.instance&&x.fromTurn<e.turn));
  const selection=line(s,scene,e.actor,e.direction);
  return {world,events:beam(world,link,selection,draw,scene)};
}
function light(s,scene,actor,cell){
  const u=subject(s,actor),point=S.point(cell);
  R.frame(s,scene,u.place).position(point);
  const feet=distance(u.position,point);
  if(feet>60||!S.active(s,u.place).some(x=>x.caster===actor&&x.spell===id)||
      !scene.ray(u.position,point)?.clear)return {light:'none',sunlight:false};
  const amount=Z.illumination(s,u.place,point,feet<=30?'bright':'dim');
  return {light:amount,sunlight:amount!=='none'};
}
const rule=R.rule({id,level:6,range:60,material:'magnifying-glass',seconds:60,
  inspect:(s,a,f,scene)=>line(s,scene,a.actor,a.direction),create});
module.exports={...rule,start,repeat,light};
