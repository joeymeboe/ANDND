'use strict';
// Offline witnessed outcomes. A temporary surge is never added to learning.
// Bind by the reviewed source ID and read the effect from its actual mode.
const M=require('../character-build/mystic/index.cjs');
const {surges}=require('../character-build/mystic/expansion/tables.cjs');
const R=require('../spell-engine/rolls.cjs');
const {check,key,integer}=require('../rules-expansion/record.cjs');
const {distance}=require('../spell-world/geometry.cjs');
const same=require('node:util').isDeepStrictEqual;
const reactions=require('./n61-reactions.cjs');
const modes=new Map();
for(const discipline of M.powers.disciplines)for(const m of discipline.modes)if(m.effect)modes.set(m.id,m);
const bindings={
  1:null,2:null,6:['blur-of-motion','rapid-step','agile-defense'],7:'ogre-form',8:'miniature-form',9:'steel-hide',10:'psychic-speech',13:'feat-of-strength',
  14:'fire-form',15:'punishing-fury',17:'precognitive-hunch',18:['tough-hide','flight'],22:'exp-regrowth',23:null,24:null,
  25:'cloak-of-air',26:'aura-of-victory',27:'detonation',29:'exp-twist-of-fate',31:'exp-sharpened-steel',
  32:'exp-titans-rage',33:'exp-bestial-speech',37:'dolorous-mind',38:'exp-time-stop',39:['assess-foe','view-aura'],43:null,45:'environmental-adaptation',46:'exp-hubris',48:null
};
const ids=Object.keys(bindings).map(Number);
for(const n of ids){
  const {roll,effect:e}=surges[n-1],expected=bindings[n];
  check(roll===n);
  if(expected===null)continue;
  const list=e.grants??e.randomGrant??[e.cast];
  check(same(list,[expected].flat())&&list.every(id=>modes.has(id)));
}
const get=(s,k,id)=>s.buffs.find(b=>b.target===k&&b.mode===id);
const del=(s,b)=>s.buffs=s.buffs.filter(x=>x!==b);
const live=(s,k)=>key(k)&&Object.hasOwn(s.units,k)&&s.units[k].hp>0&&!get(s,k,'exp-time-stop');
const incapacitated=(s,k)=>get(s,k,'dolorous-mind')||get(s,k,'exp-time-stop');
const sight=(s,k)=>!!get(s,k,'precognitive-hunch');
function apply(s,k,id,duration,source){
  check(!get(s,k,id));
  const b={target:k,source,mode:id};
  if(duration==='next-turn-start')b.untilStart=s.turn+1;
  else if(Number.isInteger(duration))b.until=s.clock+duration;
  else if(duration==='long-rest')b.rest=true;
  else{check(/^\d+-turns?$/.test(duration));b.turns=parseInt(duration,10)}
  s.buffs.push(b);
  return structuredClone(b);
}
function point(p){check(p&&[p.q,p.r,p.z].every(Number.isSafeInteger));return p}
function group(s,row,event,origin=s.units[s.owner].position){
  check(event.groupApproved===true);
  const ids=Object.keys(s.units).filter(k=>live(s,k)&&
    (row.kind!=='allies'||s.units[k].side==='ally')&&(row.kind!=='enemies'||s.units[k].side==='enemy')&&distance(point(origin),point(s.units[k].position))<=row.radius);
  check(ids.length&&same(ids,event.targets));
  return ids;
}
function damage(u,type,sum,half=false){
  const hit=R.damage(u,[{type,sum}],{savedHalf:half});
  check(!hit.death);
  u.hp=hit.afterHP;u.temp=hit.afterTemp;
  return hit;
}
function resolve(s,row,event,draw,dc){
  const k=s.owner,u=s.units[k],n=row.roll;
  const mode=n===18?event.choice:bindings[n];
  if(n===18)check(bindings[n].includes(mode));
  const grant=modes.get(mode);
  if(n===1){
    check(!s.repeat&&row.effect.surgesPerTick===1&&same(row.effect.excludeRolls,[1]));
    s.repeat=parseInt(row.duration,10);
    return {repeat:s.repeat};
  }
  if(n===6){
    check(modes.get('agile-defense').effect.grant==='dodge'&&modes.get('blur-of-motion').duration==='turn-end');
    return {statuses:[apply(s,k,'blur-of-motion','1-turn',row.id),apply(s,k,'rapid-step','1-turn',row.id),
      apply(s,k,'agile-defense','1-turn',row.id)]};
  }
  if(n===38){
    check(grant.effect.autoFail===u.side&&!u.concentration);
    const status=apply(s,k,mode,'1-turn',row.id);
    get(s,k,mode).returnStart=true;
    return {automatic:true,status};
  }
  if(n===27){
    const {target,effect:e}=grant;
    check(event.centerApproved===true&&distance(point(event.center),point(u.position))===0);
    const ids=group(s,target,event,event.center),d=e.damage;
    const roll=R.dice(draw,d.sides,d.count);
    const affected=ids.map(id=>{
      const t=s.units[id];
      check(!t.concentration&&!sight(s,id)&&!get(s,id,'comforting-aura')&&!get(s,id,'exp-twist-of-fate')&&!s.buffs.some(b=>b.target===id&&b.condition==='asleep'));
      const save=R.resolve({kind:'save',dc,mod:t.saves[e.save]},draw);
      const hit=damage(t,d.type,roll.sum,save.passes);
      if(!save.passes&&!t.conditionImmune?.includes(e.condition))
        t.conditions=[...new Set([...(t.conditions??[]),e.condition])];
      return {id,save,hit};
    });
    return {roll,affected};
  }
  const targets=row.target.kind==='self'?[k]:group(s,row.target,event);
  if(n===2)return reactions.command(s,targets,row,event,draw,apply,modes);
  if(n===15)return reactions.riot(s,targets,row,draw,dc,apply,modes);
  if(n===39){
    check(event.sightApproved===true);
    const statuses=targets.map(id=>apply(s,id,'view-aura',row.duration,row.id));
    return {statuses,assessed:targets.map(id=>{
      const {hp,immune,resist,vulnerable}=s.units[id];
      check([immune,resist,vulnerable].every(a=>Array.isArray(a)&&a.every(key)));
      return {id,hp,immune:immune.slice(),resist:resist.slice(),vulnerable:vulnerable.slice()};
    })};
  }
  if(n===48){
    // Host has verified no immediate repeat-save window is pending.
    check(event.noDueSaves===true);
    const statuses=[];
    for(const id of targets){
      const v=s.units[id];check(!v.temp&&!v.conditions?.length&&!s.buffs.some(b=>b.target===id));
      v.temp=row.effect.temp;
      for(const g of row.effect.grants){
        check(modes.has(g.id));
        statuses.push(apply(s,id,g.id,g.turns+'-turns',row.id));
      }
    }
    return {statuses,temp:row.effect.temp};
  }
  if(n===43){
    // A host must settle directions and every traversed cell, including
    // the central subject. No extrapolation through another unit or wall.
    check(event.pathsApproved===true&&Object.keys(event.paths).length===targets.length);
    const positions=new Set(Object.values(s.units).map(v=>JSON.stringify([v.position.q,v.position.r,v.position.z])));
    for(const id of targets){
      const path=event.paths[id],start=s.units[id].position;
      check(path.length===row.effect.push/5);
      const dx=path[0].q-start.q,dy=path[0].r-start.r;
      check(Math.abs(dx)+Math.abs(dy)===1);
      if(id!==k)check(distance(start,u.position)<distance(path.at(-1),u.position));
      path.forEach((pos,i)=>{
        point(pos);
        const cell=JSON.stringify([pos.q,pos.r,pos.z]);
        check(!positions.has(cell)&&pos.z===start.z&&pos.q===start.q+dx*(i+1)&&pos.r===start.r+dy*(i+1));
        positions.add(cell);
      });
    }
    for(const id of targets)s.units[id].position=structuredClone(event.paths[id].at(-1));
    return {moved:targets};
  }
  let initialSave;
  if(n===37){
    const e=grant.effect;
    if(u.conditionImmune?.includes(e.condition))return {immune:true};
    const save=R.resolve({kind:'save',mod:u.saves[e.save],dc},draw);
    if(save.passes)return {save};
    initialSave=save;
  }
  const duration=row.duration==='instant'?grant.duration:row.duration;
  return {...(initialSave?{save:initialSave}:{}),statuses:targets.map(id=>{
    const v=s.units[id];
    if(n===7||n===8){
      check(!get(s,id,n===7?'miniature-form':'ogre-form')&&event.spaceApproved===true);
      if(n===7){
        check(!v.temp);
        v.temp=grant.effect.temp;
      }
    }
    if(n===29)check(!get(s,id,'time-immunity'));
    if(n===31)check(!get(s,id,'steel-cooldown'));
    if(n===22)check(event.noRecentAcidOrFire===true);
    return apply(s,id,mode??row.id,duration,row.id);
  })};
}
const events=['rested','language','environment','form','swap','victory-aura','regrow','hubris',
  'dismiss-form','half-save','read-aura','wind-return','end-rage','swift-move','riot-reactions'];
