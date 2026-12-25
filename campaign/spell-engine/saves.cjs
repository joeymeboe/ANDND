'use strict';
const Combat=require('../spell-build/integration/combat-hooks.cjs');
const Conditions=require('./conditions.cjs');
const Focus=require('../spell-focus.cjs');
const Roll=require('./rolls.cjs');
const Support=require('../spell-support.cjs');
const {damage,simultaneous,auraTypes}=require('./attacks.cjs');
const {ignite}=require('../spell-world/ignition.cjs');
const nightmare=require('../spell-levels/4/phantasmal-killer.cjs');
const immolation=require('../spell-levels/5/immolation.cjs');
const ongoing=new Map([[nightmare.id,nightmare],[immolation.id,immolation]]);
function check(ok){if(!ok)throw Error('Invalid spell save.')}
function automatic(s,id,key){
  return s.units[id].autoFailSaves?.includes(key)===true||
    (['str','dex'].includes(key)&&Conditions.traits(s,id).failPhysical);
}
function blightTarget(s,ids){
  const unit=s.units[ids[0]];
  check(ids.length===1&&unit&&unit.kind!=='object'&&Conditions.knownType(unit.type));
  return {immune:unit.type==='undead'||unit.type==='construct',plant:unit.type==='plant'};
}
function validate(s,q,effect,result){
  const {ids,cover,ignite=[]}=result;
  check(q.condition===undefined&&ids.length===cover.length&&new Set(ids).size===ids.length);
  const immune=q.id==='blight'&&blightTarget(s,ids).immune;
  if(ongoing.has(q.id)){
    check(ids.length===1&&ids[0]===q.targets[0]&&s.units[ids[0]]&&s.units[ids[0]].kind!=='object');
    // Overlapping copies from different casters also need adjudication.
    check(!s.effects.some(e=>e.spell===q.id&&e.target===ids[0]&&e.caster!==q.actor&&Conditions.inTime(s,e)));
  }
  for(const [i,id] of ids.entries()){
    const u=s.units[id];
    check(u&&!u.dead&&[0,2,5].includes(cover[i]));
    if(q.id==='ice-storm')check(u.kind!=='object');
    if(effect.hold)check(Conditions.knownType(u.type)&&(!effect.hold.type||u.type===effect.hold.type));
    if(!immune&&(!effect.hold||effect.hold.exclude!==u.type))
      check(automatic(s,id,effect.save.ability)||Number.isSafeInteger(u.saves?.[effect.save.ability]));
    check(Number.isSafeInteger(u.maxHp)&&u.maxHp>0&&Number.isSafeInteger(u.hp)&&u.hp>=0&&u.hp<=u.maxHp);
  }
  check(Array.isArray(ignite)&&(!ignite.length||q.id==='fireball'||q.id==='lightning-bolt')&&
    ignite.every(id=>s.units[id]?.kind==='object'));
}
function save(s,id,key,dc,cover,draw,imposeDisadvantage=false){
  const u=s.units[id];
  if(automatic(s,id,key))return {passes:false,automatic:true,die:[],dc};
  const bonus=Support.benefits(s,id,'save').includes('bless')?[4]:[];
  const mod=u.saves[key]+Number(Conditions.bonded(s,id))+(key==='dex'?cover-(Conditions.active(s,id,'slow')?2:0):0);
  const {advantage,disadvantage}=u.saveModifiers?.[key]??{};
  const size=key==='str'&&Conditions.active(s,id,'enlarge-reduce')?
    require('../spell-levels/2/enlarge-reduce.cjs').modifiers(s,id,key):null;
  return Roll.forActor(s,id,{kind:'save',dc,mod,advantage:(advantage??0)+Conditions.saveAdvantage(s,id,key)+(size?.advantage??0),
    disadvantage:(imposeDisadvantage||size?.disadvantage||key!=='con'&&Conditions.active(s,id,'power-word-pain')||Conditions.exhaustion(s,id)>=3||
      Conditions.cursed(s,id,'ability',key,'saves')||Conditions.disease(s,id)?.saveAbility===key||
      key==='dex'&&Conditions.dexDisadvantage(s,id))&&
      (disadvantage??0)===0?1:disadvantage,bonus,penalty:Conditions.penalty(s,id,'save')},draw);
}
function endSource(s,source){
  // Hold is bound to paralysis. Fear can be suppressed or removed without
  // ending the underlying illusion, so end that source by instance instead.
  if(!ongoing.has(source.spell)&&source.spell!=='power-word-pain')Conditions.remove(s,source.target,source.conditionId);
  else s.effects=s.effects.filter(e=>e.spell!==source.spell||e.instance!==source.instance||
    e.target!==source.target||e.caster!==source.caster);
}
function burn(s,event,source,part,draw){
  damage(s,event,part,{savedHalf:event.save.passes},draw);
  // The XGE ash result requires death. Dropping to 0 or triggering
  // Death Ward does not suffice, and possessions are never disintegrated.
  if(s.units[event.id].dead){
    s.units[event.id].ash=true;
    endSource(s,source);
  }
}
function hasAuras(s){
  return s.effects.some(e=>['aura-of-life','aura-of-purity','circle-of-power'].includes(e.spell)&&
    !e.suppressed&&Conditions.inTime(s,e));
}
function causes(effect){
  const kind=effect.hold?.condition??effect.repeat?.condition;
  return kind?[kind]:[];
}
// Bind the measured outcomes privately. No scene functions or hidden
// membership are placed in the player request.
function measure(s,effect,result,scene){
  const packet=effect.damage??effect.hit??[];
  const parts=Array.isArray(packet)?packet:[packet];
  const circle=require('../spell-levels/5/circle-of-power.cjs');
  const purity=require('../spell-levels/4/aura-of-purity.cjs');
  return result.ids.map(id=>[id,auraTypes(s,id,parts,scene),
    !!effect.save&&circle.advantage(s,scene,id,true),
    !!effect.save&&purity.advantage(s,scene,id,causes(effect))]);
}
function apply(s,q,effect,result,draw,auraScene){
  // Only an explicit creature selection can trigger Sanctuary. A point,
  // an incidental area occupant or a recurring surface is not a selection.
  const directed=['creature','either'].includes(effect.target?.kind)||effect.hold||ongoing.has(q.id);
  if(q.actor&&result.ids.length&&(directed||effect.target?.area)&&
    s.effects.some(r=>r.spell==='sanctuary'||r.spell==='compelled-duel')){
    const wards=new Map();
    if(directed)for(const id of result.ids){
      const ward=Combat.guard(s,q.actor,id,draw,auraScene);
      if(ward)wards.set(id,ward);
      if(ward&&!ward.passes&&effect.target?.link&&id===result.ids[0])break;
    }
    Combat.hostile(s,q.actor,result.ids);
    if(wards.size){
      const broken=effect.target?.link&&wards.get(result.ids[0])?.passes===false;
      const keep=id=>!broken&&wards.get(id)?.passes!==false;
      const ids=result.ids.filter(keep),cover=result.cover.filter((_,i)=>keep(result.ids[i]));
      const events=ids.length?resolve(s,q,effect,{...result,ids,cover},draw,auraScene):[];
      return result.ids.map(id=>{
        const sanctuary=wards.get(id);
        if(!keep(id))return sanctuary?{id,sanctuary,negated:true}:{id,skipped:'lost-origin'};
        const event=events.find(e=>e.id===id);
        return sanctuary?{...event,sanctuary}:event;
      });
    }
  }
  return resolve(s,q,effect,result,draw,auraScene);
}
function resolve(s,q,effect,result,draw,auraScene){
  function score(id,cover,disadvantage=false){
    const key=effect.save.ability,dc=effect.dc;
    if(!hasAuras(s))return {save:save(s,id,key,dc,cover,draw,disadvantage)};
    const outcome=require('../spell-levels/5/circle-of-power.cjs').save(s,auraScene,id,
      {key,dc,cover,magical:true,half:!!effect.save.half,causes:causes(effect),disadvantage},draw);
    return outcome.negated?outcome:{save:outcome.save};
  }
  if(effect.hold)return hold(s,q,effect,result,score);
  if(ongoing.has(q.id)){
    validate(s,q,effect,result);
    const id=result.ids[0],ability=effect.save.ability,instance=s.revision+1;
    const d=effect.damage;
    const part=d&&{type:d.type,...Roll.dice(draw,d.sides,d.count)};
    const event={id,...score(id,result.cover[0])};
    const source={spell:q.id,caster:q.actor,target:id,rank:q.rank,instance,ability,dc:effect.dc,
      concentration:true,start:s.clock,until:s.clock+effect.seconds};
    if(!event.save.passes){
      if(effect.repeat.condition){
        event.conditionId=q.id+'-'+instance+'-'+id;
        Object.assign(source,{condition:effect.repeat.condition,conditionId:event.conditionId});
      }
      s.effects.push(source);
    }
    if(q.id===immolation.id&&!event.negated)burn(s,event,source,part,draw);
    return [event];
  }
  const blight=q.id==='blight'?blightTarget(s,result.ids):null;
  if(blight?.immune)return [{id:result.ids[0],immune:true}];
  function packet(d){
    const flat=Roll.damageFlat(q.id,q.rank,d);
    // Maximum damage against a plant has no corresponding random draws.
    if(blight?.plant)return {type:d.type,values:[],sum:d.count*d.sides,maximum:true};
    return {type:d.type,...Roll.dice(draw,d.sides,d.count,flat)};
  }
  const part=Array.isArray(effect.damage)?effect.damage.map(packet):packet(effect.damage);
  // Score all targets from the initial state. A failed concentration check
  // during damage must not retroactively change any simultaneous saving throw.
  const events=result.ids.map((id,i)=>({id,...score(id,result.cover[i],blight?.plant)}));
  for(const event of events)if(event.save.passes&&!effect.save.half)event.negated=true;
  simultaneous(s,events,part,auraScene,draw);
  for(const id of result.ignite??[])if(ignite(s.units[id]))events.push({id,ignited:true});
  return events;
}

