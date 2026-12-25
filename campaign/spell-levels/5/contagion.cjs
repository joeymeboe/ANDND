'use strict';
// PHB 2014 p. 227, corrected sequence. Only poison is present while the
// saves accumulate. A natural disease can begin at the third failure.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,named,series,Conditions,World}=require('../../dm-spell-instant.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const {sync}=require('../../spell-rulings/host.cjs');
const id='contagion',level=5,seconds=7*86400;
const target=Object.freeze({kind:'creature',range:5,sight:false});
const abilities={'blinding-sickness':'wis','filth-fever':'str','flesh-rot':'cha',
  mindfire:'int',seizure:'dex','slimy-doom':'con'};
const disease=x=>typeof x==='string'&&Object.hasOwn(abilities,x);
const integer=Number.isSafeInteger;
function spec(row){
  check(row.id===id&&row.level===level&&equal(row.casting,[[1,'action']])&&
    equal(row.range,['point','touch',null])&&equal(row.duration,[['timed','day',7]])&&
    row.components.join('')==='VS'&&!row.tags.includes('concentration')&&
    equal(row.saves,['constitution'])&&equal(row.attack,['M']));
  return {local:true,component:{verbal:true,somatic:true},target,focus:false,seconds};
}
function measure(s,q,scene,attack,dc){
  const offer=named(s,q);
  check(q.id===id&&q.actor===s.turn.active&&integer(q.rank)&&q.rank>=level&&q.rank<=7&&
    integer(attack)&&integer(dc)&&dc>0&&integer(s.clock)&&s.clock>=0&&integer(s.clock+seconds)&&
    !Object.hasOwn(q,'condition')&&!Object.hasOwn(q,'point')&&
    (!Object.hasOwn(offer,'delegated')||typeof offer.delegated==='boolean')&&
    (offer.delegated?disease(offer.disease):!Object.hasOwn(offer,'disease')));
  const frame=World.bind(scene,q.actor,target,q.targets);
  const key=q.targets[0],u=s.units[key],modifiers=s.attackModifiers?.[q.actor]?.[key];
  require('../../spell-engine/attacks.cjs').validate(s,q,frame.result);
  check(u.kind!=='object'&&integer(u.saves?.con)&&!s.effects.some(r=>
    r.spell===id&&r.target===key&&Conditions.inTime(s,r)));
  const immune=Conditions.immunities(s,key).has('poisoned');
  Object.assign(frame.result,{attack,dc,ac:u.ac,immune,modifiers:structuredClone(modifiers??null),
    positions:frame.positions,fallback:offer.delegated?offer.disease:null,stamp:offer.stamp,start:s.clock});
  return frame;
}
function bind(s,q,scene,components,grant,debit){
  check(s.revision===q.revision&&grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
  return measure(s,q,scene,grant.attack,grant.dc);
}
function finish(before,after,scene,result,draw){
  const c=completed(before,after),q=after.last.choice;
  check(c?.id===id&&!after.last.local&&before.clock===after.clock&&before.sceneStamp===after.sceneStamp&&
    equal(result,measure(before,q,scene,result.attack,result.dc).result));
  const next=structuredClone(after),die=series(next.last.rolls,draw);
  const event=require('../../spell-engine/attacks.cjs').attackOnly(next,q,{attack:result.attack},result,die);
  if(event.attack.passes){
    if(result.immune)event.immune=true;
    else{
      const conditionId=id+'-'+c.instance+'-'+event.id;
      check(!next.units[event.id].conditions?.some(r=>r.id===conditionId)&&
        !next.effects.some(r=>r.target===event.id&&r.conditionId===conditionId));
      next.effects.push({spell:id,caster:c.actor,target:event.id,rank:c.rank,instance:c.instance,
        concentration:false,start:next.clock,until:next.clock+seconds,dc:result.dc,
        condition:'poisoned',conditionId,passes:0,failures:0,
        ...(result.fallback?{delegated:true,choice:result.fallback}:{})});
      event.conditionId=conditionId;
    }
  }
  next.last.events=[event];next.last.local={id,instance:c.instance};
  return next;
}
function current(s,key){
  return s.effects.find(r=>r.spell===id&&r.target===key&&!r.suppressed&&Conditions.inTime(s,r));
}
function traits(s,key){
  const row=current(s,key);
  if(row?.condition!=='disease')return null;
  const name=row.disease,ability=abilities[name];
  check(disease(name));
  const immune=Conditions.immunities(s,key);
  return {disease:name,checkAbility:ability,saveAbility:name==='flesh-rot'?null:ability,
    attackAbility:['str','dex'].includes(ability)?ability:null,
    blinded:name==='blinding-sickness'&&!immune.has('blinded'),allVulnerable:name==='flesh-rot',
    confused:name==='mindfire',stunOnDamage:name==='slimy-doom',
    stunned:integer(row.stunnedUntil)&&s.turnNo<=row.stunnedUntil&&!immune.has('stunned')};
}
function attackDisadvantage(s,key,ability){
  check(['str','dex','con','int','wis','cha'].includes(ability));
  return Number(traits(s,key)?.attackAbility===ability);
}
// A natural disease can be cured while the spell sustaining it can still
// be dispelled. Neither a poison nor an unanswered choice is a disease.
function cure(s,key){
  s.effects=s.effects.filter(r=>!(r.spell===id&&r.target===key&&r.condition==='disease'&&r.naturalDisease));
}
function settle(r,name){
  check(disease(name));
  r.condition='disease';r.disease=name;r.naturalDisease=true;r.magical=true;
  delete r.awaitingDisease;
}
// Resume the already rolled third failure. Only the caster can choose.
function choose(s,e){
  sync(s,e);
  const row=current(s,e.target);
  check(e.kind==='choose-disease'&&e.reviewed===true&&row?.awaitingDisease===true&&row.failures===3&&
    row.instance===e.instance&&row.caster===e.actor&&s.casters[e.actor]?.actor===e.actor&&
    !s.focusSave&&!s.turn.prompt&&!s.review&&!s.interrupt);
  const next=structuredClone(s);
  settle(next.effects[s.effects.indexOf(row)],e.disease);
  next.lastContagion={kind:e.kind,actor:e.actor,target:e.target,instance:e.instance,disease:e.disease,rolls:[]};
  next.revision++;
  return next;
}
function stage(s,e,kind){
  sync(s,e);
  const row=current(s,e.actor);
  check(e.kind===kind&&e.reviewed===true&&row&&e.caster===row.caster&&row.instance===e.instance&&
    !s.units[e.actor].dead&&integer(e.turn)&&e.turn>=0&&s.turnNo===e.turn&&
    (kind==='damage'||s.turn.active===e.actor)&&!s.focusSave&&!s.turn.prompt&&!s.review&&!s.interrupt);
  const next=structuredClone(s),rolls=[];
  next.lastContagion={kind,actor:e.actor,caster:e.caster,instance:e.instance,turn:e.turn,rolls};
  next.revision++;
  return {next,r:next.effects[s.effects.indexOf(row)],event:next.lastContagion};
}
function endTurn(s,e,draw,scene){
  const {next,r,event}=stage(s,e,'end-turn');
  if(r.condition==='disease'){
    check(r.disease==='slimy-doom'&&r.stunnedUntil===e.turn);
    delete r.stunnedUntil;return next;
  }
  check(r.condition==='poisoned'&&(r.lastSaveTurn??-1)<e.turn&&
    !Conditions.immunities(s,e.actor).has('poisoned')&&integer(s.units[e.actor].saves?.con));
  // The victim's save never chooses a disease for the caster.
  check(!Object.hasOwn(e,'disease')&&(!Object.hasOwn(e,'freshChoice')||
    r.failures===2&&typeof e.freshChoice==='boolean'));
  // Save penalties spend the staged effects, never the input journal.
  const {save}=require('./circle-of-power.cjs').save({...s,effects:next.effects},scene,e.actor,
    {key:'con',dc:r.dc,cover:0,magical:true,half:false,causes:['poisoned']},series(event.rolls,draw));
  r.lastSaveTurn=e.turn;r[save.passes?'passes':'failures']++;
  Object.assign(event,{save,passes:r.passes,failures:r.failures});
  if(r.passes===3)next.effects.splice(next.effects.indexOf(r),1);
  else if(r.failures===3){
    const blocked=Conditions.immunities(s,e.actor).has('disease')||
      require('../4/aura-of-purity.cjs').prevents(s,scene,e.actor,'disease');
    if(blocked){event.prevented=true;next.effects.splice(next.effects.indexOf(r),1)}
    else{
      const fallback=r.delegated===true&&!e.freshChoice?r.choice:null;
      delete r.choice;delete r.delegated;delete r.condition;
      if(fallback){settle(r,fallback);event.disease=fallback}
      else{r.awaitingDisease=true;event.awaitingDisease=true}
    }
  }
  return next;
}
// Host-only hooks. Report the random direction face or attack requirement.
// Target selection, routes and attacks belong to the encounter scheduler.
function confusion(s,e,draw){
  const {next,r,event}=stage(s,e,'start-turn');
  check(e.combat===true&&r.disease==='mindfire'&&r.lastSaveTurn<e.turn&&(r.lastConfusion??-1)<e.turn);
  const die=series(event.rolls,draw),roll=die(10);
  r.lastConfusion=e.turn;event.reactions=false;
  event.behavior=roll===1?'random-movement':roll<=6?'idle':roll<=8?'random-melee':'ordinary';
  if(roll===1)event.directionFace=die(8);
  return next;
}
function stun(s,e){
  const {next,r,event}=stage(s,e,'damage');
  check(r.disease==='slimy-doom'&&integer(e.amount)&&e.amount>0&&integer(e.serial)&&
    e.serial>(r.lastDamage??-1)&&integer(e.nextTurn)&&e.nextTurn>e.turn);
  r.lastDamage=e.serial;
  event.stunned=!Conditions.immunities(s,e.actor).has('stunned');
  if(event.stunned){
    r.stunnedUntil=e.nextTurn;
    if(s.casters[e.actor])require('../../spell-focus.cjs').release(next,e.actor);
  }
  return require('../../spell-engine/links.cjs').reconcile(s,next);
}
module.exports=Object.freeze({id,level,kind:'local-effect',spec,bind,finish,endTurn,choose,traits,cure,
  attackDisadvantage,confusion,stun});
