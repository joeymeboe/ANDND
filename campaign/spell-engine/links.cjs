'use strict';
const Pools=require('../spell-build/integration/pools-events.cjs');
const Duration=require('../spell-build/integration/durations-events.cjs');
const Combat=require('../spell-build/integration/combat-hooks.cjs');
// Private host events only. Range, paid casting, immunity exceptions and
// permission to suppress are decisions of the caller, never client fields.
const Conditions=require('./conditions.cjs');
const Controlled=require('./controlled.cjs');
const Focus=require('../spell-focus.cjs');
const Support=require('../spell-support.cjs');
const check=ok=>{if(!ok)throw Error('Unavailable spell link.')};
const integer=Number.isSafeInteger;
const id=k=>typeof k==='string'&&/^[a-z][a-z0-9_-]{0,63}$/.test(k);
// Audited links whose benefits are read from the effect itself. Animation
// has a separate cleanup adapter. Its caster anchor is not a dispel target.
const surfaces=new Set(['arcane-gate','wall-of-ice','wall-of-thorns','blade-barrier','move-earth']);
const auras=new Set(['aura-of-life','aura-of-purity','circle-of-power','antilife-shell']);
const zones=new Set(['fog-cloud','create-bonfire','sickening-radiance','storm-sphere','wall-of-fire','cloudkill',
  'dawn','insect-plague','maelstrom']);
