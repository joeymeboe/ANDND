'use strict';
// Build-time, host-only dependency index. A need can apply to just one mode
// of a spell. It never selects that mode or approves a cast. The owning
// handler still has to validate the grant, quote, scene and concrete proof.
const decisions=require('../dm-spell-modes.json');
const details=require('../dm-spell-parameters.json');
const base='0585532f6a05d7d3a5fb1216dd9ee9ecbd3649caa13d91e4e1a3a8cdeab8eab4';
if(decisions.revision!==3||details.revision!==4||decisions.baseSha256!==base||details.baseSha256!==base)
  throw Error('Review the world decision index against the current spell library.');
const modes=new Map(decisions.rows.map(row=>[row.id,row]));
const parameters=new Map(details.rows.map(row=>[row.id,row]));

// References are for locating the existing contract, never dynamic imports
// or a sequence to execute. Some contracts have their own state writers.
const contracts=new Map(), bySpell=new Map();
function define(need,hooks,ids='',decision){
  if(contracts.has(need))throw Error('Duplicate world need '+need);
  contracts.set(need,{hooks:hooks.split(' ').sort(),decision});
  for(const id of ids.split(/\s+/).filter(Boolean)){
    if(!modes.has(id))throw Error('Unreviewed spell ID in world index '+id);
    if(!bySpell.has(id))bySpell.set(id,new Set());
    bySpell.get(id).add(need);
  }
}
function hooksFor(need){
  return contracts.get(need)?.hooks.slice()??[];
}

// Every route must stay behind the host's current-context check. These are
// alternative scene sources, not a promise of support in any particular mode.
define('scene-authority','spell-world/cast.cjs#open spell-world/pending.cjs#ordinary spell-decision.cjs#authorize');
define('observer','spell-world/scene.cjs#adapt spell-world/scene.cjs#offers spell-world/targets.cjs#preview spell-world/targets.cjs#board spell-world/targets.cjs#field');
define('measured-range','spell-world/geometry.cjs#distance spell-world/targets.cjs#bind',
  'misty-step far-step lightning-lure');
define('touch','spell-world/targets.cjs#bind');
define('sight','spell-world/scene.cjs#adapt spell-world/zones.cjs#sight spell-world/surfaces.cjs#sight',
  'hold-person control-flames mold-earth shape-water far-step scatter teleport chain-lightning');
define('hearing','spell-rulings/knowledge.cjs#localSenses');
define('willing','spell-rulings/host.cjs#subject','plane-shift teleport');
define('ordered-targets','spell-world/targets.cjs#bind spell-world/targets.cjs#verify',
  'acid-splash chain-lightning scorching-ray eldritch-blast magic-missile hold-person steel-wind-strike');
define('linked-targets','spell-world/targets.cjs#verify spell-levels/6/chain-lightning.cjs#bind',
  'chain-lightning','primary-and-branch-rays');
define('direction','spell-rulings/bursts.cjs#directed spell-levels/3/lightning-bolt.cjs#bind');
define('measured-rays','spell-world/targets.cjs#board spell-world/targets.cjs#field spell-world/targets.cjs#verify',
  'fire-bolt scorching-ray chain-lightning hold-person eldritch-blast magic-missile lightning-bolt fireball snillocs-snowball-swarm flame-strike circle-of-death');
define('point','spell-world/targets.cjs#bind spell-world/geometry.cjs#graph',
  'fireball control-flames mold-earth shape-water');
define('area','spell-world/targets.cjs#bind spell-rulings/bursts.cjs#measured spell-rulings/bursts.cjs#victims',
  'fireball shatter cloud-of-daggers snillocs-snowball-swarm silence spike-growth erupting-earth hunger-of-hadar hypnotic-pattern sleet-storm stinking-cloud tidal-wave gravity-sinkhole ice-storm flame-strike insect-plague maelstrom synaptic-static circle-of-death reverse-gravity');
define('burst-paths','spell-levels/3/fireball.cjs#bind spell-levels/3/fireball.cjs#preview',
  'fireball','impact-and-cover');
define('objects','spell-world/scene.cjs#adapt spell-world/objects.cjs#confirmed',
  'fire-bolt scorching-ray chain-lightning teleport rope-trick shatter disintegrate catapult mage-hand magic-weapon animate-objects arcane-lock knock mending telekinesis heat-metal immovable-object wristpocket leomunds-secret-chest');
define('ignition','spell-world/ignition.cjs#ignite spell-world/ignition.cjs#onHit',
  'fire-bolt fireball lightning-bolt burning-hands');
define('clock','spell-world/field.cjs#reader spell-engine/links.cjs#elapse');
define('focus','spell-focus.cjs#current');
define('reaction','spell-engine/reactions.cjs#create');
define('reviewed-choice','spell-rulings/host.cjs#choice spell-options.cjs#options');
define('follow-up','spell-followups.cjs#create');
define('adjudication','spell-rulings/host.cjs#choice','','private-ruling');

