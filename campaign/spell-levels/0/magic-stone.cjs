'use strict';
// XGE p. 160. Keep the enchantment on each physical instance, independently
// of its current holder. A later attack spends no second spell or bonus.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,choice,subject,stamp,sync}=require('../../spell-rulings/host.cjs');
const {World,Conditions,series,dice}=require('../../dm-spell-instant.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const Attacks=require('../../spell-engine/attacks.cjs');
const Links=require('../../spell-engine/links.cjs');
const Timing=require('../../../game/spell-timing.js');
const id='magic-stone',level=0,seconds=60;
const touch={kind:'object',range:5,sight:false,max:3};
function spec(row){
  check(row.id===id&&row.level===level&&equal(row.casting,[[1,'bonus']])&&
    equal(row.range,['point','touch',null])&&equal(row.duration,[['timed','minute',1]])&&
    row.components.join('')==='VS'&&!row.tags.includes('concentration')&&
    equal(row.attack,['R'])&&equal(row.damageTypes,['bludgeoning']));
  return {local:true,focus:false,seconds,component:{verbal:true,somatic:true},target:{kind:'local'}};
}
function stone(s,k,serial,place){
  const u=subject(s,k);
  check(u.kind==='object'&&u.type==='pebble'&&u.destroyed===false&&u.place===place&&
    stamp(serial)&&u.instance===serial&&u.occupies===false&&
    Object.values(s.units).filter(x=>x.kind==='object'&&x.instance===serial).length===1);
  if(u.carriedBy!==null){
    const carrier=subject(s,u.carriedBy);
    check(carrier.kind!=='object'&&carrier.place===place&&key(u.position)===key(carrier.position));
  }
  return u;
}
function frame(s,actor,scene){
  const u=subject(s,actor);
  check(s.turn.active===actor&&scene.revision===s.revision&&scene.id===u.place&&
    s.places?.[u.place]?.authorized===true&&scene.entities.some(r=>r.id===actor&&
      r.kind==='creature'&&key(r.position)===key(u.position)));
  return u.place;
}
function handler(lookup){
  function inspect(s,q,scene,mod){
    const a=choice(lookup(s,q.actor),q.decision),place=frame(s,q.actor,scene);
    check(q.id===id&&q.mode==='cantrip'&&q.rank===0&&!q.targets.length&&!Object.hasOwn(q,'point')&&
      !Object.hasOwn(q,'condition')&&Number.isSafeInteger(s.clock)&&s.clock>=0&&Number.isSafeInteger(s.clock+seconds)&&
      a.spell===id&&a.rank===0&&a.actor===q.actor&&a.reviewed===true&&a.place===place&&stamp(s.sceneStamp)&&
      a.stamp===s.sceneStamp&&a.revision===s.revision&&equal(a.subjects,[])&&Array.isArray(a.stones));
    const b=World.bind(scene,q.actor,touch,a.stones.map(x=>x.id));
    const stones=a.stones.map(({id:k,serial},i)=>{
      const u=stone(s,k,serial,place);
      check(key(b.positions[i+1])===key(u.position)&&!s.effects.some(e=>e.spell===id&&e.caster!==q.actor&&
        e.stone===serial&&Conditions.inTime(s,e)));
      return {target:k,stone:serial,holder:u.carriedBy};
    });
    return {ids:[],stones,positions:b.positions,place,mod,start:s.clock,stamp:s.sceneStamp};
  }
  function bind(s,q,scene,components,grant,debit){
    const pb=s.casters[q.actor].proficiency;
    check(q.revision===s.revision&&grant.id===id&&grant.rank===0&&grant.pool===debit.pool&&
      Number.isSafeInteger(grant.attack)&&Number.isSafeInteger(pb));
    return {result:inspect(s,q,scene,grant.attack-pb)};
  }
  function finish(before,after,scene,result){
    const c=completed(before,after);
    check(c?.id===id&&!after.last.local&&before.clock===after.clock&&equal(before.units,after.units)&&
      equal(result,inspect(before,after.last.choice,scene,result.mod)));
    const next=structuredClone(after);
    next.effects=next.effects.filter(r=>r.spell!==id||r.caster!==c.actor);
    for(const pebble of result.stones)next.effects.push({...pebble,spell:id,caster:c.actor,instance:c.instance,
      rank:0,start:next.clock,until:next.clock+seconds,concentration:false,mod:result.mod});
    next.last.local={id,instance:c.instance};
    return next;
  }
  return Object.freeze({id,level,kind:'local-effect',spec,bind,finish});
}
// These are private inventory and combat events. The host verifies an
// available interaction for a transfer or an ordinary Attack action.
function source(s,e,scene){
  sync(s,e);
  const place=frame(s,e.actor,scene);
  check(e.reviewed===true&&e.place===place&&e.turn===s.turnNo&&Number.isSafeInteger(e.turn)&&
    !s.turn.prompt&&!s.pending&&!s.interrupt&&!s.focusSave&&!s.review&&!s.pendingFall&&!s.pendingContacts&&
    Conditions.traits(s,e.actor).canAct);
  const u=stone(s,e.stone,e.serial,place);
  check(scene.entities.some(x=>x.id===e.stone&&x.kind==='object'&&key(x.position)===key(u.position)));
  const matches=s.effects.filter(r=>r.spell===id&&r.target===e.stone&&r.stone===e.serial&&
    r.instance===e.instance&&r.caster===e.caster&&Conditions.inTime(s,r)&&!r.suppressed);
  check(matches.length===1&&matches[0].holder===u.carriedBy);
  return matches[0];
}
function transfer(s,e,scene){
  const next=structuredClone(s),r=source(next,e,scene);
  check(e.kind==='transfer'&&e.interactionApproved===true&&r.holder!==e.recipient);
  const recipient=subject(next,e.recipient);
  check(recipient.place===e.place&&!recipient.dead&&recipient.kind!=='object');
  if(r.holder===null){
    check(e.recipient===e.actor);
    World.bind(scene,e.actor,touch,[e.stone]);
  }else{
    check(r.holder===e.actor);
    const bound=World.bind(scene,e.actor,{kind:'creature',range:5,sight:false},[e.recipient]);
    check(key(bound.positions[1])===key(recipient.position));
  }
  r.holder=e.recipient;
  Object.assign(next.units[e.stone],{carriedBy:e.recipient,position:{...recipient.position}});
  next.revision++;
  return next;
}
function attack(s,e,scene,draw){
  const next=structuredClone(s),r=source(next,e,scene);
  const {actor,target}=e;
  check(r.holder===actor&&e.attackApproved===true&&['throw','sling'].includes(e.kind)&&
    subject(s,target).place===e.place&&target!==actor&&target!==e.stone);
  // Only the thrown mode has a range printed in this spell. Other range
  // and situational modifiers must come from the host's reviewed profile.
  const range=e.kind==='throw'?60:e.range;
  if(e.kind==='sling')check(e.rangeReviewed===true&&Number.isSafeInteger(range)&&range>0&&
    s.attackModifiers?.[actor]?.[target]);
  const b=World.bind(scene,actor,{kind:'either',range,sight:false},[target]);
  check(key(b.positions[1])===key(s.units[target].position));
  const pb=s.casters[actor]?.proficiency??s.units[actor].proficiency;
  check(Number.isSafeInteger(pb)&&pb>=0&&Number.isSafeInteger(r.mod));
  const landing=p=>scene.cells.find(c=>key(c)===key(p));
  const hit=landing(e.landing.hit),miss=landing(e.landing.miss);
  check(hit&&miss);
  next.turn=Timing.use(next.turn,actor,'action',0);
  const rolls=[],die=series(rolls,draw);
  const event=Attacks.attackOnly(next,{actor,id},{attack:pb+r.mod},b.result,die);
  next.effects=next.effects.filter(x=>x!==r);
  const at=event.attack.passes?hit:miss;
  Object.assign(next.units[e.stone],{carriedBy:null,position:{q:at.q,r:at.r,z:at.z??0}});
  if(event.attack.passes){
    const part={type:'bludgeoning',...dice(die,6,1,r.mod,event.attack.crit)};
    Attacks.damage(next,event,part,{crit:event.attack.crit,magical:true,auraScene:scene},die);
  }
  next.lastStone={actor,stone:e.stone,instance:e.instance,event,rolls};
  next.revision++;
  return Links.reconcile(s,next);
}
module.exports=Object.freeze({id,level,handler,transfer,attack});
