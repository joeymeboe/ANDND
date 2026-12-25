'use strict';
// Offline adjudication of a *single* hook, with authoritative facts supplied
// by a rules reader. Nothing here authorizes sight, reactions, rolls or costs.
const {check,fields,plain}=require('../validate.cjs');
const num=(n,min=0,max=1000000)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const legal=v=>check(v,'Ineligible event');
const bool=v=>typeof v==='boolean';
const roll=v=>num(v,1,20);
const types={id:v=>typeof v==='string'&&/^[a-z-]+$/.test(v),b:bool,n:num,d:roll,s:x=>num(x,-100,100),a:x=>Array.isArray(x)&&x.length>=1&&x.length<=32&&x.every(roll)};
const entries=new Map();
function on(slug,kind,schema,fn){
  const id=slug+'/'+kind;
  legal(!entries.has(id));
  const args=schema?schema.split(' ').map(arg=>arg.split(':')):[];
  entries.set(id,(event,p)=>{
    fields(event,['kind',...args.map(([k])=>k)]);
    for(const [k,t='b'] of args)legal(types[t](event[k]));
    return fn(event,p);
  });
}
function resolve(slug,event,p){
  plain(event);
  legal(typeof event.kind==='string');
  const run=entries.get(slug+'/'+event.kind);
  legal(run);
  return run(event,p);
}
const advantage={advantage:true};
const reaction={reaction:1};
const bonus={bonus:1};
// Returned sources of advantage are merged by the caller with ordinary
// advantage/disadvantage. No event erases unrelated modifiers or cover.
on('actor','impersonate','deceptionOrPerformance passing mimic',(e,p)=>{
  legal(e.deceptionOrPerformance&&(e.passing||p.revised&&e.mimic));return advantage;
});
on('actor','imitate','heardSeconds:n insight:s deception:s',(e,p)=>{
  legal(!p.revised&&e.heardSeconds>=60);return {detected:e.insight>e.deception};
});
on('actor','help','action allyAttack distance:n sees hears',(e,p)=>{
  legal(p.revised&&e.action&&e.allyAttack&&e.distance<=30&&(e.hears||e.sees));return {action:1,aid:true};
});
on('alert','surprise','conscious',e=>{legal(e.conscious);return {surprised:false}});
on('alert','attack','unseen hidden',(e,p)=>{legal(p.revised?e.hidden:e.unseen);return {ignoreUnseenAdvantage:true}});
on('athlete','stand','prone remaining:n',e=>{legal(e.prone&&e.remaining>=5);return {feet:5}});
on('athlete','travel','swim climb',(e,p)=>{
  legal(e.climb!==e.swim&&(p.revised||e.climb));return {extraFeetPerFoot:0};
});
on('athlete','jump','runup:n',(e,p)=>{legal(p.revised||e.runup>=5);return {running:true}});
on('athlete','ready','triggered usingReaction speed:n moved:n',(e,p)=>{
  legal(p.revised&&e.triggered&&e.usingReaction);return {maxFeet:Math.max(0,e.speed-e.moved)};
});
on('charger','dash','bonus oneDirection',(e,p)=>{
  legal(p.revised&&e.bonus&&e.oneDirection);return {...bonus,dash:true,passAsAlly:true};
});
on('charger','damage','charging opportunity',(e,p)=>{
  legal(p.revised&&e.charging&&e.opportunity);return {resistance:true};
});
on('charger','shove','charged feet:n reach bonus actionDash straight',(e,p)=>{
  legal(e.reach);
  if(p.revised){legal(e.charged&&e.feet>=10);return {...advantage,maxPushOnSuccess:10,alsoProne:true}}
  legal(e.bonus&&e.actionDash);return {...bonus,maxPushOnSuccess:e.straight&&e.feet>=10?10:5};
});
on('charger','strike','actionDash bonus straight feet:n melee',(e,p)=>{
  legal(!p.revised&&e.actionDash&&e.bonus&&e.melee);return {...bonus,damageBonus:e.straight&&e.feet>=10?5:0};
});
on('crossbow-expert','loading','proficient crossbow',e=>{
  legal(e.proficient&&e.crossbow);return {ignoreLoading:true};
});
on('crossbow-expert','ranged','ranged closeHostile',e=>{
  legal(e.ranged&&e.closeHostile);return {ignoreCloseDisadvantage:true};
});
on('crossbow-expert','extra','bonus attackAction oneHanded holdingHandCrossbow ammoReady',e=>{
  legal(Object.values(e).every(Boolean));return {...bonus,handCrossbow:true};
});
on('defensive-duelist','parry','reaction melee hit other finesse proficient ac:n total:s critical',(e,p)=>{
  legal(e.reaction&&e.melee&&e.hit&&e.other&&e.finesse&&e.proficient);
  const ac=e.ac+p.proficiency;return {...reaction,ac,hit:e.critical||e.total>=ac};
});
on('dual-wielder','pair','distinct bothMelee oneHanded',e=>{
  legal(e.distinct&&e.bothMelee);return {acBonus:1,ignoreLight:e.oneHanded};
});
on('dual-wielder','draw-or-stow','ordinary oneHanded',e=>{
  legal(e.ordinary&&e.oneHanded);return {limit:2};
});
on('dungeon-delver','trap-save','trap',e=>{legal(e.trap);return advantage});
on('dungeon-delver','trap-damage','trap',e=>{legal(e.trap);return {resistance:true}});
on('dungeon-delver','door','nonmagical feet:n search',(e,p)=>{
  if(!p.revised){legal(e.search);return advantage}
  legal(e.nonmagical&&e.feet<=15);return {detectPresence:true};
});
on('dungeon-delver','pace','fast',e=>{
  legal(e.fast);return {ignoreFastPenalty:true};
});
on('grappler','attack','grappledBySelf shovedSincePreviousTurn',(e,p)=>{
  legal(e.grappledBySelf||p.revised&&e.shovedSincePreviousTurn);return advantage;
});
on('grappler','drag','grappledBySelf',(e,p)=>{legal(p.revised&&e.grappledBySelf);return {ignoreHalfSpeed:true}});
on('grappler','stop','opportunity reaction grappleLegal success',(e,p)=>{
  legal(p.revised&&e.opportunity&&e.reaction&&e.grappleLegal);return {...reaction,stop:e.success,grapple:false};
});
on('grappler','pin','action grappledBySelf success',(e,p)=>{
  legal(!p.revised&&e.action&&e.grappledBySelf);return {action:1,bothRestrainedUntilRelease:e.success};
});
on('great-weapon-master','extra','ownTurn meleeWeapon critical dropped bonus',e=>{
  legal(e.ownTurn&&e.meleeWeapon&&(e.critical||e.dropped)&&e.bonus);return {...bonus,meleeWeaponAttack:true};
});
on('great-weapon-master','power','before melee heavy proficient',e=>{
  legal(e.before&&e.melee&&e.heavy&&e.proficient);return {attack:-5,onHit:10};
});
on('healer','stabilize','dying stabilizedWithKit',e=>{legal(e.dying&&e.stabilizedWithKit);return {restore:1}});
on('healer','tend','action kitUses:n tendedSinceRest face:n hitDice:n missing:n',e=>{
  legal(e.action&&e.kitUses&&!e.tendedSinceRest&&num(e.face,1,6)&&e.hitDice&&e.missing);
  return {action:1,kitUses:1,healed:Math.min(e.missing,e.face+4+e.hitDice),lockUntilTargetRest:true};
});
on('heavy-armor-master','damage','heavy nonmagicalAttack nonmagicalWeapon physical amount:n',(e,p)=>{
  legal(e.heavy&&(p.revised?e.nonmagicalWeapon:e.nonmagicalAttack)&&e.physical);return {beforeResistance:Math.max(0,e.amount-3)};
});
on('inspiring-leader','inspire','minutes:n targets:n allFriendly allPerceive allUnderstand farthest:n anySpent',(e,p)=>{
  legal(e.minutes>=10&&num(e.targets,1,6)&&e.allFriendly&&e.allPerceive&&e.allUnderstand&&e.farthest<=30&&!e.anySpent);
  return {tempHp:p.level+p.mods.cha,lockUntilTargetRest:true};
});
on('keen-mind','recall','witnessed withinCalendarMonth',e=>{legal(e.witnessed&&e.withinCalendarMonth);return {accurate:true}});
on('lightly-armored','tumble','light acrobatics enemySpace',(e,p)=>{
  legal(p.revised&&e.light&&e.acrobatics&&e.enemySpace);return advantage;
});
on('linguist','cipher','taught magic intelligenceTotal:s',(e,p)=>{
  const dc=p.scores.int+p.proficiency;
  return {dc,read:e.taught||e.magic||e.intelligenceTotal>=dc};
});
on('linguist','read','minutes:n magical',(e,p)=>{legal(p.revised&&e.minutes>=60&&!e.magical);return {decode:true}});
on('lucky','luck','ownTest incomingAttack beforeResult points:n otherLuck extra:d chooseExtra',e=>{
  legal(e.ownTest!==e.incomingAttack&&e.beforeResult&&num(e.points,1,3));
  return {spend:1,cancelled:e.otherLuck,replacement:e.otherLuck||!e.chooseExtra?null:e.extra};
});
on('lucky','recover','longRest',e=>{legal(e.longRest);return {points:3}});
on('mage-slayer','cast','reaction distance:n cast meleeLegal',e=>{
  legal(e.reaction&&e.distance<=5&&e.cast&&e.meleeLegal);return {...reaction,meleeWeaponAttack:true};
});
on('mage-slayer','focus','damaged concentrating',e=>{
  legal(e.damaged&&e.concentrating);return {disadvantage:true};
});
on('mage-slayer','save','castDistance:n spell',e=>{legal(e.spell&&e.castDistance<=5);return advantage});
on('medium-armor-master','armor','medium', (e,p)=>{
  legal(e.medium);return {dexAC:Math.min(3,p.mods.dex),ignoreArmorStealth:true};
});
on('mobile','travel','dashedThisTurn difficult',e=>{legal(e.dashedThisTurn&&e.difficult);return {ignoreDifficult:true}});
on('mobile','leave','meleeAttackOnThisCreatureThisTurn',e=>{
  legal(e.meleeAttackOnThisCreatureThisTurn);return {avoidOpportunity:true};
});
on('mounted-combatant','attack','mounted able melee targetSmaller unmounted',e=>{
  legal(Object.values(e).every(Boolean));return advantage;
});
on('mounted-combatant','redirect','mounted able targetsRider targetsMount',(e,p)=>{
  legal(e.mounted&&e.able&&e.targetsRider!==e.targetsMount&&(e.targetsMount||p.revised));
  return {redirect:e.targetsMount?'rider':'mount'};
});
on('mounted-combatant','evade','mounted able mountDexHalf success amount:n',e=>{
  legal(e.mounted&&e.able&&e.mountDexHalf);return {damage:e.success?0:Math.floor(e.amount/2)};
});
on('mounted-combatant','save','mounted able mountWis',(e,p)=>{
  legal(p.revised&&e.mounted&&e.able&&e.mountWis);return advantage;
});
on('observant','read','seesMouth speaking understands',e=>{legal(Object.values(e).every(Boolean));return {lipRead:true}});
on('savage-attacker','reroll','meleeWeapon spent sides:n dice:a reroll:a chooseNew',(e,p)=>{
  legal(!p.revised&&e.meleeWeapon&&!e.spent&&[4,6,8,10,12].includes(e.sides)&&e.dice.length===e.reroll.length&&
    [...e.dice,...e.reroll].every(d=>d<=e.sides));
  return {spentThisTurn:true,total:(e.chooseNew?e.reroll:e.dice).reduce((n,d)=>n+d,0)};
});
on('savage-attacker','critical','weapon natural:d',(e,p)=>{
  legal(p.revised&&e.weapon);return {critical:e.natural>=p.weaponCritical};
});
on('sentinel','hit','opportunity hit largeOrSmaller',(e,p)=>{
  legal(e.opportunity&&e.hit&&(!p.revised||e.largeOrSmaller));return {speedUntilTurnEnd:0};
});
on('sentinel','leave','inReach disengaged',e=>{
  legal(e.inReach&&e.disengaged);return {ignoreDisengage:true};
});
on('sentinel','defend','reaction otherTarget targetSentinel withinReach feet:n meleeLegal',(e,p)=>{
  legal(e.reaction&&e.otherTarget&&!e.targetSentinel&&e.meleeLegal&&(p.revised?e.withinReach:e.feet<=5));
  return {...reaction,meleeWeaponAttack:true};
});
on('sharpshooter','ranged','rangedWeapon longRange partialCover',e=>{
  legal(e.rangedWeapon&&(e.longRange||e.partialCover));return {ignoreLong:e.longRange,ignorePartialCover:e.partialCover};
});
on('sharpshooter','power','before ranged rangedWeapon proficient',e=>{
  legal(Object.values(e).every(Boolean));return {attack:-5,onHit:10};
});
on('shield-master','shove','shield attacked bonus feet:n',e=>{
  legal(e.shield&&e.attacked&&e.bonus&&e.feet<=5);return {...bonus,shove:true};
});
on('shield-master','save','shield able soleTarget dex acBonus:n',e=>{
  legal(e.shield&&e.able&&e.soleTarget&&e.dex);return {saveBonus:e.acBonus};
});
on('shield-master','evade','shield reaction dexHalf success',e=>{
  legal(Object.values(e).every(Boolean));return {...reaction,damage:0};
});
on('skulker','hide','lightObscurity',e=>{legal(e.lightObscurity);return {mayHide:true}});
on('skulker','bonus-hide','bonus legalHide',(e,p)=>{
  legal(p.revised&&e.bonus&&e.legalHide);return {...bonus,hide:true};
});
on('skulker','miss','hidden missed weapon ranged',(e,p)=>{
  legal(e.hidden&&e.missed&&e.weapon&&(e.ranged||p.revised));return {retainHidden:true};
});
on('skulker','dim','dim sightPerception',e=>{legal(e.dim&&e.sightPerception);return {ignoreDimDisadvantage:true}});
on('tough','level','newLevel:n',(e,p)=>{legal(e.newLevel===p.level+1&&e.newLevel<=20);return {extraMaxHp:2}});
on('war-caster','focus','damage concentrationSave',e=>{legal(e.damage&&e.concentrationSave);return advantage});
on('war-caster','somatic','handsOccupiedByWeaponOrShield somatic',e=>{
  legal(e.handsOccupiedByWeaponOrShield&&e.somatic);return {allowSomatic:true};
});
on('war-caster','cast','reaction hostile movement opportunity oneAction onlyTarget',e=>{
  legal(Object.values(e).every(Boolean));return {...reaction,substituteSpell:true};
});