// Motion, teleportation, openings and terrain are distinct. In particular,
// the cast range need not measure the distance to the eventual destination.
define('path','spell-world/motion.cjs#leg spell-world/movement.cjs#step spell-world/contacts.cjs#start spell-world/contacts.cjs#settle',
  'jump longstrider kinetic-jaunt spider-climb tree-stride ashardalons-stride fly wind-walk gaseous-form');
define('forced-motion','spell-world/motion.cjs#compel spell-world/contacts.cjs#settle',
  'lightning-lure thunderwave thunderous-smite dissonant-whispers gust-of-wind gravity-sinkhole telekinesis maelstrom whirlwind','measured-path');
define('altitude','spell-world/altitude.cjs#held spell-world/falling.cjs#stage',
  'fly feather-fall levitate earthbind reverse-gravity wind-walk gaseous-form','vertical-clearance');
define('landing','spell-world/relocation.cjs#measured spell-world/relocation.cjs#empty spell-world/space.cjs#land',
  'misty-step far-step vortex-warp dimension-door scatter steel-wind-strike tree-stride transport-via-plants arcane-gate teleport teleportation-circle plane-shift word-of-recall','approved-landing');
define('arrival-window','spell-world/arrivals.cjs#ready spell-world/arrivals.cjs#repeat',
  'far-step gravity-sinkhole','contact-free-frame');
define('journey','spell-world/relocation.cjs#location spell-world/journey.cjs#destination spell-world/transition.cjs#clear',
  'teleport teleportation-circle plane-shift word-of-recall transport-via-plants dream-of-the-blue-veil','authorized-destination');
define('plane','spell-world/relocation.cjs#location',
  'plane-shift banishment etherealness banishing-smite','planar-destination');
define('passage','spell-world/passage.cjs#cross spell-world/objects.cjs#canOpen',
  'arcane-lock knock','approved-openings');
define('portal','spell-levels/4/gate-seal.cjs#blocks spell-levels/5/teleportation-circle.cjs#cross spell-levels/6/arcane-gate.cjs#cross spell-levels/6/transport-via-plants.cjs#cross',
  'gate-seal teleportation-circle arcane-gate transport-via-plants','approved-openings');
define('temporary-opening','spell-levels/5/passwall.cjs#project spell-levels/5/passwall.cjs#step spell-levels/5/passwall.cjs#expire',
  'passwall','closure-and-ejection');
define('pocket','spell-world/pocket.cjs#allows spell-world/pocket.cjs#climb',
  'rope-trick','access-and-return');
define('site','spell-world/sites.cjs#at spell-world/sites.cjs#allowed',
  'mirage-arcane temple-of-the-gods','reviewed-site');
define('terrain','spell-world/geometry.cjs#graph spell-world/space.cjs#blocked',
  'mold-earth shape-water move-earth transmute-rock stone-shape passwall spike-growth plant-growth erupting-earth wall-of-stone','measured-terrain');
define('element','spell-world/elements.cjs#define',
  'control-flames mold-earth shape-water','local-material');
define('barrier','spell-levels/5/wall-of-force.cjs#place spell-levels/7/forcecage.cjs#project spell-levels/7/forcecage.cjs#escape',
  'wall-of-force forcecage','measured-cuts');
define('surface','spell-world/surfaces.cjs#geometry spell-world/surfaces.cjs#sight spell-world/surfaces.cjs#step',
  'wall-of-fire wall-of-light wall-of-sand wall-of-ice wall-of-thorns wall-of-water wall-of-stone wind-wall blade-barrier','measured-cuts');
define('zone','spell-world/zones.cjs#trace spell-world/zones.cjs#boundary spell-world/movement.cjs#area spell-engine/fields.cjs#step',
  'cloud-of-daggers darkness daylight fog-cloud hunger-of-hadar insect-plague moonbeam silence sleet-storm spike-growth spirit-guardians stinking-cloud web cloudkill','area-boundary');
define('ward','spell-world/wards.cjs#live spell-world/wards.cjs#inside',
  'forbiddance guards-and-wards druid-grove hallow temple-of-the-gods mordenkainens-private-sanctum symbol glyph-of-warding','ward-footprint');

// An observer's local receipts, remote viewpoint and private knowledge do
// not become party facts. A summoned profile is not a turn or a command.
define('knowledge','spell-rulings/knowledge.cjs#perceive spell-rulings/knowledge.cjs#view',
  'clairvoyance arcane-eye project-image scrying detect-thoughts encode-thoughts modify-memory warp-sense find-traps find-the-path locate-object locate-creature locate-animals-or-plants detect-magic identify legend-lore augury divination commune commune-with-nature contact-other-plane speak-with-dead','witnessed-facts');
