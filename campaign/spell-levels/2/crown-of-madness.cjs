'use strict';
// PHB 229. The caster chooses the victim of one reviewed melee attack.
// A null choice leaves the charmed creature's ordinary action untouched.
const {agent,World,unit,check,integer,Conditions,save,follow,remove,distance,ray,Attacks,Roll}=require('../../dm-spell-agents.cjs');
const Ray=require('./ray-of-enfeeblement.cjs');
const id='crown-of-madness',level=2;
function measure(s,q,scene,a){
  check(q.targets.length===1&&a.target===q.targets[0]&&a.target!==q.actor&&
    integer(a.nextCasterTurn)&&a.nextCasterTurn>s.turnNo&&!Conditions.traits(s,q.actor).blinded);
  const u=unit(s,scene,a.place,a.target);
  check(u.type==='humanoid'&&integer(u.saves?.wis)&&
    !s.effects.some(t=>t.spell===id&&t.caster!==q.actor&&t.target===a.target&&Conditions.inTime(s,t)));
  World.bind(scene,q.actor,{kind:'creature',range:120,sight:true},q.targets);
  return {target:a.target,nextCasterTurn:a.nextCasterTurn};
}
function apply(s,scene,r,d,die){
  const k=d.target;
  if(Conditions.immunities(s,k).has('charmed')||Conditions.prevents(s,k,'charmed',true))
    return [{id:k,immune:true}];
  const event={id:k,save:save(s,scene,k,'wis',r.dc,0,die,['charmed'])};
  if(!event.save.passes){
    event.conditionId=id+'-'+r.instance+'-'+k;
    s.effects.push({...r,...d,condition:'charmed',conditionId:event.conditionId});
    check(Conditions.unique(s,k,event.conditionId));
  }
  return [event];
}
function maintain(s,e,scene,draw){
  return follow(s,e,scene,id,'maintain',e.maintain?'action':null,draw,(out,r)=>{
    check(typeof e.maintain==='boolean'&&e.actor===r.caster&&e.turn===r.nextCasterTurn);
    if(e.maintain){
      check(integer(e.nextCasterTurn)&&e.nextCasterTurn>e.turn);
      r.nextCasterTurn=e.nextCasterTurn;
    }else remove(out,r);
    return [{id:r.target,maintained:e.maintain}];
  });
}
function command(s,e,scene,draw){
  return follow(s,e,scene,id,'command',null,draw,(out,r,map,die)=>{
    check(e.actor===r.target&&e.turn>r.turn&&e.turn<r.nextCasterTurn&&e.beforeMovement===true&&
      e.choiceBy===r.caster&&Conditions.list(out,e.actor).some(c=>c.id===r.conditionId));
    r.turn=e.turn;
    if(e.target===null)return [{ordinary:true}];
    const u=out.units[e.actor],m=u.melee,v=unit(out,scene,e.place,e.target);
    check(e.target!==e.actor&&e.target!==r.caster&&v.kind!=='object'&&!v.illusion&&!!v.ethereal===!!u.ethereal&&
      scene.known(r.caster,e.target)===true&&Conditions.traits(out,e.actor).canAct&&out.turn.actions>0&&
      m?.reviewed===true&&integer(m.reach)&&m.reach>0&&distance(u.position,v.position)<=m.reach&&
      integer(m.attack)&&integer(m.count)&&m.count>=1&&integer(m.sides)&&m.sides>=2&&integer(m.flat)&&
      typeof m.magical==='boolean'&&typeof m.weaponAttack==='boolean'&&['str','dex'].includes(m.ability)&&
      ['piercing','slashing','bludgeoning'].includes(m.type));
    const cover=ray(scene,u.position,v.position,e.target).cover;
    out.turn.actions--;
    const event=Attacks.attackOnly(out,{actor:e.actor},m,{ids:[e.target],cover:[cover]},die);
    if(event.attack.passes){
      const crit=event.attack.crit,part={type:m.type,...Roll.dice(die,m.sides,m.count,m.flat,crit)};
      part.sum=Ray.damage(out,e.actor,{weaponAttack:m.weaponAttack,ability:m.ability,amount:Math.max(0,part.sum)});
      Attacks.damage(out,event,part,{magical:m.magical,crit,auraScene:scene},die);
    }
    return [event];
  });
}
function endTurn(s,e,scene,draw){
  return follow(s,e,scene,id,'end-turn',null,draw,(out,r,map,die)=>{
    check(e.actor===r.target&&e.turn===r.turn&&r.endedTurn!==e.turn&&typeof e.attempt==='boolean');
    r.endedTurn=e.turn;
    const test=e.attempt?save(out,scene,e.actor,'wis',r.dc,0,die,['charmed']):null;
    if(test?.passes)remove(out,r);
    return [{id:e.actor,save:test}];
  });
}
module.exports=Object.freeze({...agent({id,level,range:120,measure,apply}),command,maintain,endTurn});