function end(s,o){
  const rage=get(s,s.owner,'exp-titans-rage');
  if(rage){
    check(o.turnVerified===true&&typeof o.attackedHostile==='boolean'&&typeof o.damageTaken==='boolean');
    if(!s.units[s.owner].hp||!(o.attackedHostile||o.damageTaken))del(s,rage);
  }
  s.buffs=s.buffs.filter(b=>!['blur-of-motion','rapid-step'].includes(b.mode));
}
function tick(s,o,draw,dc){
  const k=o.target,u=s.units[k],depression=get(s,k,'dolorous-mind');
  if(live(s,k)){
    const fire=modes.get('fire-form');
    const adjacent=s.buffs.some(b=>b.mode===fire.id&&b.target!==k&&live(s,b.target)&&
      distance(point(s.units[b.target].position),point(u.position))<=fire.target.range);
    if(adjacent){
      check(o.auraApproved===true&&!s.buffs.some(b=>b.target===k&&b.condition==='asleep'));
      const d=fire.effect.tick.damage;
      damage(u,d.type,R.dice(draw,d.sides,d.count).sum);
    }
  }
  if(get(s,k,'ogre-form')?.turns===1)u.temp=0;
  if(get(s,k,'agile-defense'))get(s,k,'agile-defense').turns=2;
  if(get(s,k,'exp-time-stop')?.returnStart)get(s,k,'exp-time-stop').turns=2;
  if(depression&&depression.turns>1){
    const save=R.resolve({kind:'save',mod:u.saves.cha,dc},draw);
    if(save.passes)del(s,depression);
  }
  // Add the immunity after the original tick, never decrement it on birth.
  return ['exp-twist-of-fate','exp-sharpened-steel'].filter(id=>get(s,k,id)?.turns===1);
}
function afterTick(s,o,expired){
  for(const id of expired)apply(s,o.target,id==='exp-twist-of-fate'?'time-immunity':'steel-cooldown','1-turn',id);
}
function mood(s,o){
  s.buffs=s.buffs.filter(b=>!b.untilStart||b.untilStart>s.turn);
  const b=get(s,s.owner,'exp-surge-mood-swings');
  const dodge=get(s,s.owner,'agile-defense');
  if(dodge)del(s,dodge);
  const away=get(s,s.owner,'exp-time-stop');
  if(away?.returnStart)del(s,away);
  if(!b)return;
  check(o.moodApproved===true&&integer(o.mood,0,1));
  b.mood=o.mood;
}
function roll(s,o){
  const k=o.source,attack=o.type==='attack',checkRoll=o.type==='check';
  check(live(s,k)&&(o.type==='save'||!incapacitated(s,k)));
  if(attack)check(live(s,o.target));
  const force=get(s,k,'feat-of-strength'),mini=get(s,k,'miniature-form');
  const hunch=modes.get('precognitive-hunch').effect;
  if(force&&checkRoll)check(key(o.ability));
  if(mini&&checkRoll)check(key(o.skill));
  const rage=get(s,k,'exp-titans-rage');
  if(rage&&!attack)check(key(o.ability));
  const strength=rage&&!attack&&o.ability==='str';
  if(strength)check(integer(o.strMod,-5,10)&&integer(o.intMod,-5,10)&&o.substituteApproved===true);
  const dodge=get(s,attack?o.target:k,'agile-defense');
  if(dodge&&(attack||o.type==='save'))check(o.canDodge===true&&(attack?o.canSeeAttacker===true:key(o.ability)));
  const mod=(strength?o.intMod-o.strMod:0)+(force&&checkRoll&&o.ability==='str'?modes.get(force.mode).effect.strChecks:0)+
    (mini&&checkRoll&&o.skill==='stealth'?modes.get(mini.mode).effect.stealthBonus:0);
  const bonus=sight(s,k)&&hunch.rolls.includes(o.type)?[hunch.bonus.sides]:[];
  if(o.type==='save'&&get(s,k,'comforting-aura'))bonus.push(modes.get('comforting-aura').effect.saveBonus.sides);
  const read=checkRoll&&o.subject&&get(s,o.subject,'view-aura')&&s.owner===k;
  if(read)check(o.visible===true&&key(o.ability));
  const insight=read&&(o.ability==='cha'||o.ability==='wis'&&o.skill==='insight');
  const m=get(s,k,'exp-surge-mood-swings');
  const style=m?.mood===undefined?null:surges[23].effect.random[m.mood].attack;
  const armor=attack&&get(s,o.target,'tough-hide');
  const sharp=attack&&get(s,k,'exp-sharpened-steel');
  if(sharp)check(typeof o.weapon==='boolean');
  const commanded=attack&&s.units[k].side==='ally'&&get(s,o.target,'commanders-sight');
  return {bonus,mod,crit:!!(sharp&&o.weapon),ac:armor?modes.get(armor.mode).effect.acBonus:0,
    advantage:Number(attack?!!commanded||style==='advantage':!!strength||!!(dodge&&o.type==='save'&&o.ability==='dex')||!!insight||o.type==='save'&&!!get(s,k,'exp-twist-of-fate')),
    disadvantage:Number(!!(rage&&o.type==='save'&&o.concentration)||!!(attack&&(dodge||style==='disadvantage'||get(s,o.target,'cloak-of-air')||get(s,o.target,'exp-twist-of-fate'))))};
}
function critical(s,k,result){
  const b=get(s,k,'exp-sharpened-steel');
  check(b);
  result.crit=true;result.passes=true;
  // Keep the original cooldown clock, but no second automatic critical.
  b.mode='steel-cooldown';
}
function hit(s,o,draw){
  const v=s.units[o.target],k=o.source;
  check(live(s,k)&&live(s,o.target)&&!incapacitated(s,k));
  check(!s.buffs.some(b=>b.target===o.target&&b.condition==='asleep'));
  const steel=get(s,o.target,'steel-hide');
  const rage=get(s,o.target,'exp-titans-rage'),fury=o.melee&&get(s,k,'exp-titans-rage');
  const effect=modes.get('exp-titans-rage').effect;
  const amount=o.amount+(fury?effect.meleeDamage:0);
  const resist=[...(steel?modes.get(steel.mode).effect.resist:[]),...(rage?effect.resistance:[])];
  if(o.weapon&&o.melee&&get(s,k,'ogre-form')){
    check(typeof o.critical==='boolean');
    const d=modes.get('ogre-form').effect.meleeWeaponBonus.damage;
    const bonus=R.dice(draw,d.sides,d.count,0,o.critical).sum;
    const t={...v,resist:[...new Set([...(v.resist??[]),...resist])]};
    const hit=R.damage(t,[{type:o.type,sum:amount},{type:d.type,sum:bonus}]);
    check(!hit.death);v.hp=hit.afterHP;v.temp=hit.afterTemp;return {hit};
  }
  if(!steel&&!rage&&!fury)return null;
  const t={...v,resist:[...new Set([...(v.resist??[]),...resist])]};
  const result=damage(t,o.type,amount);
  if(rage&&!t.hp)del(s,rage);
  v.hp=t.hp;v.temp=t.temp;return {hit:result};
}
function observe(s,o,draw,dc,level){
  const k=o.target,v=s.units[k],actor=s.owner;
  check(live(s,k)&&!Object.hasOwn(s,'omens'));
  const has=id=>get(s,k,id);
  switch(o.kind){
    case 'riot-reactions':return reactions.respond(s,o,draw,modes);
    case 'end-rage':{
      const b=has('exp-titans-rage');check(b&&k===actor&&s.active);del(s,b);return {ended:b.mode};
    }
    case 'swift-move':{
      const rapid=has('rapid-step'),rage=has('exp-titans-rage');
      check((rapid||rage)&&s.active&&k===actor&&!incapacitated(s,k)&&o.routeApproved===true&&
        integer(o.speed,1,500)&&integer(o.feet,1,500)&&!s.buffs.some(b=>b.target===k&&b.speed));
      const speed=o.speed+(rapid?surges[5].effect.extraFeet:0)+(rage?modes.get(rage.mode).effect.speed:0);
      check(o.feet<=speed&&o.remainingApproved===true&&distance(point(v.position),point(o.to))===o.feet&&
        !Object.values(s.units).some(u=>distance(point(u.position),o.to)===0));
      v.position=structuredClone(o.to);
      return {speed,invisibleDuringMove:!!has('blur-of-motion')};
    }
    case 'read-aura':{
      check(has('view-aura')&&o.visible===true&&o.authorized===true&&
        typeof o.magicOrPsionics==='boolean'&&key(o.emotion));
      return {hp:v.hp,magicOrPsionics:o.magicOrPsionics,emotion:o.emotion};
    }
    case 'wind-return':{
      const prior=s.entries.at(-1),b=has('cloak-of-air');
      check(b&&prior?.result.wind&&prior.result.wind.target===k&&o.visible===true&&o.reactionApproved===true&&
        o.source===prior.result.wind.source&&o.source!==k&&live(s,o.source)&&!incapacitated(s,k)&&
        b.last!==(v.ticks??0)&&!o.advantage);
      if(k===actor){check(s.reaction);s.reaction=false}
      b.last=v.ticks??0;
      const roll=R.resolve({kind:'attack',dc:o.ac,mod:prior.result.wind.mod,
        disadvantage:Number(!!get(s,o.source,'cloak-of-air'))},draw);
      const result={roll,target:o.source};
      if(roll.passes){
        check(o.confirmedDamage===true&&integer(o.amount,1,10000)&&key(o.type));
        result.hit=damage(s.units[o.source],o.type,o.amount);
      }
      return result;
    }
    case 'rested':
      check(!Object.hasOwn(s,'omens')&&k===actor&&!s.active&&o.complete===true&&o.long===true);
      s.buffs=s.buffs.filter(b=>b.target!==actor||!b.rest);s.psi=s.maxPsi;
      return {psi:s.psi};
    case 'language':{
      const b=has('psychic-speech')??has('exp-bestial-speech');check(b);
      const e=modes.get(b.mode).effect;
      if(e.understandAndSpeak){check(o.recipient==='beast');return {understand:true,speak:true}}
      check(e.understand.includes(o.medium));return {understand:true,speak:o.recipient===e.understoodBy};
    }
    case 'environment':
      check(has('environmental-adaptation')&&modes.get('environmental-adaptation').effect.ignoreEnvironment.includes(o.exposure));
      return {ignore:true,damageProtection:false};
    case 'form':{
      const b=has('miniature-form')??has('ogre-form')??has('flight')??has('exp-surge-mood-swings');check(b);
      const e=modes.get(b.mode)?.effect;
      if(e?.gapInches){check(integer(o.inches,e.gapInches,1000));return {size:e.size,fits:true}}
      if(e?.reachBonus){check(integer(o.reach,0,100));return {minimumSize:e.minimumSize,reach:o.reach+e.reachBonus}}
      check(integer(o.walk,0,500));
      if(e?.fly)return {fly:o.walk};
      check(integer(b.mood,0,1));return {speed:Math.floor(o.walk*surges[23].effect.random[b.mood].speedMultiplier)};
    }
    case 'dismiss-form':{
      const b=has('flight')??has('tough-hide');check(b&&k===actor&&s.active&&s.bonus&&!incapacitated(s,k));
      s.bonus=false;del(s,b);return {dismissed:b.mode};
    }
    case 'swap':{
      check(has('exp-surge-planar-anomaly')&&o.clear===true&&o.singleTarget===true&&
        surges[22].effect.swapPositionsWhenTargetedBy.includes(o.sourceKind)&&live(s,o.source)&&o.source!==k);
      const other=s.units[o.source];check(distance(point(other.position),point(v.position))>0);
      [other.position,v.position]=[v.position,other.position];return {swapped:[k,o.source]};
    }
    case 'victory-aura':{
      const e=modes.get('aura-of-victory').effect;
      check(has('aura-of-victory')&&o.visible===true&&o.fell===true&&key(o.foe)&&s.units[o.foe]?.side==='enemy'&&
        !s.units[o.foe].hp&&!s.claimed.includes(o.foe));
      const ids=group(s,{kind:'allies',radius:30},o);
      s.claimed.push(o.foe);
      for(const id of ids){check(!s.units[id].temp);s.units[id].temp=e.temp.perPsi*level}
      return {targets:ids,temp:e.temp.perPsi*level};
    }
    case 'regrow':{
      const b=has('exp-regrowth');
      check(b&&o.startApproved===true&&o.serial===(v.ticks??0)+1&&b.last!==o.serial&&o.noRecentAcidOrFire===true);
      b.last=o.serial;
      return {healed:R.heal(v,modes.get(b.mode).effect.turnStartHeal)};
    }
    case 'hubris':{
      const b=has('exp-hubris');
      check(b&&s.active&&b.last!==s.turn&&o.moved===true&&o.actionTaken===true&&k===actor);
      b.last=s.turn;
      const d=modes.get(b.mode).effect.damage;
      return damage(v,d.type,R.dice(draw,d.sides,d.count).sum);
    }
    case 'half-save':{
      check(!has('comforting-aura')&&!sight(s,k)&&has('exp-twist-of-fate')&&o.ability==='dex'&&o.half===true&&integer(o.amount,1,10000)&&key(o.type));
      const save=R.resolve({kind:'save',mod:v.saves.dex,dc:o.dc,advantage:1},draw);
      return {save,hit:damage(v,o.type,save.passes?0:o.amount,true)};
    }
    default:throw Error('Unbound event not adjudicated');
  }
}
module.exports={ids,events,end,resolve,observe,roll,hit,tick,afterTick,apply,get,del,mood,critical,live,incapacitated};
// Only a paid, learned mode or a reviewed automatic surge reaches apply().
const paidModes=['exp-twist-of-fate','exp-future-sight','exp-time-stop','restore-health'];
function quote(s,p,o){
  const k=s.owner,v=s.units[o.target],e=p.info.effect;
  check(o.targetApproved===true&&live(s,o.target)&&live(s,k)&&!incapacitated(s,k)&&s.active&&
    !s.units[k].incapacitated&&p.kind==='discipline'&&p.cost>0&&p.cost===o.cost&&paidModes.includes(p.mode)&&o.allowed===true&&
    !s.buffs.some(b=>b.target===k&&(b.condition==='asleep'||b.forbid?.includes('discipline'))));
  const free=s.buffs.some(b=>b.target===k&&(b.free?.includes('discipline')||b.free?.includes('psi')));
  const price=free?0:p.cost;
  check(s.psi>=price&&(p.timing==='action'?s.actions>0:p.timing==='bonus'?s.bonus:p.timing==='reaction'&&s.reaction));
  if(p.mode==='restore-health')
    check(o.inReach===true&&e.removeOne.includes(o.condition)&&v.conditions?.includes(o.condition));
  else if(p.mode==='exp-twist-of-fate')
    check(v.side==='ally'&&!get(s,o.target,'time-immunity')&&!get(s,o.target,p.mode));
  else if(p.mode==='exp-future-sight')
    check(o.target!==k&&v.side==='ally'&&o.incoming===true&&live(s,o.source)&&s.units[o.source].side==='enemy'&&
      o.plain===true&&Number.isSafeInteger(o.bonus)&&Number.isSafeInteger(o.ac)&&!s.buffs.some(b=>[o.target,o.source].includes(b.target)));
  else check(!get(s,o.target,'exp-twist-of-fate')&&!sight(s,o.target)&&!get(s,o.target,'comforting-aura')&&!v.concentration&&o.target!==k);
  return price;
}
function paid(s,p,o,draw,dc){
  const v=s.units[o.target],e=p.info.effect,price=quote(s,p,o);
  if(p.timing==='action')s.actions--;
  else if(p.timing==='bonus')s.bonus=false;
  else s.reaction=false;
  s.psi-=price;
  const result={paid:price,mode:p.mode,target:o.target};
  if(p.mode==='restore-health'){
    v.conditions.splice(v.conditions.indexOf(o.condition),1);result.removed=o.condition;
  }else if(p.mode==='exp-twist-of-fate'){
    result.status=apply(s,o.target,p.mode,p.info.duration,p.id);
  }else if(p.mode==='exp-future-sight'){
    result.attack=R.resolve({kind:'attack',dc:o.ac,mod:o.bonus,disadvantage:1},draw);
  }else{
    result.save=v.side===e.autoFail?{passes:false,automatic:true}:
      R.resolve({kind:'save',dc,mod:v.saves[e.save],disadvantage:Number(!!s.heightened)},draw);
    if(!result.save.passes)result.status=apply(s,o.target,p.mode,p.info.duration,p.id);
  }
  delete s.heightened;
  return result;
}
// Read-only descriptors for already witnessed offers. Never preview a
// future draw or send the host's private target, roll or geometry record.
function choices(s,actor,sheet,offers){
  if(actor!==s.owner||actor!==sheet.actor)return [];
  const out=[];
  for(const [offer,o] of Object.entries(offers)){
    if(!key(offer)||o.revision!==s.revision||o.verified!==true||o.kind!=='power'||o.actor!==actor||
       !paidModes.includes(o.mode))continue;
    try{
      const p=M.powers.preview(sheet,o);
      if(p.reasons.length||p.dependencies.length||p.concentration||p.requires.length||p.requiresMode)continue;
      const cost=quote(s,p,o);
      out.push({offer,actor,revision:s.revision,mode:p.mode,target:o.target,timing:p.timing,cost,
        ...(p.mode==='restore-health'?{condition:o.condition}:{})});
    }catch{continue}
  }
  return out;
}
module.exports.choices=choices;
module.exports.paidModes=paidModes;
module.exports.paid=paid;