on('polearm-master','strike','weapon:id attackAction bonus exclusive',(e,p)=>{
  legal(e.attackAction&&e.bonus&&(p.revised||e.exclusive)&&
    (['glaive','halberd','quarterstaff'].includes(e.weapon)||!p.revised&&e.weapon==='spear'));
  return {...bonus,die:4,damage:'bludgeoning',sameModifier:true};
});
on('polearm-master','enter','weapon:id enteredReach reaction otherwiseLegal',(e,p)=>{
  legal(e.enteredReach&&e.reaction&&e.otherwiseLegal&&
    (['glaive','halberd','quarterstaff','pike'].includes(e.weapon)||!p.revised&&e.weapon==='spear'));
  return {mayTakeOpportunity:true};
});
on('tavern-brawler','grapple','ownTurn bonus hit unarmed improvised legalGrapple',e=>{
  legal(e.ownTurn&&e.bonus&&e.hit&&(e.unarmed||e.improvised)&&e.legalGrapple);
  return {...bonus,grappleAttempt:true};
});
on('tavern-brawler','object','weightHundredths:n sizeDifference:s hands:n approvedUse',(e,p)=>{
  legal(p.revised&&e.approvedUse&&e.weightHundredths<p.capacity*100&&e.sizeDifference<=1&&num(e.hands,1,2));
  return {die:e.hands===1?6:8};
});
on('weapon-master','range','thrown ranged long',(e,p)=>{
  legal(p.revised&&e.thrown&&e.ranged&&e.long);return {ignoreLong:true};
});
on('martial-adept','recover','short long',(e,p)=>{
  legal(e.short!==e.long);return {restoreFeatDice:p.dice};
});
on('martial-adept','maneuver','maneuver:id stat:id available:n ordinaryTrigger alreadyUsed face:n',(e,p)=>{
  legal(p.maneuvers.includes(e.maneuver)&&['str','dex'].includes(e.stat)&&num(e.available,1,p.dice)&&
    e.ordinaryTrigger&&!e.alreadyUsed&&num(e.face,1,p.sides));
  return {remaining:e.available-1,face:e.face,dc:8+p.proficiency+p.mods[e.stat]};
});
module.exports={resolve};
