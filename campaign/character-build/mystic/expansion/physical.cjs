'use strict';
const {all,from3,element,dice,perPsi,damage,half,save,mind,action,bonus,reaction,unspecified,
  creature,ally,nearby,self,area,minute,long,concentration,hold,family,power:p,over}=require('./definitions.cjs');
const immortal=family('immortal'),nomad=family('nomad');
const elegy={
  aberration:'exp-glimpse-of-the-void',beast:'bestial-claws',celestial:'mend-wounds',construct:'exp-shrapnel-blast',
  dragon:'exp-breath-of-the-red-dragon',elemental:'combustion',fey:'exp-exaltation',fiend:'exp-soul-harvest',
  giant:'brute-strike',humanoid:'exp-javelin-toss',monstrosity:'eye-of-horror',ooze:'corrosive-touch',
  plant:'exp-toxic-spines',undead:'exp-energy-drain'
};
const physical=['bludgeoning','piercing','slashing'];
const panacea=['blinded','poisoned','paralyzed','petrified','disease'];
const rage={bonusIf:'exp-titans-rage'};
module.exports=[
  immortal('Crimson Harvest',{resistance:'necrotic'},[
    p('Transfusion',all,action,creature,half('con','necrotic',8,perPsi(),{healDamageFraction:0.5})),
    p('Crimson Eruption',from3,action,nearby,half('con','necrotic',8,perPsi(),{healDamageFraction:0.25}),
      'instant',hold('Burst radius absent.')),
    p('Blood Frenzy',5,bonus,self,{selfDamage:damage('necrotic',8,1),speed:10,startOfTurnTemp:10,
      extraTempIfPsionicResilience:'int-modifier'},minute),
    p('Sanguine Infusion',5,action,{kind:'self-and-nearby-allies'},{resistance:'necrotic',advantageSaves:['str','dex','con']},
      minute,{extendedPrice:7,...hold('Radius absent.')})
  ]),
  immortal('Draconic Might',{damageReduction:1,types:physical},[
    p('Breath of the Red Dragon',all,action,{kind:'creatures',area:'cone'},half('dex','fire',8),
      'instant',hold('Cone length absent.')),
    p('Breath of the Bronze Dragon',from3,action,creature,{attack:'spell',...damage('lightning',8),
      maxBounces:2,bounceOnMiss:true},'instant',hold('Bounce radius and selection rule absent.')),
    p("Dragon's Roar",5,action,{kind:'nearby-enemies'},save('wis',{condition:'frightened',dropItems:true,flee:true}),
      'unspecified',hold('Fear radius and duration absent.')),
    over('Chromatic Scales')
  ]),
  immortal('Psionic Skirmishing',{fightingStyle:'two-weapon-fighting'},[
    p('Slice and Dice',2,bonus,creature,{attack:'weapon',separateRolls:2},'instant',{requires:['weapon-each-hand']}),
    p('Energy Infusion',3,bonus,{kind:'own-melee-weapons'},{choose:element,extra:dice(6,1),includesThrown:true},concentration),
    p('Psionic Alacrity',5,'free',self,{grant:'extra-attack',incompatible:['extra-attack','flawless-technique'],
      recastWhileActive:false},minute,{extendedPrice:7}),
    p('Blade Flurry',5,action,{kind:'creatures',radiusMetres:3},{attack:'melee-weapon',extra:dice(8,1)})
  ]),
  immortal('Psionic Throwing',{attack:'thrown-weapon',damageRolls:2,keep:'highest'},[
    p('Psychic Bond',2,action,{kind:'equipped-melee-weapons'},{cannotDisarm:true,returnsOnThrow:true,
      grant:'thrown',offhandIncluded:true},long,{revision:'1.3.0.18'}),
    p('Ricochet',3,reaction,{kind:'another-nearby-creature'},{when:'thrown-weapon-miss',rerollAttack:true},
      'instant',hold('Retarget radius absent.')),
    p('Deadly Precision',5,bonus,self,{thrownWeaponBonus:'int-modifier',rolls:['attack','damage']},concentration)
  ]),
  immortal('Soul Reaper',{when:'reduce-creature-to-zero',heal:'int-modifier'},[
    p('Soul Harvest',all,action,creature,half('cha','necrotic',8,perPsi(),{sidesIfAtMostHalfHp:12})),
    p('Soul Grip',3,bonus,creature,save('cha',{pullToward:'caster',autoFail:'ally'}),'instant',hold('Pull distance absent.')),
    p('Souleater',5,action,creature,{attack:'melee-spell',...damage('necrotic',4,13),psiRefundIfZero:5}),
    over('Doom',6)
  ]),
  immortal('Titanic Presence',{immunity:['prone','restrained']},[
    p('Provoke',all,action,creature,mind('cha',8,1,{mustAttack:'caster-only'}),'1-round',
      hold('Scaling beyond the stated single die is unspecified.')),
    p("Titan's Rage",3,bonus,self,{substitute:'int-for-str-checks-and-saves',advantage:['str-check','str-save'],
      meleeDamage:2,resistance:physical,disadvantage:'concentration-save',speed:-10,end:['unconscious',
        'turn-ends-without-attack-on-hostile-or-damage-taken','voluntary-free-on-own-turn']},minute),
    p('Menacing Presence',5,action,{kind:'nearby-enemies'},save('int',{forcedTarget:'caster',disadvantageVsOthers:true,
      repeat:'target-turn-end'}),minute,{...rage,...hold('Taunt radius absent.')}),
    p('Titanic Leap',5,action,{kind:'landing-point'},half('str','bludgeoning',8,perPsi(),{condition:'prone'}),
      'instant',{...rage,...hold('Leap distance and impact radius absent.')})
  ]),
  nomad('Nomadic Alchemy',{advantage:'medicine'},[
    p('Concentrated Brew',all,action,creature,half('con','poison',10,perPsi(),{condition:'drunk',seconds:60,
      surfaceRegardlessOfSave:'flammable-alcohol'}),'instant',hold('Surface size, lifespan and drunkenness need definitions.')),
    p("Philosopher's Touch",3,action,{kind:'item',must:['portable','tradable'],exclude:['currency','container','bottomless-flask']},
      {destroy:true,goldValueMultiplier:3}),
    p('Panacea',5,action,creature,{cleanseAndPrevent:panacea,maximizeHealing:true},minute),
    over('Bottomless Flask')
  ]),
  nomad('Nomadic Grace',{advantage:'acrobatics'},[
    p('Gale Slash',2,action,creature,{attacks:2,attack:'ranged-spell',...damage('slashing',6,1),plus:'melee-weapon-damage'}),
    p('Quick Draw',3,reaction,{kind:'hostile-attacker'},{when:'hit',teleport:'adjacent',attack:'melee-weapon'}),
    p('Blessing of the Winds',5,action,creature,{limit:1,weapons:'melee',includesThrown:true,
      ...damage('psychic',6,1),reachIncrease:15},long),
    over('Steel Tempest',6)
  ]),
  nomad('Nomadic Guile',{advantage:'sleight-of-hand'},[
    p('A New Face',1,action,self,{cast:'disguise-self',slot:false,psi:0},long,{spellIds:['disguise-self']}),
    p('Nimble Fingers',2,action,self,{check:'sleight-of-hand',bonus:10},minute),
    p('Turn the Tables',3,reaction,self,{when:['hit','failed-save'],reroll:'triggering-roll',attackerTurns:2,
      attackerSaveDisadvantage:true,advantageAgainstAttacker:true},'instant',hold('No attacker identified for some save triggers.')),
    p('Bestow Luck',5,action,creature,{feat:'lucky'},long,hold('Repeated grant and luck point recovery require a feat adapter.'))
  ]),
  nomad('Nomadic Hunting',{advantage:'survival'},[
    p('Javelin Toss',all,unspecified,creature,{attack:'ranged-spell',...damage('piercing',10)}),
    p("Nomad's Mark",2,bonus,creature,{when:'damage-quarry',...damage('psychic',6,1),
      retarget:{after:'quarry-at-zero',when:'later-own-turn',timing:bonus,cost:0}},concentration),
    p('Nomadic Snare',5,action,area,half('dex','thunder',8,4,{when:'first-entry',condition:'restrained',
      escape:'str-save-turn-start'}),minute,hold('Trigger and detonation radii absent.')),
    over('Hunting Party',6)
  ]),
  nomad('Nomadic Kinship',{advantage:'animal-handling'},[
    p('Bestial Speech',1,action,self,{understandAndSpeak:'beast'},long),
    p('Friend of the Forest',2,action,{kind:'beast'},save('int',{failsAtInt:4,condition:'charmed',
      end:'caster-or-companion-harms-beast'}),minute),
    p('Bestial Companion',[2,5],action,{kind:'summon'},{species:{byPsi:{2:'blue-jay',5:'eagle'}}},long,
      hold('Companion statistics and placement limits absent.')),
    over('Bestial Might')
  ]),
  nomad('Nomadic Legend',{advantage:'history'},[
    p('Restore Memory',[2,3,5],action,{...ally,spellcaster:true},{restoreSlot:{byPsi:{2:1,3:2,5:3}}}),
    p('Elegy',3,action,{kind:'fallen-creature'},{byCreatureType:elegy,uses:1,asPsi:5,activation:bonus},long,
      hold('Resolve free cross-source effect and eligibility when the owner has a lower psi limit.')),
    p('Bestow Knowledge',0,action,{kind:'another-creature'},{transfer:'exp-elegy',retainCopy:false},
      'instant',{minLevel:3,requires:['active-elegy'],requiresMode:'exp-elegy'}),
    p('Echoes of the Past',5,action,area,{turnStart:damage('thunder',6,2),turnEnd:save('wis',{
      ...damage('psychic',6,2),condition:'stunned'})},concentration,hold('Dome radius and stun duration absent.')),
    over('Ancient Defender')
  ])
];