const locations=new Set(['hallucinatory-terrain','mordenkainens-private-sanctum','creation']);
const pooled={'color-spray':1,'faerie-fire':1,sleep:1,'feather-fall':1};
const additions=require('../spell-build/integration/roster.json');
const ongoing=(group,skip)=>Object.fromEntries(Object.entries(group).filter(([id])=>!skip.includes(id)));
const world=ongoing(additions.world,['druidcraft','gust','mending','create-or-destroy-water','purify-food-and-drink']);
const knowledge=ongoing(additions.knowledge,['find-familiar','identify']);
const minimum={...world,...knowledge,...Duration.minimum,...pooled,...Combat.minimum,'booming-blade':0,'magic-stone':0,'zephyr-strike':1,
  'produce-flame':0,'create-bonfire':0,'frostbite':0,'vicious-mockery':0,
  'witch-bolt':1,'ensnaring-strike':1,'hail-of-thorns':1,'searing-smite':1,'thunderous-smite':1,'wrathful-smite':1,
  'chill-touch':0,'ray-of-frost':0,'guiding-bolt':1,'ray-of-sickness':1,
  'animal-messenger':2,'beast-sense':2,'locate-object':2,'calm-emotions':2,enthrall:2,suggestion:2,
  'phantasmal-force':2,'zone-of-truth':2,'detect-thoughts':2,darkness:2,silence:2,
  'shadow-blade':2,'flame-blade':2,'cordon-of-arrows':2,skywrite:2,'healing-spirit':2,
  'gentle-repose':2,'warding-bond':2,'branding-smite':2,'magic-weapon':2,
  'arcane-eye':4,
  moonbeam:2,'flaming-sphere':2,'spike-growth':2,web:2,'gust-of-wind':2,'warding-wind':2,
  'spiritual-weapon':2,'maximilians-earthen-grasp':2,'heat-metal':2,'ray-of-enfeeblement':2,
  'tashas-mind-whip':2,'crown-of-madness':2,'protection-from-poison':2,'spider-climb':2,
  'alter-self':2,'enlarge-reduce':2,'enhance-ability':2,'pass-without-trace':2,
  'nystuls-magic-aura':2,'continual-flame':2,'magic-mouth':2,
  pyrotechnics:2,
  'power-word-pain':7,'fortunes-favor':2,'mind-spike':2,
  darkvision:2,'see-invisibility':2,'borrowed-knowledge':2,
  aid:2,barkskin:2,blur:2,'mirror-image':2,'jims-glowing-coin':2,'nathairs-mischief':2,
  'rimes-binding-ice':2,'spray-of-cards':2,earthbind:2,levitate:2,
  'flock-of-familiars':2,'summon-beast':2,'conjure-celestial':7,
  sequester:7,invisibility:2,symbol:7,
  'air-bubble':2,'immovable-object':2,'kinetic-jaunt':2,'warp-sense':2,wristpocket:2,
  'mirage-arcane':7,'project-image':7,'temple-of-the-gods':7,whirlwind:7,'dust-devil':2,
  'beast-bond':1,'gift-of-alacrity':1,'blindness-deafness':2,'prismatic-spray':7,
  'cloud-of-daggers':2,'delayed-blast-fireball':7,'reverse-gravity':7,forcecage:7,'tether-essence':7,
  'silvery-barbs':1,'tashas-caustic-brew':1,
  'dragons-breath':2,'draconic-transformation':7,'divine-word':7,'crown-of-stars':7,'mordenkainens-sword':7,
  confusion:4,'mordenkainens-faithful-hound':4,'bigbys-hand':5,enervation:5,'swift-quiver':5,
  dream:5,'modify-memory':5,geas:5,'rarys-telepathic-bond':5,
  'evards-black-tentacles':4,'wall-of-fire':4,cloudkill:5,dawn:5,'insect-plague':5,maelstrom:5,
  'grasping-vine':4,'watery-sphere':4,'otilukes-resilient-sphere':4,scrying:5,
  'hallucinatory-terrain':4,'mordenkainens-private-sanctum':4,creation:5,
  guidance:0,resistance:0,bless:1,'shield-of-faith':1,'detect-magic':1,
  ...Object.fromEntries([...surfaces].map(id=>[id,6])),
  'aura-of-life':4,'aura-of-purity':4,'circle-of-power':5,'antilife-shell':5,
  'water-walk':3,nondetection:3,
  'synaptic-static':5,'raulothims-psychic-lance':4,'mind-sliver':0,
  'mental-prison':6,'flesh-to-stone':6,'ottos-irresistible-dance':6,eyebite:6,
  haste:3,slow:3,'gaseous-form':3,blink:3,'bestow-curse':3,
  'fire-shield':4,'sickening-radiance':4,'storm-sphere':4,
  'magic-jar':6,'soul-cage':6,'tashas-otherworldly-guise':6,'tensers-transformation':6,
  'vampiric-touch':3,'aura-of-vitality':3,
  banishment:4,'dominate-beast':4,'dominate-person':5,contagion:5,
  'hold-person':2,'hold-monster':5,'beacon-of-hope':3,'protection-from-energy':3,
  'intellect-fortress':3,'water-breathing':3,'elemental-bane':4,'death-ward':4,
  'phantasmal-killer':4,immolation:5,'charm-monster':4,stoneskin:4,'greater-invisibility':4,
  catnap:3,'hypnotic-pattern':3,fear:3,'enemies-abound':3,'incite-greed':3,'fast-friends':3,
  regenerate:7,polymorph:4,'wall-of-force':5,'animate-objects':5};
