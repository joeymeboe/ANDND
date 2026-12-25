'use strict';
const Pools=require('../spell-build/integration/pools-events.cjs');
const Duration=require('../spell-build/integration/durations-events.cjs');
const Combat=require('../spell-build/integration/combat-hooks.cjs');
// Trusted, per-edition handler modules. No dynamic loading from a save or UI.
const Conditions=require('./conditions.cjs');
const {distance}=require('../spell-world/geometry.cjs');
const Roll=require('./rolls.cjs');
const {onHit}=require('../spell-world/ignition.cjs');
const Support=require('../spell-support.cjs');
const Focus=require('../spell-focus.cjs');
const Bane=require('../spell-levels/4/elemental-bane.cjs');
const Invisible=require('../spell-levels/4/greater-invisibility.cjs');
function check(ok){if(!ok)throw Error('Invalid spell attack.')}
// A known cell or an unobstructed ray says nothing about the other
// observer's senses. Use only the host's ordered pair of effective modifiers.
function visibility(s,actor,target){
  if(actor===target)return null;
  const from=Invisible.invisible(s,actor),to=Invisible.invisible(s,target);
  if(!from&&!to)return null;
  const {advantage,disadvantage,baseline}=s.attackModifiers?.[actor]?.[target]??{};
  // A plain Invisible.modifiers pair has no independent benefit in the
  // affected direction. A combined total needs the host's underlying counts.
  for(const [key,total,hidden] of [['advantage',advantage,from],['disadvantage',disadvantage,to]]){
    const base=baseline===undefined?(hidden?0:total):baseline?.[key];
    check(Number.isSafeInteger(total)&&Number.isSafeInteger(base)&&base>=0&&
      total>=base&&total-base<=Number(hidden));
  }
  return {advantage:from&&Invisible.tracked(s,target,actor)?baseline?.advantage??0:advantage,
    disadvantage:to&&Invisible.tracked(s,actor,target)?baseline?.disadvantage??0:disadvantage,
    ...(baseline===undefined?{}:{
    baseline:{advantage:baseline.advantage,disadvantage:baseline.disadvantage}
  })};
}
// One ray can break concentration on a different ray's target or attacker.
// Retire only the direction that lost the effect, including for carried items.
function restoreModifiers(s,after,modifiers=s.attackModifiers){
  const ended=id=>Invisible.invisible(s,id)&&!Invisible.invisible(after,id);
  const began=id=>!Invisible.invisible(s,id)&&Invisible.invisible(after,id);
  for(const [from,targets] of Object.entries(modifiers??{})){
    for(const [to,pair] of Object.entries(targets)){
      if(from===to)continue;
      // A newly hidden combatant needs fresh observer-specific evidence.
      if(began(from)||began(to)){delete targets[to];continue}
      const attacker=ended(from),target=ended(to);
      if(attacker||target)targets[to]={...pair,
        ...(attacker?{advantage:pair.baseline?.advantage??0}:{}),
        ...(target?{disadvantage:pair.baseline?.disadvantage??0}:{})};
    }
  }
}
function reveal(s,actor,kind){
  if(!s.effects.some(r=>r.spell==='invisibility'&&r.target===actor))return;
  const old=s.attackModifiers?structuredClone(s):null;
  if(require('../spell-levels/2/invisibility.cjs').reveal(s,{actor,kind})&&old)
    restoreModifiers(old,s,s.attackModifiers);
}
function validate(s,q,result){
  check(q.condition===undefined&&result.ids.length>0&&!Conditions.active(s,q.actor,'gaseous-form')&&
    !Conditions.traits(s,q.actor).noAttack);
  const charms=Conditions.list(s,q.actor).filter(c=>c.kind==='charmed');
  const observers=result.ids.map(id=>{
    check(!charms.some(c=>c.caster===id));
    const t=s.units[id];
    check(t&&!t.dead&&Number.isSafeInteger(t.ac)&&Number.isSafeInteger(t.hp)&&
      Number.isSafeInteger(t.maxHp)&&t.maxHp>0&&t.hp>=0&&t.hp<=t.maxHp);
    const pair=visibility(s,q.actor,id);
    const blur=Conditions.active(s,id,'blur')&&require('../spell-levels/2/blur.cjs').observe(s,q.actor,id);
    const mirror=Conditions.active(s,id,'mirror-image')&&require('../spell-levels/2/mirror-image.cjs').observe(s,q.actor,id);
    return blur||mirror?{pair,blur,mirror}:pair;
  });
  if(observers.some(Boolean))return observers;
}
// A concentration save is part of the same operation as its damage source.
// Only transfer its effects and dice, never a second decision revision.
function concentration(s,id,amount,draw){
  if(!s.casters[id]||!amount)return null;
  const active=Focus.current(s,id);
  if(!active)return null;
  const lost=Conditions.traits(s,id).incapacitated;
  const event={revision:s.revision,actor:id,instance:active.instance,
    ...(lost?{reason:'incapacitated'}:{reason:'damage',damage:amount})};
  const after=Focus.stage(s,event,draw);
  if([Invisible.id,'invisibility'].includes(active.spell)&&after.lastFocus.ended)restoreModifiers(s,after);
  s.effects=after.effects;
  if(s.areas)s.areas=after.areas;
  if(active.held)s.turn=after.turn;
  if(s.pending)s.pending=after.pending;
  return after.lastFocus;
}
function strike(s,q,effect,id,cover,draw,advantage){
  const u=s.units[id];
  const ward=Combat.guard(s,q.actor,id,draw,effect.scene);
  if(ward&&!ward.passes)return {id,sanctuary:ward,attack:{passes:false,crit:false,die:[],kept:null}};
  Combat.hostile(s,q.actor,[id],true);
  const bonus=Support.benefits(s,q.actor,'attack').includes('bless')?[4]:[];
  const mirror=Conditions.active(s,id,'mirror-image')&&require('../spell-levels/2/mirror-image.cjs');
  const redirect=mirror&&mirror.redirect(s,q.actor,id,draw);
  const duplicate=!!redirect?.redirected;
  const blur=!duplicate&&Conditions.active(s,id,'blur')?
    require('../spell-levels/2/blur.cjs').disadvantage(s,q.actor,id):0;
  const actual=Duration.armor(s,id,u.ac)+(Conditions.active(s,id,'shield')?5:0)+Number(Conditions.bonded(s,id))+(Support.benefits(s,id,'ac').includes('shield-of-faith')?2:0)+
    (Conditions.active(s,id,'haste')?2:0)-(Conditions.active(s,id,'slow')?2:0)+(Conditions.guise(s,id)?.ac??0);
  const ac=cover+(duplicate?redirect.ac:require('../spell-levels/2/barkskin.cjs').armor(s,id,actual));
  const modifiers=s.attackModifiers?.[q.actor]?.[id]??{};
  const pair=visibility(s,q.actor,id)??modifiers;
  const status=Conditions.traits(s,id);
  const attack=Roll.attackRoll(s,q.actor,id,effect.weaponAttack===true,{kind:'attack',dc:ac,mod:effect.attack,bonus,
    penalty:Conditions.penalty(s,q.actor,'attack'),
    advantage:(pair.advantage??0)+Number(advantage)+
      (duplicate?0:Pools.advantage(s,id,modifiers.visible))+Number(!duplicate&&(status.attackAdvantage||q.actor!==id&&Conditions.dancing(s,id))),
    disadvantage:(pair.disadvantage??0)+blur+Conditions.disadvantage(s,q.actor,modifiers.fearInSight,true)+
      Number(Conditions.cursed(s,q.actor,'attacks',id))+
      Number(!!effect.ability&&Conditions.disease(s,q.actor)?.attackAbility===effect.ability)},draw);
  reveal(s,q.actor,'attack');
  if(duplicate){
    const hit=attack.passes,remaining=mirror.settle(s,id,redirect,hit);
    return {id,attack:{...attack,passes:false,crit:false},mirror:{...redirect,hit,remaining}};
  }
  if(attack.passes&&(status.paralyzed||status.unconscious)&&distance(s.units[q.actor].position,u.position)<=5)attack.crit=true;
  const event={id,attack,...(ward?{sanctuary:ward}:{}),...(redirect?{mirror:redirect}:{})};
  if(attack.passes&&s.effects.some(r=>['hex','hunters-mark','divine-favor','absorb-elements','armor-of-agathys','compelled-duel'].includes(r.spell)))
    event.combatHit={actor:q.actor,weapon:effect.weaponAttack===true,melee:effect.melee===true,critical:attack.crit};
  return event;
}
// A successful touch can impose a condition with no damage packet.
function attackOnly(s,q,effect,result,draw,advantage=0){
  check(advantage===0||advantage===1);
  check(result.ids.length===1&&result.cover.length===1&&[0,2,5].includes(result.cover[0]));
  validate(s,q,result);
  return strike(s,q,effect,result.ids[0],result.cover[0],draw,advantage);
}
function apply(s,q,effect,result,draw,auraScene,advantage=0){
  check(advantage===0||advantage===1||typeof advantage==='boolean');
  const {hit}=effect;
  const events=[];
  for(const [i,id] of result.ids.entries()){
    const u=s.units[id];
    if(u.dead){events.push({id,skipped:'dead'});continue}
    const event=strike(s,q,auraScene?{...effect,scene:auraScene}:effect,id,result.cover[i],draw,advantage);
    const {attack}=event;
    events.push(event);
    if(!attack.passes)continue;
    onHit(q.id,u,event);
    const amount=Roll.dice(draw,hit.sides,hit.count,0,attack.crit);
    const part={...amount,type:hit.type};
    damage(s,event,part,{crit:attack.crit,auraScene},draw);
  }
  return events;
}
// Only the current private scene may attest to coverage. A missing scene
// for an unrelated damage type must not block the rest of the encounter.
function auraTypes(s,id,parts,scene){
  if(s.units[id].dead||s.units[id].kind==='object')return [];
  const types=[];
  for(const [type,spell] of [['necrotic','aura-of-life'],['poison','aura-of-purity']]){
    if(!parts.some(p=>p.type===type)||!s.effects.some(e=>e.spell===spell&&
        !e.suppressed&&Conditions.inTime(s,e)&&s.units[e.caster].place===s.units[id].place))continue;
    check(scene&&scene.revision===s.revision);
    const rule=spell==='aura-of-life'?require('../spell-levels/4/aura-of-life.cjs'):
      require('../spell-levels/4/aura-of-purity.cjs');
    types.push(...rule.resist(s,scene,id));
  }
  return types;
}
function defenses(s,id,part,options){
  const parts=Array.isArray(part)?part:[part];
  const u=s.units[id],defense={immune:Conditions.damageImmunities(s,id),
    resist:Conditions.resistances(s,id,options?.magical)};
  if(Conditions.disease(s,id)?.allVulnerable)
    defense.vulnerable=[...new Set([...(u.vulnerable??[]),...parts.map(p=>p.type)])];
  if(!options?.unreduced)defense.resist.push(...auraTypes(s,id,parts,options?.auraScene));
  if(Conditions.list(s,id).some(c=>c.kind==='petrified'))defense.resist.push(...parts.map(p=>p.type));
  if(Conditions.bonded(s,id))defense.resist.push(...parts.map(p=>p.type));
  if(options?.magical===false&&Conditions.active(s,id,'gaseous-form'))
    defense.resist.push(...parts.filter(p=>p.magical!==true).map(p=>p.type));
  // These two exceptions belong only to reviewed, single necrotic events.
  // Unreduced cost bypasses resistance. Immunity is a separate decision.
  if(options?.unreduced!==undefined||options?.floor!==undefined){
    check(parts.length===1&&parts[0].type==='necrotic'&&u.hp>0&&!u.dead);
    if(options.unreduced!==undefined){
      check(options.unreduced===true&&options.floor===undefined&&!options.savedHalf);
      defense.resist=[];
    }else check(options.floor===1);
  }
  const bane=Bane.active(s,id);
  if(bane)defense.resist=defense.resist.filter(type=>type!==bane.decision);
  const dominated=s.effects.some(e=>e.target===id&&['dominate-beast','dominate-person'].includes(e.spell)&&
    !e.suppressed&&Conditions.inTime(s,e));
  return {defense,bane,domination:dominated?structuredClone(s):null};
}
// Freeze defenses for a simultaneous packet before a failed concentration
// save can end another recipient's protection. Ordered attacks use damage().
function simultaneous(s,events,part,auraScene,draw,packetFor){
  // Two damaged partners require an explicit order for the mirrored hits.
  for(const e of events)if(!e.negated&&Conditions.active(s,e.id,'tether-essence')){
    const peer=require('../spell-levels/7/tether-essence.cjs').partner(s,e.id);
    check(!events.some(other=>!other.negated&&other.id===peer));
  }
  const pending=events.filter(e=>!e.negated).map(event=>{
    const options={savedHalf:event.save.passes,auraScene};
    const packet=packetFor?packetFor(event):part;
    return {event,options,packet,guard:defenses(s,event.id,packet,options)};
  });
  for(const {event,options,packet,guard} of pending)settle(s,event,packet,options,draw,guard);
}
function damage(s,event,part,options,draw){
  const hit=options?.hit??event.combatHit;
  const meta=hit?Combat.hitPacket(s,event,part,hit,draw):null;
  if(meta)part=meta.packet;
  const guard=defenses(s,event.id,part,options);
  if(hit?.weapon===true)guard.defense.resist=[...new Set([...guard.defense.resist,...Duration.resist(s,event.id,true)])];
  settle(s,event,part,options,draw,guard);
  if(meta)Combat.afterHit(s,event,meta,draw,options?.auraScene);
}
function settle(s,event,part,options,draw,guard,allowChoice=false,mirrored=false){
  const {id}=event,u=s.units[id],parts=Array.isArray(part)?part:[part];
  const tether=!mirrored&&Conditions.active(s,id,'tether-essence')&&
    require('../spell-levels/7/tether-essence.cjs').partner(s,id);
  const bond=!mirrored&&Conditions.bonded(s,id)&&require('../spell-levels/2/warding-bond.cjs').partner(s,id);
  check(!tether||!bond);
  const defense={...u,...guard.defense};
  // A prior focus roll can replace the effects array with a private copy.
  const bane=guard.bane&&(s.effects.find(e=>e.spell===guard.bane.spell&&e.caster===guard.bane.caster&&
    e.instance===guard.bane.instance&&e.target===id)??guard.bane);
  let delta=Roll.damage(defense,parts,options);
  const extra=bane&&Bane.trigger(s,bane,delta,draw);
  if(extra){
    event.bane={caster:bane.caster,instance:bane.instance,...extra};
    delta=Roll.damage(defense,parts,options,extra);
  }
  const ward=u.hp>0&&delta.afterHP===0&&Support.preventDeath(s,id,'zero-from-damage');
  u.temp=delta.afterTemp;
  if(!ward){
    u.hp=delta.afterHP;
    if(delta.death)u.dead=true;
    if(delta.failures){
      u.deathSaves??={success:0,failure:0};
      u.deathSaves.failure=Math.min(3,u.deathSaves.failure+delta.failures);
      if(u.deathSaves.failure===3)u.dead=true;
    }
  }
  if(delta.damage>0&&Conditions.active(s,id,'sequester')){
    const old=s.attackModifiers?structuredClone(s):null;
    require('../spell-levels/7/sequester.cjs').damaged(s,id,delta.damage);
    if(old)restoreModifiers(old,s,s.attackModifiers);
  }
  const pending=allowChoice&&delta.damage>0&&s.casters[id]&&Focus.current(s,id)&&
    !Conditions.traits(s,id).incapacitated&&Focus.canOffer(s,id);
  Object.assign(event,{...(Array.isArray(part)?{parts:part}:{part}),delta,ward,hp:u.hp,
    focus:pending?{pending:true}:concentration(s,id,delta.damage,draw)});
  Pools.damage(s,id,delta.damage);
  Combat.damaged(s,event,draw,options?.auraScene,defense.temp??0);
  if(guard.domination&&delta.damage>0){
    // Retain simultaneous aura coverage. One-shot effects must reflect
    // any preceding concentration save and the actual repeat save.
    const view=guard.domination;
    const once=r=>r.target===id&&['mind-sliver','silvery-barbs'].includes(r.spell);
    const current=s.effects.filter(once);
    view.effects=view.effects.filter(r=>!once(r)).concat(current);
    require('../spell-levels/4/dominate-beast.cjs').onDamage(s,event,draw,options?.auraScene,view);
    for(const r of current)if(!view.effects.includes(r)&&s.effects.includes(r))
      s.effects.splice(s.effects.indexOf(r),1);
  }
  if((tether||bond)&&delta.damage>0){
    check(!pending);
    const copy=delta.entries.filter(p=>p.value>0).map(p=>({type:p.type,sum:p.value}));
    const facts={auraScene:options?.auraScene};
    const other=tether||bond,shared={id:other};
    event[tether?'tether':'bond']=shared;
    settle(s,shared,copy,facts,draw,defenses(s,other,copy,facts),false,true);
    s.effects=(tether?require('../spell-levels/7/tether-essence.cjs'):
      require('../spell-levels/2/warding-bond.cjs')).reconcile(s).effects;
  }
}
// One verified external hit at a host decision boundary. Nested attacks and
// simultaneous packets require the scheduler to retain their continuations.
function injury(s,e,draw,options={}){
  check(e.reviewed===true&&e.revision===s.revision&&Number.isSafeInteger(e.revision)&&
    !s.focusSave&&!s.turn.prompt&&!s.interrupt&&!s.review&&!s.pendingFall&&
    ['hero','ally'].includes(e.actor)&&s.units[e.actor]?.hp>0&&!s.units[e.actor].dead);
  const next=structuredClone(s),event={id:e.actor},part=structuredClone(e.part);
  settle(next,event,part,options,draw,defenses(next,e.actor,part,options),true);
  next.lastDamage=event;next.revision++;
  const out=require('./links.cjs').reconcile(s,next);
  return event.focus?.pending?Focus.offer(out,e.actor,event.delta.damage):out;
}
module.exports={validate,attackOnly,apply,damage,reveal,restoreModifiers,simultaneous,auraTypes,injury};
