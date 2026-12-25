'use strict';
// Selected 2014 support spells. The adapter supplies authoritative creatures,
// not client projections. No automatic resolution for unimplemented entries.
// https://www.dndbeyond.com/sources/dnd/basic-rules-2014/spells
const Conditions=require('./spell-engine/conditions.cjs');
const Beacon=require('./spell-levels/3/beacon-of-hope.cjs');
const rules={
  'detect-magic':{self:true},
  guidance:{willing:true,bonus:'check'},
  resistance:{willing:true,bonus:'save',material:'cloak'},
  bless:{max:3,extra:true,bonus:'attack-save',material:'holy-water'},
  'shield-of-faith':{sight:true,ac:2,material:'holy-text'},
  'cure-wounds':{heal:[1,8]},
  'healing-word':{sight:true,heal:[1,4]},
  'lesser-restoration':{remove:['disease','blinded','deafened','paralyzed','poisoned']},
  'mass-healing-word':{sight:true,max:6,heal:[1,4]},
  'death-ward':{ward:true},
  'greater-restoration':{material:'diamond-dust',remove:['exhaustion','charmed','petrified','curse','ability-loss','maximum-hp-loss']},
  heal:{sight:true,heal:[0,0]},
  regenerate:{heal:[4,8],material:'prayer-wheel-and-water'}
};
function check(ok){if(!ok)throw Error('Invalid spell effect.')}
function spec(row,grant){
  check(Object.hasOwn(rules,row.id)&&grant.id===row.id&&grant.rank>=row.level);
  const r=rules[row.id],extra=grant.rank-row.level;
  const [shape,unit,distance]=row.range;
  check(shape==='point'&&(r.self?unit==='self':['touch','feet'].includes(unit)));
  const component={verbal:row.components.includes('V'),somatic:row.components.includes('S')};
  if(row.components.includes('M')){
    check(r.material);
    component.material={id:r.material,minCopper:row.costCp??0,consume:row.consumes??false};
  }
  const [kind,time,n]=row.duration[0];
  const seconds=kind==='instant'?0:n*({minute:60,hour:3600})[time];
  check(Number.isSafeInteger(seconds));
  const target=r.self?{kind:'self',range:0}:
    {kind:'creature',range:unit==='touch'?5:distance,sight:!!r.sight,max:(r.max??1)+(r.extra?extra:0)};
  const heal=r.heal&&{count:r.heal[0]+(r.heal[0]&&row.id!=='regenerate'?extra:0),sides:r.heal[1],
    flat:row.id==='heal'?70+10*extra:row.id==='regenerate'?15:null};
  return {component,target,seconds,heal,focus:row.tags.includes('concentration')};
}
function validate(s,q,effect){
  const selected=q.id==='mass-cure-wounds'&&effect?.selected===true;
  const r=selected?{}:rules[q.id];
  if(selected)check(q.targets.length>0&&q.targets.length<=6&&new Set(q.targets).size===q.targets.length);
  for(const id of q.targets){
    const t=s.units[id];
    check(t&&!t.dead&&(!r.willing||t.willing===true));
    if(selected)check(Conditions.knownType(t.type)&&Number.isSafeInteger(t.hp)&&Number.isSafeInteger(t.maxHp)&&
      t.maxHp>0&&t.hp>=0&&t.hp<=t.maxHp);
    if(r.remove){
      if(q.condition==='exhaustion')check(q.id==='greater-restoration'&&t.exhaustion>0);
      else{
        const matches=Conditions.list(s,id).filter(c=>c.id===q.condition);
        const selected=matches[0];
        check(Conditions.unique(s,id,q.condition)&&matches.length===1&&r.remove.includes(selected.kind));
        if(['ability-loss','maximum-hp-loss','curse'].includes(selected.kind))check(selected.reversible===true);
      }
    }else check(q.condition===undefined);
  }
}
const {healTarget}=require('./spell-engine/rolls.cjs');
function restore(s,id,n){
  return Conditions.active(s,id,'tether-essence')?
    require('./spell-levels/7/tether-essence.cjs').restore(s,id,n):healTarget(s,id,n);
}
function apply(s,q,effect,roll){
  validate(s,q,effect);
  const h=effect.heal;
  let amount=0,maximum=0;
  if(h){
    maximum=h.flat+h.count*h.sides;
    amount=h.flat;
    // Only ordinary recipients need a roll. Share it across the entire cast.
    if(q.targets.some(target=>!Beacon.maximized(s,target))){
      for(let i=0;i<h.count;i++)amount+=roll(h.sides);
    }
  }
  for(const target of rules[q.id]?.self?[q.actor]:q.targets){
    const t=s.units[target];
    if(h&&(q.id==='regenerate'||!['undead','construct'].includes(t.type))){
      if(q.id==='heal'&&t.conditions.some(c=>c.spell==='harm'&&c.kind==='disease'))
        require('./spell-levels/6/harm.cjs').cure(t);
      if(q.id==='heal'&&Conditions.disease(s,target))require('./spell-levels/5/contagion.cjs').cure(s,target);
      restore(s,target,Beacon.amount(s,target,amount,maximum));
      if(q.id==='heal'){
        t.conditions=t.conditions.filter(c=>!['disease','blinded','deafened'].includes(c.kind));
        for(const e of s.effects.filter(e=>e.target===target&&['blinded','deafened'].includes(e.condition)))
          Conditions.remove(s,target,e.conditionId);
      }
    }
    if(q.condition==='exhaustion')t.exhaustion--;
    else if(q.condition){
      const row=Conditions.list(s,target).find(c=>c.id===q.condition);
      if(row.kind==='maximum-hp-loss')t.maxHp+=row.loss;
      if(row.kind==='ability-loss')t.scores[row.stat]+=row.loss;
      if(row.kind==='curse'&&row.item)t.attuned=t.attuned.filter(id=>id!==row.item);
      Conditions.remove(s,target,q.condition);
    }
    if(effect.seconds)s.effects.push({spell:q.id,caster:q.actor,target,rank:q.rank,start:s.clock,until:s.clock+effect.seconds,
      concentration:effect.focus,instance:s.revision+1,
      ...(q.id==='regenerate'?require('./spell-world/regrowth.cjs').capture(s,target):{})});
  }
}
// Apply periodic effects on an interval without any intervening change of
// membership. Count only complete six-second ticks, including the final one.
function regenerate(s,stop){
  for(const [id,t] of Object.entries(s.units)){
    const regen=s.effects.filter(e=>e.spell==='regenerate'&&e.target===id&&
      !e.suppressed&&Conditions.inTime(s,e));
    if(!regen.length||t.dead)continue;
    // An overlapping copy extends coverage without restarting the six-second
    // cadence when the older copy expires between two clock advances.
    const start=Math.min(...regen.map(e=>e.cadence??e.start));
    for(const e of regen)if(e.start!==start)e.cadence=start;
    const ticks=Math.floor((stop-start)/6)-Math.floor((s.clock-start)/6);
    if(ticks>0)restore(s,id,ticks);
    if(t.limbWounds!==undefined||regen.some(e=>e.regrowth))
      require('./spell-world/regrowth.cjs').timed(t,regen,s.clock,stop);
    else if(s.clock<start+120&&stop>=start+120&&t.missingLimbs)t.missingLimbs=[];
  }
}
// Mutate only a staged host copy. No event is inferred from wall-clock time.
// Process the same boundaries in the same order on a jump or a resumed walk.
function advance(s,seconds){
  check(Number.isSafeInteger(s.clock)&&s.clock>=0&&Number.isSafeInteger(seconds)&&seconds>=0&&
    Number.isSafeInteger(s.clock+seconds));
  const stop=s.clock+seconds,points=new Set([stop]),events=[];
  const benefits=Object.entries(s.feastBenefits??{});
  const diseases=[];
  for(const [target,u] of Object.entries(s.units)){
    for(const row of u.conditions??[]){
      if(row.kind!=='disease'||row.spell!=='harm')continue;
      check(Number.isSafeInteger(row.until));
      if(row.until>s.clock&&row.until<stop)points.add(row.until);
      diseases.push({target,row});
    }
  }
  for(const row of [...s.effects,...benefits.map(([,e])=>e)]){
    for(const when of [row.start,row.until]){
      if(Number.isSafeInteger(when)&&s.clock<when&&when<stop)points.add(when);
    }
  }
  for(const when of [...points].sort((a,b)=>a-b)){
    const elapsed=when>s.clock;
    if(elapsed)regenerate(s,when);
    s.clock=when;
    if(elapsed&&diseases.length){
      for(const {target,row} of diseases)if(row.until<=when&&s.units[target].conditions.includes(row))
        events.push({when,kind:'expire',spell:'harm',id:row.id,target});
      require('./spell-levels/6/harm.cjs').expire(s);
    }
    const ending=benefits.filter(([id,row])=>s.feastBenefits[id]&&row.until<=when);
    if(ending.length){
      const clean=require('./spell-levels/6/heroes-feast.cjs').expire(s);
      for(const [id,{target}] of ending){
        const {maxHp,hp}=clean.units[target];
        Object.assign(s.units[target],{maxHp,hp});
        events.push({when,kind:'expire',spell:'heroes-feast',id,target});
      }
      s.feastBenefits=clean.feastBenefits;
    }
    s.effects=s.effects.filter(e=>{
      if(e.until===null||e.until>when)return true;
      Conditions.detach(s,e);
      events.push({when,kind:'expire',spell:e.spell,id:e.instance,target:e.target});
      return false;
    });
    if(elapsed)for(const e of s.effects)if(e.start===when)
      events.push({when,kind:'start',spell:e.spell,id:e.instance,target:e.target});
    if(s.aidApplied||s.effects.some(e=>e.spell==='aid'))
      require('./spell-levels/2/aid.cjs').adjust(s);
  }
  return events;
}
function preventDeath(s,target,event){
  check(['zero-from-damage','instant-without-damage'].includes(event));
  const i=s.effects.findLastIndex(e=>e.target===target&&e.spell==='death-ward'&&!e.suppressed&&Conditions.inTime(s,e));
  if(i<0)return false;
  if(event==='zero-from-damage')s.units[target].hp=1;
  s.effects.splice(i,1);
  return true;
}
function benefits(s,target,kind){
  return [...new Set(s.effects.filter(e=>e.target===target&&!e.suppressed&&Conditions.inTime(s,e)).map(e=>e.spell))].filter(id=>{
    const rule=rules[id];
    return kind==='ac'?!!rule?.ac:rule?.bonus?.split('-').includes(kind);
  });
}
// One staged, host-scored ability check. Spending Guidance consumes just
// the chosen source, even when another caster has bestowed the same bonus.
function abilityCheck(s,actor,{dc,mod,advantage=0,disadvantage=0,fearInSight,guidance,ability,skill,tracking},draw){
  const combat=require('./spell-build/integration/combat-hooks.cjs');
  if(ability&&s.effects.some(r=>r.spell==='hex'&&r.target===actor&&r.ability===ability&&combat.live(s,r)))disadvantage++;
  if(ability==='wis'&&['perception','survival'].includes(skill)&&tracking&&combat.active(s,'hunters-mark',tracking,actor))advantage++;
  let benefit;
  if(guidance!==undefined){
    const matches=s.effects.filter(e=>e.target===actor&&e.spell==='guidance'&&e.instance===guidance&&
      !e.suppressed&&Conditions.inTime(s,e));
    check(matches.length===1);
    benefit=matches[0];
  }
  const size=ability==='str'&&Conditions.active(s,actor,'enlarge-reduce')?
    require('./spell-levels/2/enlarge-reduce.cjs').modifiers(s,actor,ability):null;
  const enhanced=ability&&Conditions.active(s,actor,'enhance-ability')?
    require('./spell-levels/2/enhance-ability.cjs').advantage(s,actor,ability):0;
  const result=require('./spell-engine/rolls.cjs').forActor(s,actor,{kind:'check',dc,mod,
    advantage:advantage+(size?.advantage??0)+enhanced,
    penalty:Conditions.penalty(s,actor,'check'),
    disadvantage:disadvantage+(size?.disadvantage??0)+Conditions.disadvantage(s,actor,fearInSight)+
      Number(Conditions.cursed(s,actor,'ability',ability,'checks')||!!ability&&Conditions.disease(s,actor)?.checkAbility===ability),
    bonus:benefit?[4]:[]},draw);
  if(benefit)s.effects.splice(s.effects.indexOf(benefit),1);
  return result;
}
// The room adapter supplies only facts that pass its actor-specific checks
// for range, barriers and visibility. Never inspect a raw room from the UI.
function detect(s,actor,observations){
  check(s.effects.some(e=>e.caster===actor&&e.spell==='detect-magic'&&!e.suppressed&&Conditions.inTime(s,e)));
  let eligible=observations.filter(x=>x.actor===actor&&x.permitted===true&&x.feet>=0&&x.feet<=30);
  if(s.effects.some(e=>e.spell==='nystuls-magic-aura'&&!e.suppressed&&Conditions.inTime(s,e))){
    const {detect}=require('./spell-levels/2/nystuls-magic-aura.cjs');
    eligible=eligible.map(x=>({...detect(s,{...x,id:x.subject??x.target??x.id,kind:'magic'}),id:x.id}))
      .filter(x=>x.magical!==false);
  }
  return {present:eligible.length>0,auras:eligible.filter(x=>x.visible===true)
    .map(x=>({id:x.id,school:x.school??null}))};
}
module.exports={ids:Object.freeze(Object.keys(rules)),spec,validate,apply,restore,advance,preventDeath,benefits,abilityCheck,detect};