const source=({spell,caster,instance,rank,target})=>({spell,caster,instance,rank,target});
const same=(a,b)=>a.spell===b.spell&&a.caster===b.caster&&a.instance===b.instance;
const strikeEffects=new Set(['witch-bolt','ensnaring-strike','hail-of-thorns','searing-smite','thunderous-smite','wrathful-smite']);
const attackEffects=require('../spell-build/pilot/attacks-riders.cjs');
const instantaneous=new Set(['shocking-grasp','ray-of-frost','ray-of-sickness','frostbite','vicious-mockery']);
function audit(s,e){
  check(Object.hasOwn(minimum,e.spell)&&id(e.caster)&&id(e.target)&&Object.hasOwn(s.units,e.target)&&
    integer(e.instance)&&e.instance>0&&integer(e.rank)&&e.rank>=minimum[e.spell]&&e.rank<=7&&
    (minimum[e.spell]>0||e.rank===0)&&Conditions.inTime(s,e));
  if(auras.has(e.spell)||surfaces.has(e.spell)||zones.has(e.spell))check(e.caster===e.target&&e.concentration===true);
  if(Object.hasOwn(knowledge,e.spell)){
    check(e.concentration===['friends','detect-evil-and-good','detect-poison-and-disease'].includes(e.spell));
    if(!['light','illusory-script','animal-friendship','charm-person'].includes(e.spell))check(e.target===e.caster);
  }
  if(Object.hasOwn(Duration.minimum,e.spell))Duration.audit(s,e);
  if(Object.hasOwn(pooled,e.spell))Pools.audit(e);
  if(Object.hasOwn(Combat.minimum,e.spell))check(e.concentration===Combat.focused.has(e.spell));
  if(attackEffects.timed(e.spell)||['frostbite','vicious-mockery'].includes(e.spell))
    check(e.concentration===false&&e.until===null&&integer(e.through));
  if(strikeEffects.has(e.spell))check(e.concentration===true&&e.until===e.start+60);
  if(e.spell==='produce-flame')check(e.caster===e.target&&e.concentration===false&&e.until===e.start+600);
  if(locations.has(e.spell))check(e.target===e.caster&&e.concentration===false);
  if(e.spell==='mordenkainens-faithful-hound')check(e.caster===e.target&&e.concentration===false);
  if(e.spell==='confusion'||e.spell==='enervation'||e.spell==='tashas-caustic-brew')check(e.concentration===true);
  if(e.spell==='silvery-barbs')check(e.concentration===false&&integer(e.start)&&e.until===e.start+60);
  if(e.spell==='divine-word')check(e.concentration===false&&e.instantaneous===true);
  if(e.spell==='prismatic-spray'||e.spell==='gift-of-alacrity'||e.spell==='blindness-deafness')
    check(e.concentration===false);
  if(e.spell==='beast-bond'||e.spell==='tether-essence')check(e.concentration===true);
  if(e.spell==='invisibility')check(e.concentration===true&&e.condition==='invisible');
  if(['sequester','symbol','pyrotechnics'].includes(e.spell))check(e.concentration===false);
  if(e.spell==='power-word-pain'||e.spell==='fortunes-favor')check(e.concentration===false);
  if(e.spell==='mind-spike')check(e.concentration===true);
  if(e.spell==='arcane-eye')check(e.target===e.caster&&e.concentration===true);
  if(['animal-messenger','enthrall','zone-of-truth','cordon-of-arrows','gentle-repose','warding-bond'].includes(e.spell))
    check(e.concentration===false);
  if(['beast-sense','locate-object','calm-emotions','suggestion','phantasmal-force','detect-thoughts',
    'darkness','silence','shadow-blade','flame-blade','skywrite','healing-spirit','branding-smite'].includes(e.spell))
    check(e.concentration===true);
  if(e.spell==='magic-weapon')check(e.spellsmith===true?
    e.concentration===false&&e.rank===2&&e.bonus===1&&integer(e.start)&&e.until===e.start+3600:
    e.spellsmith===undefined&&e.concentration===true);
  if(['flaming-sphere','moonbeam','spike-growth','gust-of-wind','warding-wind'].includes(e.spell))
    check(e.concentration===true&&e.target===e.caster);
  if(['maximilians-earthen-grasp','heat-metal','ray-of-enfeeblement','crown-of-madness',
    'spider-climb','alter-self','enlarge-reduce','enhance-ability','pass-without-trace'].includes(e.spell))
    check(e.concentration===true);
  if(['spiritual-weapon','tashas-mind-whip','protection-from-poison','nystuls-magic-aura',
    'continual-flame','magic-mouth'].includes(e.spell))check(e.concentration===false);
  if(['aid','jims-glowing-coin','rimes-binding-ice','spray-of-cards','darkvision','see-invisibility','borrowed-knowledge'].includes(e.spell))
    check(e.concentration===false);
  if(['barkskin','nathairs-mischief','earthbind','levitate','summon-beast'].includes(e.spell))
    check(e.concentration===true);
  if(['blur','mirror-image','flock-of-familiars','conjure-celestial'].includes(e.spell))
    check(e.target===e.caster&&e.concentration===(e.spell!=='mirror-image'));
  if(['kinetic-jaunt','warp-sense','wristpocket','project-image','whirlwind','dust-devil'].includes(e.spell))
    check(e.concentration===true);
  if(['air-bubble','immovable-object','mirage-arcane','temple-of-the-gods'].includes(e.spell))
    check(e.concentration===false);
  if(['cloud-of-daggers','delayed-blast-fireball','reverse-gravity','forcecage'].includes(e.spell))
    check(e.target===e.caster&&e.concentration===(e.spell!=='forcecage'));
  if(e.spell==='dragons-breath')check(e.concentration===true);
  if(e.spell==='draconic-transformation')check(e.concentration===true&&e.target===e.caster);
  if(e.spell==='crown-of-stars')check(e.concentration===false&&e.target===e.caster);
  if(e.spell==='mordenkainens-sword')check(e.concentration===true&&e.target===e.caster);
  if(e.spell==='bigbys-hand'||e.spell==='scrying')check(e.caster===e.target&&e.concentration===true);
  if(e.spell==='otilukes-resilient-sphere')check(e.anchor===true&&e.concentration===true);
  if(e.spell==='grasping-vine')check(e.anchor===true&&e.target===e.caster&&e.concentration===true);
  if(['watery-sphere','evards-black-tentacles','whirlwind','web'].includes(e.spell)){
    const anchor=e.spell==='watery-sphere'?e.anchor:!!e.surface;
    check(e.concentration===true&&(anchor?e.caster===e.target:
      e.condition==='restrained'&&typeof e.conditionId==='string'));
  }
  if(e.spell==='fire-shield')check(e.target===e.caster&&e.concentration===false);
  // The disease accepts ordinary cures while the spell sustains it.
  if(e.spell==='contagion')check(e.condition==='poisoned'&&e.magical!==false||
    e.condition==='disease'&&e.naturalDisease===true&&e.magical===true||
    e.condition===undefined&&e.awaitingDisease===true&&e.failures===3);
  if(surfaces.has(e.spell))check(typeof e.surface?.place==='string'&&e.surface.place.length>0);
  if(e.spell==='water-walk'||e.spell==='nondetection')
    check(e.concentration===false&&(s.units[e.target].kind??'creature')==='creature'&&
      (e.spell!=='nondetection'||e.wardKind==='creature'));
  if(e.spell==='wall-of-force'){
    const wall=s.walls?.[e.barrier],live=Focus.current(s,e.caster);
    check(e.target===e.caster&&e.concentration===true&&!e.suppressed&&!e.linkMask&&
      e.barrier==='force-'+e.caster+'-'+e.instance&&wall?.owner===e.caster&&wall.spell===e.spell&&
      wall.until===e.until&&integer(e.start)&&e.start<=s.clock&&e.until===e.start+600&&
      live?.spell===e.spell&&live.instance===e.instance&&s.effects.filter(r=>same(r,e)).length===1);
  }
  if(e.spell==='polymorph'){
    const t=s.transforms?.[e.target],u=s.units[e.target],old=t?.original;
    const live=Focus.current(s,e.caster);
    check(t?.owner===e.caster&&t.instance===e.instance&&t.until===e.until&&
      integer(e.start)&&e.start<=s.clock&&e.until===e.start+3600&&e.concentration===true&&
      !e.suppressed&&!e.linkMask&&live?.spell===e.spell&&live.instance===e.instance&&
      s.effects.filter(r=>same(r,e)||r.spell===e.spell&&r.target===e.target).length===1&&
      u.type==='beast'&&u.mayCast===false&&u.gearAccessible===false&&!u.dead&&u.hp>0&&
      old?.hp>0&&!old.dead&&old.id===u.id&&(old.id===undefined||old.id===e.target));
  }
  if(e.spell==='summon-beast')require('../spell-world/roster.cjs').ready(s);
  if(e.spell==='animate-objects')check(e.caster===e.target&&e.concentration&&
    s.animations?.[e.caster]?.instance===e.instance);
}
function reviewed(s,e){
  check(!s.focusSave&&e.reviewed===true&&e.revision===s.revision&&integer(s.revision)&&integer(s.clock));
}
function selected(s,key){
  const rows=s.effects.filter(r=>same(r,key)&&r.target===key.target);
  check(rows.length);
  for(const r of rows){audit(s,r);check(r.rank===key.rank)}
  return rows;
}
// Preserve insertion order. Several contributions of one cast at this
// target share a single check. Other recipients retain their own links.
function eligible(s,e){
  reviewed(s,e);
  check(e.kind==='dispel'&&integer(e.rank)&&e.rank>=3&&e.rank<=7&&integer(e.mod)&&
    id(e.actor)&&s.casters[e.actor]?.actor===e.actor&&Conditions.traits(s,e.actor).canAct&&
    id(e.target)&&Object.hasOwn(s.units,e.target)&&!s.controlled?.actors[e.target]);
  const list=[];
  for(const r of s.effects){
    if(r.target!==e.target||!r.spell||r.suppressed||!Conditions.inTime(s,r))continue;
    audit(s,r);
    // These instantaneous spells leave consequences without a dispellable spell.
    if(instantaneous.has(r.spell))continue;
    if(['divine-word','silvery-barbs','prismatic-spray','rimes-binding-ice','spray-of-cards','power-word-pain','pyrotechnics'].includes(r.spell))continue;
    // The caster is the owner of the surface, not its physical location.
    if(r.sensorySite===true||['mage-hand','tensers-floating-disk','unseen-servant'].includes(r.spell)||
      ['snare','entangle','grease'].includes(r.spell)&&r.surface||
      surfaces.has(r.spell)||zones.has(r.spell)||locations.has(r.spell)||
      ['cloud-of-daggers','delayed-blast-fireball','reverse-gravity','forcecage'].includes(r.spell)||
      ['mirage-arcane','project-image','temple-of-the-gods','dust-devil'].includes(r.spell)||
      ['flaming-sphere','moonbeam','spike-growth','gust-of-wind','arcane-eye'].includes(r.spell)||
      ['spiritual-weapon','maximilians-earthen-grasp'].includes(r.spell)&&r.anchor||
      ['zone-of-truth','silence','skywrite','healing-spirit','cordon-of-arrows','darkness'].includes(r.spell)&&r.caster===r.target||
      ['flock-of-familiars','conjure-celestial','summon-beast','animate-objects','wall-of-force'].includes(r.spell)||
      ['nathairs-mischief','jims-glowing-coin'].includes(r.spell)&&r.anchor||
      ['whirlwind','web'].includes(r.spell)&&r.surface||
      r.spell==='mordenkainens-faithful-hound'||r.spell==='bigbys-hand'||r.spell==='mordenkainens-sword'||
      r.spell==='evards-black-tentacles'&&r.surface||
      ['eyebite','grasping-vine','watery-sphere'].includes(r.spell)&&r.anchor)continue;
    const prior=list.find(x=>same(x.source,r));
    if(prior)check(prior.source.rank===r.rank);
    else list.push({source:source(r),dc:e.rank>=r.rank?null:10+r.rank});
  }
  check(list.length);
  return list;
}
function dispel(s,e,draw){
  const results=eligible(s,e),rolls=[];
  const die=sides=>{
    const value=draw(sides,rolls.length);rolls.push({sides,value});return value;
  };
  for(const row of results){
    if(row.dc!==null)row.check=Support.abilityCheck(s,e.actor,{dc:row.dc,mod:e.mod,
      advantage:e.advantage,disadvantage:e.disadvantage,fearInSight:e.fearInSight},die);
    row.ended=row.dc===null||row.check.passes;
  }
  s.effects=s.effects.filter(r=>{
    if(r.target!==e.target||r.suppressed||!Conditions.inTime(s,r)||
      !results.some(x=>x.ended&&same(r,x.source)))return true;
    Conditions.detach(s,r);
    return false;
  });
  s.lastDispel={actor:e.actor,target:e.target,rank:e.rank,results,rolls};
}
// Retain the previous host flag even when it was explicitly false.
function restore(r,remove){
  const mask=r.linkMask;
  mask.sources=mask.sources.filter(x=>!remove(x));
  if(mask.sources.length)return;
  if(mask.prior===null)delete r.suppressed;
  else r.suppressed=mask.prior;
  delete r.linkMask;
  return !r.suppressed;
}
function change(r,e,clock){
  check(!instantaneous.has(r.spell));
  // A link mask alone cannot swap a sheet or withdraw a summoned body.
  check(!['wall-of-force','polymorph','summon-beast','flock-of-familiars','conjure-celestial'].includes(r.spell));
  check(id(e.by)&&!['banishment','divine-word','silvery-barbs','prismatic-spray',
    'rimes-binding-ice','spray-of-cards','power-word-pain','pyrotechnics'].includes(r.spell));
  if(e.kind==='restore'){
    check(r.linkMask?.sources.some(x=>x.by===e.by));
    return restore(r,x=>x.by===e.by);
  }else{
    check(e.kind==='suppress'&&(e.until===null||integer(e.until)&&e.until>clock));
    r.linkMask??={prior:r.suppressed??null,sources:[]};
    check(!r.linkMask.sources.some(x=>x.by===e.by));
    r.linkMask.sources.push({by:e.by,until:e.until});
    r.suppressed=true;
  }
}
// A recipient can begin concentrating during suppression. If incapacity
// actually returns, release that new focus even on a jump beyond both ends.
function resumed(s,rows){
  const lost=new Set();
  for(const r of rows)if((['paralyzed','unconscious','incapacitated','petrified'].includes(r.condition)||
      ['hypnotic-pattern','modify-memory'].includes(r.spell)&&r.condition==='charmed')&&s.casters?.[r.target]&&
      Conditions.list(s,r.target).some(c=>c.id===r.conditionId&&c.caster===r.caster&&c.instance===r.instance))
    lost.add(r.target);
  for(const actor of lost)Focus.release(s,actor);
}
function expire(s){
  const rows=s.effects.filter(r=>r.linkMask&&restore(r,x=>x.until!==null&&x.until<=s.clock));
  resumed(s,rows);
}
function reconcile(before,after){
  check(after.revision===before.revision+1&&before.clock<=after.clock);
  if(after.aidApplied||after.effects.some(r=>r.spell==='aid'))
    require('../spell-levels/2/aid.cjs').adjust(after);
  if([...before.effects,...after.effects].some(r=>r.spell==='enhance-ability'))
    require('../spell-levels/2/enhance-ability.cjs').sync(after);
  if(after.effects.some(r=>r.spell==='booming-blade'))
    after=require('../spell-levels/0/booming-blade.cjs').clean(after);
  if(after.effects.some(r=>r.spell==='mind-sliver'))
    after=require('../spell-levels/0/mind-sliver.cjs').clean(after);
  if(after.effects.some(r=>attackEffects.timed(r.spell)||r.spell==='frostbite'||r.spell==='vicious-mockery')){
    check(integer(after.turnNo));
    after=attackEffects.clean({...after});
    after.effects=after.effects.filter(r=>!['frostbite','vicious-mockery'].includes(r.spell)||r.through>=after.turnNo);
  }
  if(after.effects.some(r=>r.linkMask)){
    after=structuredClone(after);
    expire(after);
  }
  if(after.banishmentTransit)after=require('../spell-levels/4/banishment.cjs').reconcile(after);
  if(after.effects.some(r=>r.spell==='divine-word'&&r.barredPlane))
    after=require('../spell-levels/7/divine-word.cjs').reconcile(after);
  if(before.effects.some(r=>r.spell==='haste'))
    after=require('../spell-levels/3/haste.cjs').reconcile(before,after);
  if(before.effects.some(r=>r.spell==='reverse-gravity'))
    after=require('../spell-levels/7/reverse-gravity.cjs').reconcile(before,after);
  if(before.effects.some(r=>r.spell==='animal-messenger'))
    after=require('../spell-levels/2/animal-messenger.cjs').reconcile(before,after);
  if(before.effects.some(r=>r.spell==='wristpocket'))
    after=require('../spell-levels/2/wristpocket.cjs').reconcile(before,after);
  if(before.effects.some(r=>r.spell==='levitate'))
    after=require('../spell-levels/2/levitate.cjs').reconcile(before,after);
  if([...before.effects,...after.effects].some(r=>r.spell==='gentle-repose'))
    after=require('../spell-levels/2/gentle-repose.cjs').reconcile(before,after);
  if(before.effects.some(r=>r.spell==='web'))
    after=require('../spell-levels/2/web.cjs').reconcile(before,after);
  if(before.effects.some(r=>r.spell==='moonbeam'))
    after=require('../spell-levels/2/moonbeam.cjs').reconcile(before,after);
  if(before.effects.some(r=>r.spell==='whirlwind'))
    after=require('../spell-levels/7/whirlwind.cjs').reconcile(before,after);
  if(after.effects.some(r=>r.spell==='tether-essence'))
    after=require('../spell-levels/7/tether-essence.cjs').reconcile(after);
  if(after.effects.some(r=>r.spell==='warding-bond'))
    after=require('../spell-levels/2/warding-bond.cjs').reconcile(after);
  if(before.effects.some(r=>r.spell==='delayed-blast-fireball'))
    after=require('../spell-levels/7/delayed-blast-fireball.cjs').stage(before,after);
  if([...before.effects,...after.effects].some(r=>Object.hasOwn(world,r.spell)))
    after=require('../spell-build/integration/world.cjs').reconcile(before,after);
  if(after.socialWitnesses?.some(w=>w.spell==='friends'&&!w.settled))
    after=require('../spell-build/integration/knowledge-social.cjs').hooks({id:'friends'}).reconcile(before,after);
  if([...before.effects,...after.effects].some(r=>r.spell==='unseen-servant'))
    after=require('../spell-build/integration/knowledge-companions.cjs').hooks({id:'unseen-servant'}).expire(after);
  after=Duration.reconcile(before,after);
  if(after.effects.some(r=>r.spell==='color-spray')||Object.values(after.units).some(u=>u.stable===true))
    after=Pools.clean(after);
  after=Combat.clean(before,after);
  // Early loss only. The World clock boundary still belongs to the
  // explicit expiry settlement. Do not run a different group's reducer.
  for(const r of before.effects){
    if(r.spell!=='summon-beast'||after.clock>=r.until||after.effects.some(x=>same(x,r)))continue;
    const roster=require('../spell-world/roster.cjs');
    roster.ready(before);
    const g=after.summons?.[r.group];
    const members=before.summons[r.group].members;
    if(!g&&members.every(k=>!after.units[k]))continue; // source owner already settled
    check(g&&same(g,r)&&g.members.length===1&&members.length===1&&g.members[0]===members[0]&&
      g.order==='after-caster'&&!g.circle&&!g.uncontrolled&&g.until===r.until);
    const k=g.members[0],u=after.units[k];
    const ties=['heldBy','carriedBy','wornBy','rider','mount','attached'];
    check(u&&!u.items?.length&&!ties.some(t=>u[t])&&after.turn?.active!==k&&!after.transforms?.[k]&&
      !Object.values(after.units).some(v=>ties.some(t=>v[t]===k)));
    const rest={...after.summons};
    delete rest[r.group];
    after=require('../spell-rulings/summons.cjs').reconcile({...after,summons:{[r.group]:g}});
    check(!after.units[k]&&!after.summons);
    if(Object.keys(rest).length)after.summons=rest;
  }
  const out=Controlled.reconcile(before,after);
  if(!out.attackModifiers||![...before.effects,...out.effects].some(r=>r.condition==='invisible'))return out;
  const attackModifiers=structuredClone(out.attackModifiers);
  require('./attacks.cjs').restoreModifiers(before,out,attackModifiers);
  return {...out,attackModifiers};
}
function event(s,e,draw){
  reviewed(s,e);
  const next=structuredClone(s);
  if(e.kind==='dispel')dispel(next,e,draw);
  else{
    const rows=selected(next,e.source);
    if(e.kind==='dismiss'){
      const {caster,instance,spell}=e.source;
      // These groups need the source owner's explicit detach approval.
      check(!['flock-of-familiars','conjure-celestial'].includes(spell));
      check(caster===e.actor&&rows.every(r=>r.concentration));
      const live=Focus.current(next,caster);
      check(live?.spell===spell&&live.instance===instance&&next.effects.every(r=>
        !r.concentration||r.caster!==caster||same(r,e.source)&&r.rank===e.source.rank));
      Focus.release(next,caster);
    }else resumed(next,rows.filter(row=>change(row,e,next.clock)));
  }
  next.revision++;
  return reconcile(s,next);
}
// Same staged mutation contract as Support.advance. Expire the underlying
// spell first at equal deadlines. Never bring back a detached effect.
function elapse(next,seconds){
  check(!next.focusSave&&!next.pendingBlast&&integer(seconds)&&seconds>=0&&integer(next.clock+seconds));
  const stop=next.clock+seconds,points=new Set([stop]),events=[];
  for(const t of Object.values(next.banishmentTransit??{}))
    if(t.until>next.clock&&t.until<stop)points.add(t.until);
  for(const row of next.effects)for(const x of row.linkMask?.sources??[])
    if(x.until!==null&&x.until>next.clock&&x.until<stop)points.add(x.until);
  for(const time of [...points].sort((a,b)=>a-b)){
    events.push(...Support.advance(next,time-next.clock));
    expire(next);
    if(next.banishmentTransit)require('../spell-levels/4/banishment.cjs').settle(next);
  }
  return events;
}
function advance(s,seconds){
  const next=structuredClone(s);
  elapse(next,seconds);next.revision++;
  return reconcile(s,next);
}
// Only an authenticated, consecutive host turn can run the two start
// effects. Neither walking nor resuming a journal creates a fresh turn.
function turnStart(before,after,scene){
  check(after.revision===before.revision+1&&integer(before.turnSerial)&&
    after.turnSerial===before.turnSerial+1&&after.turn?.active&&after.units[after.turn.active]&&
    !after.interrupt&&!after.pending&&!after.turn.prompt);
  let next=after;
  if(next.effects.some(r=>r.spell==='raulothims-psychic-lance'))
    next=require('../spell-levels/4/raulothims-psychic-lance.cjs').start(next);
  if(next.effects.some(r=>r.spell==='aura-of-life'))
    next=require('../spell-levels/4/aura-of-life.cjs').turnStart(before,next,scene);
  return reconcile(before,next);
}
module.exports={eligible,event,reconcile,elapse,advance,turnStart};
