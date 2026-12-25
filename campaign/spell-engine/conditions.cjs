'use strict';
const Pools=require('../spell-build/integration/pools-events.cjs');
const Duration=require('../spell-build/integration/durations-events.cjs');
const Combat=require('../spell-build/integration/combat-hooks.cjs');
// Derive source-bound conditions directly from active effect links. Removal,
// replacement, suppression and expiry cannot leave stale copies in the sheet.
function unique(s,id,condition){
  const n=(s.units[id].conditions??[]).filter(c=>c.id===condition).length;
  const linked=s.effects.filter(e=>e.target===id&&e.conditionId===condition);
  return typeof condition==='string'&&condition.length>0&&n+linked.length===1;
}
// The meal belongs to the world reader. Load it only when needed because
// its observation helpers also use the support and condition readers.
function feast(s,id){
  if(!s.feastBenefits)return null;
  const rows=Object.values(s.feastBenefits).filter(e=>e.target===id&&!e.suppressed);
  if(!rows.length)return null;
  return require('../spell-levels/6/heroes-feast.cjs').traits({clock:s.clock,feastBenefits:rows},id);
}
function guise(s,id){
  if(!active(s,id,'tashas-otherworldly-guise'))return null;
  return require('../spell-levels/6/tashas-otherworldly-guise.cjs').traits(s,id);
}
function immunities(s,id){
  const result=new Set(s.units[id].conditionImmunities);
  if(Duration.fearless(s,id))result.add('frightened');
  if(Pools.outlined(s,id))result.add('invisible');
  if(active(s,id,'branding-smite')&&require('../spell-levels/2/branding-smite.cjs').revealed(s,id))result.add('invisible');
  const plane=guise(s,id);
  if(plane)result.add(plane.conditionImmunity);
  if(s.units[id].kind!=='object'&&s.effects.some(r=>r.spell==='sickening-radiance'&&!r.suppressed&&inTime(s,r))&&
      require('../spell-levels/4/sickening-radiance.cjs').preventsInvisibility(s,id))result.add('invisible');
  for(const kind of feast(s,id)?.immunities??[])result.add(kind);
  return result;
}
function saveAdvantage(s,id,key){
  // These helpers import inTime from this module. Load them at read time.
  return Number(feast(s,id)?.advantage.includes(key)||
    key==='dex'&&active(s,id,'haste')||['str','dex','con'].includes(key)&&active(s,id,'gaseous-form')||
    require('../spell-levels/3/intellect-fortress.cjs').advantage(s,id,key)||
    require('../spell-levels/3/beacon-of-hope.cjs').advantage(s,id,key));
}
function resistances(s,id,magical=true){
  const types=new Set(s.units[id].resist);
  if(active(s,id,'protection-from-poison')&&require('../spell-levels/2/protection-from-poison.cjs').active(s,id))
    types.add('poison');
  for(const type of require('../spell-levels/3/protection-from-energy.cjs').resist(s,id))types.add(type);
  for(const type of require('../spell-levels/3/intellect-fortress.cjs').resist(s,id))types.add(type);
  for(const type of require('../spell-levels/4/stoneskin.cjs').resist(s,id,magical))types.add(type);
  const absorbed=Combat.resistance(s,id);
  if(absorbed)types.add(absorbed);
  if(active(s,id,'fire-shield'))
    for(const type of require('../spell-levels/4/fire-shield.cjs').resist(s,id))types.add(type);
  if(s.effects.some(e=>e.spell==='summon-draconic-spirit'&&e.caster===id&&!e.suppressed&&inTime(s,e)))
    for(const type of require('../spell-levels/5/summon-draconic-spirit.cjs').resist(s,id))types.add(type);
  return [...types];
}
function silenced(s,id){
  return s.effects.some(r=>r.spell==='silence'&&!r.suppressed&&inTime(s,r))&&
    require('../spell-levels/2/silence.cjs').inside(s,id);
}
function damageImmunities(s,id){
  const types=new Set(s.units[id].immune);
  if(silenced(s,id))types.add('thunder');
  for(const type of guise(s,id)?.damageImmunities??[])types.add(type);
  if(feast(s,id)?.immunities.includes('poison'))types.add('poison');
  return [...types];
}
function inTime(s,e){
  if(e.through!==undefined&&(Object.hasOwn(Combat.minimum,e.spell)||
      Object.hasOwn(Duration.minimum,e.spell)||e.spell==='color-spray')){
    if(!Number.isSafeInteger(s.turnNo)||!Number.isSafeInteger(e.through))throw Error('Missing effect turn.');
    if(s.turnNo>e.through)return false;
  }
  return (e.start===undefined||e.start<=s.clock)&&(e.until===null||e.until>s.clock);
}
function active(s,id,spell){
  return s.effects.some(e=>e.spell===spell&&e.target===id&&!e.suppressed&&inTime(s,e));
}
function bonded(s,k){
  return active(s,k,'warding-bond')&&!!require('../spell-levels/2/warding-bond.cjs').active(s,k);
}
function disease(s,id){
  if(!active(s,id,'contagion'))return null;
  return require('../spell-levels/5/contagion.cjs').traits(s,id);
}
// Keep the ordinary value on the sheet. The recipient can leave the
// radius and still carry exhaustion until this particular source ends.
function exhaustion(s,id){
  if(s.effects.some(e=>e.spell==='sickening-radiance'&&!e.suppressed&&inTime(s,e)&&
      Object.hasOwn(e.surface.recipients,id)))
    return require('../spell-levels/4/sickening-radiance.cjs').traits(s,id).exhaustion;
  return s.units[id].exhaustion??0;
}
function cursed(s,id,mode,key,scope){
  return s.effects.some(e=>e.spell==='bestow-curse'&&e.condition==='curse'&&
    (e.curse===mode||mode==='ability'&&e.curse==='custom'&&['checks','saves'].includes(scope)&&
      e.scope===scope&&e.ref)&&
    e.target===id&&!e.suppressed&&inTime(s,e)&&!immunities(s,id).has('curse')&&
    (mode==='ability'?key!==undefined&&e.ability===key:e.caster===key));
}
function prevents(s,id,kind,magical){
  return require('../spell-levels/4/freedom-of-movement.cjs').prevents(s,id,kind,magical);
}
function list(s,id){
  const u=s.units[id];
  const immune=immunities(s,id);
  // A sheet condition needs explicit origin evidence. Spell links carry
  // their own source unless a nonmagical outcome is recorded.
  const sheet=(u.conditions??[]).filter(c=>!prevents(s,id,c.kind,c.magical));
  const active=s.effects.filter(e=>e.target===id&&e.condition&&inTime(s,e)&&!e.suppressed&&
      (!['eyebite','nathairs-mischief','maximilians-earthen-grasp'].includes(e.spell)||s.effects.some(a=>a.anchor&&a.spell===e.spell&&a.instance===e.instance&&
        a.caster===e.caster&&!a.suppressed&&inTime(s,a)))&&
      (!['evards-black-tentacles','whirlwind','web','snare','entangle'].includes(e.spell)||s.effects.some(a=>a.surface&&a.spell===e.spell&&
        a.instance===e.instance&&a.caster===e.caster&&!a.suppressed&&inTime(s,a)))&&
      !prevents(s,id,e.condition,e.magical??!!e.spell))
    .map(e=>({id:e.conditionId,kind:e.condition,instance:e.instance,caster:e.caster}));
  const calm=s.effects.some(r=>r.spell==='calm-emotions'&&r.target===id&&!r.suppressed&&inTime(s,r));
  return [...sheet,...active].filter(c=>!immune.has(c.kind)&&!c.suppressed&&
    !(calm&&['charmed','frightened'].includes(c.kind)&&
      require('../spell-levels/2/calm-emotions.cjs').suppressed(s,id,c)));
}
function dancing(s,id){
  return s.effects.some(r=>r.spell==='ottos-irresistible-dance'&&r.target===id)&&
    require('../spell-levels/6/ottos-irresistible-dance.cjs').active(s,id);
}
function dexDisadvantage(s,id){
  return dancing(s,id)||list(s,id).some(c=>c.kind==='restrained');
}
function traits(s,id){
  const u=s.units[id],rows=list(s,id);
  const has=k=>rows.some(c=>c.kind===k);
  const paralyzed=has('paralyzed');
  const illness=disease(s,id),stunned=!!illness?.stunned||has('stunned');
  const blinded=!!illness?.blinded||has('blinded');
  const symbol=active(s,id,'symbol')&&require('../spell-levels/7/symbol.cjs').restrictions(s,id);
  const disoriented=has('other-plane-insanity')||!!symbol?.insanity;
  // One active charm carries both restrictions. Never infer them from
  // ordinary charm or an unrelated sheet entry sharing its condition ID.
  const charmFrom=spell=>rows.some(c=>c.kind==='charmed'&&s.effects.some(e=>e.spell===spell&&
    e.target===id&&e.conditionId===c.id&&e.condition===c.kind&&e.caster===c.caster&&
    e.instance===c.instance&&!e.suppressed&&inTime(s,e)));
  const pattern=charmFrom('hypnotic-pattern'),memory=charmFrom('modify-memory');
  const dreaming=active(s,id,'dream');
  const suspended=active(s,id,'sequester')&&require('../spell-levels/7/sequester.cjs').suspended(s,id);
  const incapacitated=!!(suspended||u.incapacitated||paralyzed||pattern||memory||has('incapacitated')||has('unconscious')||
    stunned||has('petrified')||u.dead||u.hp<=0);
  // Incapacitation alone bars actions and reactions, not movement.
  const ice=active(s,id,'rimes-binding-ice')&&require('../spell-levels/2/rimes-binding-ice.cjs').hindered(s,id);
  const immobile=ice||paralyzed||pattern||dreaming||dancing(s,id)||has('restrained')||has('grappled')||has('unconscious')||stunned||
    has('petrified')||u.dead||u.hp<=0;
  const quiet=silenced(s,id);
  const unconscious=has('unconscious');
  return {paralyzed,...(unconscious?{unconscious:true}:{}),poisoned:has('poisoned')||has('poison'),frightened:has('frightened'),
    incapacitated,canAct:!incapacitated&&!dreaming&&!disoriented&&!s.hasteRecovery?.[id],
    ...(memory?{hearingOnly:true}:{}),
    ...(active(s,id,'tashas-hideous-laughter')?{cannotStand:true}:{}),
    ...(active(s,id,'confusion')||active(s,id,'tashas-mind-whip')||active(s,id,'shocking-grasp')?{noReaction:true}:{}),
    canMove:!suspended&&!immobile&&!s.hasteRecovery?.[id]&&exhaustion(s,id)<5,
    canSpeak:!unconscious&&!quiet&&!suspended&&!disoriented&&!paralyzed&&!has('petrified')&&!active(s,id,'gaseous-form')&&u.canSpeak!==false,
    ...(disoriented?{canRead:false,canUnderstandSpeech:false,canReply:false}:{}),
    ...(symbol?.discord?{discord:true,canReply:false}:{}),
    ...(symbol?.hopelessness?{noAttack:true,noHarmfulTarget:true}:{}),
    attackAdvantage:unconscious||paralyzed||stunned||has('petrified')||has('restrained')||blinded,
    failPhysical:unconscious||paralyzed||stunned||has('petrified'),...(blinded?{blinded:true}:{}),
    ...(has('deafened')||quiet&&require('../spell-levels/2/silence.cjs').deafened(s,id)?{deafened:true}:{})};
}
function penalty(s,id,kind){
  const revival=s.revivalPenalty?.[id]?require('../spell-levels/5/raise-dead.cjs').penalty(s,id,kind):0;
  const sliver=(kind==='save'||kind==='concentration')&&active(s,id,'mind-sliver');
  const noise=kind!=='save'&&active(s,id,'synaptic-static');
  if(!sliver&&!noise&&!revival)return;
  return draw=>revival+(noise?require('../spell-levels/5/synaptic-static.cjs').penalty(s,id,kind,draw):0)+
    (sliver?require('../spell-levels/0/mind-sliver.cjs').spend(s,id,draw):0);
}
function remove(s,target,condition){
  if(!unique(s,target,condition))throw Error('Invalid condition identity.');
  const u=s.units[target];
  if(u.conditions?.some(c=>c.id===condition&&c.spell==='harm'&&c.kind==='disease'))
    require('../spell-levels/6/harm.cjs').cure(u,condition);
  u.conditions=(u.conditions??[]).filter(c=>c.id!==condition);
  s.effects=s.effects.flatMap(e=>{
    if(e.target!==target||e.conditionId!==condition)return [e];
    if(e.spell!=='phantasmal-killer')return [];
    // Ending fear does not dispel the illusion or cancel later saves.
    const illusion={...e};
    delete illusion.condition;
    delete illusion.conditionId;
    return [illusion];
  });
}
// Visibility of a fear source is a host observation. Never infer it from
// membership in the encounter or let an attack reveal an unseen source.
function disadvantage(s,id,fearInSight=false,attack=false){
  const state=traits(s,id);
  if(s.effects.some(r=>r.spell==='heat-metal')&&require('../spell-levels/2/heat-metal.cjs').disadvantage(s,id))return 1;
  const sick=s.effects.some(e=>e.spell==='eyebite'&&e.mode==='sickened'&&e.target===id)&&
    require('../spell-levels/6/eyebite.cjs').restrictions(s,id)?.checkDisadvantage;
  return Number(!!(active(s,id,'power-word-pain')||state.discord||state.poisoned||(state.frightened&&fearInSight===true)||sick||
    exhaustion(s,id)>=(attack?3:1)||attack&&(state.blinded||dexDisadvantage(s,id))));
}
// Retire only masks generated by this exact spell instance. Queued contact
// records are still consumed by the path owner, who sees no live source.
function detach(s,e){
  if(e.spell!=='spirit-guardians')return;
  for(const [name,area] of Object.entries(s.areas??{})){
    const src=area.source;
    if(src?.spell===e.spell&&src.caster===e.caster&&src.instance===e.instance)delete s.areas[name];
  }
}
const creatureTypes=new Set(['aberration','beast','celestial','construct','dragon','elemental','fey','fiend',
  'giant','humanoid','monstrosity','ooze','plant','undead']);
module.exports={list,traits,remove,unique,immunities,damageImmunities,resistances,saveAdvantage,inTime,prevents,disadvantage,detach,penalty,dancing,dexDisadvantage,active,bonded,cursed,guise,disease,exhaustion,
  knownType:type=>creatureTypes.has(type)};