define('sensor','spell-levels/3/nondetection.cjs#permits spell-levels/4/mordenkainens-private-sanctum.cjs#blocks '+
  'spell-levels/3/clairvoyance.cjs#observe spell-levels/4/arcane-eye.cjs#observe spell-levels/5/scrying.cjs#observe spell-levels/7/project-image.cjs#observe',
  'clairvoyance arcane-eye project-image scrying','authorized-viewpoint');
define('senses','spell-rulings/knowledge.cjs#localSenses spell-rulings/knowledge.cjs#comprehends',
  'darkvision see-invisibility true-seeing invisibility greater-invisibility beast-sense comprehend-languages tongues speak-with-animals');
define('influence','spell-rulings/influence.cjs#reviewed spell-rulings/knowledge.cjs#understands',
  'suggestion mass-suggestion command charm-person charm-monster geas dominate-person modify-memory fast-friends','reviewed-response');
define('summon','spell-rulings/summons.cjs#reconcile spell-world/roster.cjs#ready',
  'find-familiar find-steed find-greater-steed flock-of-familiars summon-beast summon-fey summon-shadowspawn summon-undead summon-aberration summon-construct summon-elemental summon-celestial summon-draconic-spirit summon-fiend conjure-animals conjure-elemental conjure-fey conjure-celestial summon-greater-demon summon-lesser-demons','approved-profile-and-placement');
define('controlled-turn','spell-engine/controlled.cjs#event spell-engine/controlled.cjs#command spell-rulings/raised.cjs#command dm-spell-called.cjs#orders',
  'animate-objects animate-dead create-undead danse-macabre','controller-and-order');
define('construct','spell-levels/5/animate-objects.cjs#command spell-world/constructs.cjs#execute',
  'animate-objects','contact-free-frame');

function describeWorld(row){
  if(!row||typeof row.id!=='string'||!row.id||!Number.isSafeInteger(row.level)||row.level<0)
    throw TypeError('Expected one canonical spell row.');
  const {id,range,tags=[],casting=[],duration=[]}=row;
  const mode=modes.get(id),detail=parameters.get(id);
  const needs=new Set(['scene-authority','observer',...(bySpell.get(id)??[])]);
  const unresolved=new Set();
  const [shape,unit,size]=Array.isArray(range)?range:[];
  if(['cone','line','radius','cube','hemisphere'].includes(shape))needs.add('area');
  else if(shape!=='point')unresolved.add('range-review');
  if(['feet','miles'].includes(unit)&&Number.isFinite(size)&&size>0)needs.add('measured-range');
  else if(unit==='touch')needs.add('touch');
  else if(unit==='sight')needs.add('sight');
  else if(unit!=='self')unresolved.add('range-review');

  // Subject codes come from the reviewed parameter table, not a name,
  // damage type, school or keyword search in spell prose.
  const terms=new Set(detail?.subject?.split('-'));
  if(terms.has('visible')||terms.has('sight'))needs.add('sight');
  if(['cone','line'].includes(shape)||terms.has('line')||terms.has('cone'))needs.add('direction');
  if(terms.has('willing'))needs.add('willing');
  if(terms.has('audible')||detail?.triggers?.includes('hearing'))needs.add('hearing');
  if(terms.has('point')||terms.has('ground')||terms.has('space'))needs.add('point');
  if(['subset','group','pair','cluster','creatures'].some(t=>terms.has(t)))needs.add('ordered-targets');
  if(['cone','line','cube','circle','square','surrounding','area'].some(t=>terms.has(t)))needs.add('area');
  if(['object','weapon','quiver','chair'].some(t=>terms.has(t)))needs.add('objects');
  if(needs.has('sight')||needs.has('direction'))needs.add('measured-rays');
  if(tags.includes('concentration'))needs.add('focus');
  if(tags.includes('ritual')||duration.some(([type])=>type==='timed')||casting.some(([,u])=>['minute','hour'].includes(u)))
    needs.add('clock');
  if(casting.some(([,u])=>u==='reaction'))needs.add('reaction');

  const kinds=new Set([...(mode?.facets??[]),...(mode?.structure??[])].map(([,kind])=>kind));
  if(mode?.parameters?.length||detail?.parameters?.length||kinds.has('choose')||kinds.has('target'))
    needs.add('reviewed-choice');
  if(detail?.follow?.length||kinds.has('follow'))needs.add('follow-up');
  if(kinds.has('adjudicate')||kinds.has('roll-or-dm'))needs.add('adjudication');
  if(!mode)unresolved.add('world-review');
  else if(!detail&&!bySpell.has(id))unresolved.add('subject-review');
  for(const need of needs){
    const {decision}=contracts.get(need);
    if(decision)unresolved.add(decision);
  }
  return {needs:[...needs].sort(),unresolved:[...unresolved].sort()};
}
const capabilities=Object.freeze([...contracts.keys()].sort());
module.exports={describeWorld,hooksFor,capabilities};