function hold(s,q,effect,result,score){
  const instance=s.revision+1,ability=effect.save.ability,condition=effect.hold.condition;
  const events=result.ids.map(id=>s.units[id].type===effect.hold.exclude?
    {id,immune:true}:{id,...score(id,0)});
  for(const e of events){
    const target=e.id;
    if(e.immune||e.save.passes)continue;
    if(Conditions.immunities(s,target).has(condition)||Conditions.prevents(s,target,condition,true)){e.immune=true;continue}
    e.conditionId=q.id+'-'+instance+'-'+target;
    s.effects.push({spell:q.id,caster:q.actor,target,instance,concentration:true,rank:q.rank,
      condition,conditionId:e.conditionId,dc:effect.dc,ability,start:s.clock,until:s.clock+effect.seconds});
  }
  // Losing concentration on a simultaneous effect cannot reorder the saves.
  for(const e of events)if(e.conditionId&&s.casters[e.id])Focus.release(s,e.id);
  return events;
}
// Called by a trusted end-of-turn scheduler with its increasing turn number.
// This never advances initiative or wall time. A duplicate event cannot reroll.
function due(s,actor){
  return s.effects.filter(e=>e.target===actor&&(['hold-person','hold-monster'].includes(e.spell)||
    (['cause-fear','tashas-hideous-laughter'].includes(e.spell)&&!s.units[actor].dead)||
    ((ongoing.has(e.spell)||['blindness-deafness','power-word-pain'].includes(e.spell))&&!s.units[actor].dead))&&
    Conditions.inTime(s,e)&&!e.suppressed);
}
function repeat(s,event,draw,auraScene){
  const {revision,actor,turn}=event;
  check(event.kind==='repeat-save'&&s.revision===revision&&s.turn.active===actor&&
    Number.isSafeInteger(turn)&&turn>(s.saveTurns?.[actor]??-1)&&!s.turn.prompt&&!s.pending&&!s.interrupt);
  const next=structuredClone(s);
  const active=due(next,actor);
  check(active.length>0);
  const rolls=[],results=[];
  const roll=sides=>{
    const value=draw(sides,rolls.length);
    rolls.push({sides,value});
    return value;
  };
  for(const e of active){
    if((ongoing.has(e.spell)||['blindness-deafness','power-word-pain'].includes(e.spell))&&next.units[actor].dead)continue;
    const protectedFear=e.spell==='cause-fear'&&
      require('../spell-build/integration/durations-events.cjs').saveAdvantage(next,actor,e.conditionId);
    const result=protectedFear?Combat.save(next,actor,e.ability,e.dc,roll,auraScene,[e.condition],true):
      hasAuras(next)?require('../spell-levels/5/circle-of-power.cjs').save(next,auraScene,actor,
      {key:e.ability,dc:e.dc,cover:0,magical:true,half:false,causes:e.condition?[e.condition]:[]},roll).save:
      save(next,actor,e.ability,e.dc,0,roll);
    const outcome=!e.conditionId?{instance:e.instance,save:result}:
      {instance:e.instance,conditionId:e.conditionId,save:result};
    if(result.passes)endSource(next,e);
    else if(ongoing.has(e.spell)){
      const d=ongoing.get(e.spell).spec(e).repeat.damage;
      outcome.id=actor;
      const part={type:d.type,...Roll.dice(roll,d.sides,d.count)};
      if(e.spell===immolation.id)burn(next,outcome,e,part,roll);
      else damage(next,outcome,part,{},roll);
    }
    results.push(outcome);
  }
  next.saveTurns={...s.saveTurns,[actor]:turn};
  next.lastRepeat={actor,turn,rolls,results};
  next.revision++;
  return next;
}
module.exports={validate,apply,save,repeat,due,hasAuras,measure};
