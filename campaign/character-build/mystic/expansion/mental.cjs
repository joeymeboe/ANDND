'use strict';
const {all,from3,perPsi,dice,damage,save,mind,action,bonus,unspecified,creature,ally,area,self,
  minute,long,concentration,hold,family,power:p,over}=require('./definitions.cjs');
const avatar=family('avatar'), awakened=family('awakened');
const checks=['attack','save','check'];
const repeated='target-turn-end';
const shock={
  bludgeoning:{disadvantage:'wis-save'},piercing:{extraDamage:2},slashing:{bleedingPerTurn:2},
  acid:{ac:-2},cold:{speed:-10},fire:{burningPerTurn:dice(4,1)},force:{condition:'prone'},
  lightning:{reactions:false},necrotic:{canHeal:false},poison:{condition:'poisoned'},
  psychic:{attackPenalty:dice(4,1)},radiant:{advantage:'next-attack-against-target'},thunder:{extraDamage:dice(4,1)}
};
module.exports=[
  avatar('Crown of Apathy',{immunity:['charmed','frightened']},[
    p('Wave of Apathy',all,unspecified,{...creature,count:perPsi()},mind('cha',6,1,{disadvantage:'next-attack'})),
    p('Lassitude',3,action,creature,mind('cha',6,3,{reactions:false,chooseOne:['movement','action','bonus']}),'target-next-turn-end'),
    p('Incite Apathy',5,action,creature,save('cha',{weaponDamageMultiplier:0.5}),concentration),
    over('Aura of Indifference')
  ]),
  avatar('Crown of Envy',{advantage:'investigation'},[
    p('Seething Ire',all,action,creature,{attacks:['weapon','unarmed','thrown'],damageBonus:perPsi(2)},concentration),
    p('Vendetta',3,action,creature,{ac:-4},concentration),
    p('Redoubled Effort',5,bonus,creature,{rollFloor:10,appliesTo:checks},minute),
    over('Aura of Spite')
  ]),
  avatar('Crown of Regret',{advantage:'concentration-save'},[
    p('Crowned in Shame',all,action,creature,mind('cha',8,perPsi(),{condition:'silenced'}),'target-next-turn-end'),
    p('Mark of Dishonor',3,bonus,creature,save('cha',{trigger:'target-ally-drops-to-zero',
      ...damage('psychic',6,3),speed:0,speedTurns:1}),minute),
    p('Penitence',5,action,creature,save('cha',{trigger:'damage-dealt',returnDamage:'same-amount-psychic'}),concentration,
      hold('Resolve simultaneous feedback between marked creatures.')),
    over('Overwhelming Regret')
  ]),
  avatar('Crown of Suffering',{immunity:'surprise'},[
    p('Frailty',all,action,creature,{additionalDamageTaken:perPsi(2)},concentration),
    p('Panic Attack',3,action,creature,mind('cha',6,3,{ifAny:['surprised','frightened'],
      extra:dice(6,1),onFailureIfAny:{condition:'paralyzed',turns:2}})),
    p('System Shock',5,action,creature,{when:'damaged',byDamageType:shock},minute,
      hold('Secondary condition durations and repeat triggers are unspecified.')),
    over('Pain Suppression')
  ]),
  avatar('Mantle of Pride',{advantage:'performance'},[
    p('Exaltation',all,action,creature,{temp:perPsi(6)}),
    p('Hubris',3,action,creature,{when:'moves-and-takes-action',perTurn:1,...damage('psychic',6,2),end:'combat-end'},concentration),
    p('Aura of Contempt',5,action,{kind:'ally',area:'aura'},{onAttackHit:damage('psychic',4,1)},concentration,
      hold('Aura radius absent.')),
    over('Prideful Mantle')
  ]),
  avatar('Mantle of Serenity',{immunity:'sleep',advantage:'save-vs-paralysis'},[
    p('Lull',all,unspecified,{kind:'creatures',totalCurrentHp:perPsi(12)},{condition:'asleep'},'2-rounds',
      hold('Clarify exact HP sum versus upper bound.')),
    p('Abate',2,action,creature,{cleanseAndPrevent:['charmed','frightened','rage']},minute),
    p('Aura of Tranquility',from3,action,{kind:'creatures',area:'aura'},{when:'turn-end',heal:dice(4)},concentration,
      hold('Aura radius absent.')),
    p('Hibernate',5,action,ally,{benefits:'short-rest',targetCooldown:long},'instant',
      hold('Needs campaign rest authorization and a target-specific reset.')),
    over('Lucid Dreaming',6),over('Mass Repose')
  ]),
  awakened('Infinite Abyss',{advantage:'insight'},[
    p('Glimpse of the Void',all,action,area,mind('int',8,1),'instant',
      hold('Area and scaling beyond the stated single die are unspecified.')),
    p('Symbiotic Link',3,bonus,{...creature,other:true},{limit:1,copy:'eligible-positive-discipline-status',
      copyDuration:true,removeCopiesOnEnd:true,persistsThroughDeath:true},minute,hold('Positive effect whitelist missing.')),
    p('Psionic Disturbance',5,action,{kind:'enemy',area:'aura'},{when:['spell-cast','spell-concentrating-at-turn-end'],
      ...damage('psychic',6,4)},concentration,hold('Aura radius absent.')),
    over('Eldritch Evolution')
  ]),
  awakened('Mantle of Insanity',{immunity:['confusion','domination']},[
    p('Delirium',2,action,creature,save('cha',{conditions:['prone','incapacitated'],canStand:false,
      repeat:[repeated,'on-damage'],advantageOnRepeat:'on-damage'}),concentration),
    p('Hysteria',3,action,creature,save('cha',{condition:'charmed',forcedAttack:'nearest-creature',repeat:repeated}),concentration),
    p('Paranoia',5,action,area,save('cha',{condition:'incapacitated',speed:0,end:['damage','help-action']}),concentration,
      hold('Area size unspecified.')),
    over('Unending Torment',6)
  ]),
  awakened('Metacognition',{advantage:'arcana'},[
    p('Introspection',2,bonus,self,{add:dice(8,1),rolls:['save','check']},concentration,{revision:'1.7.0.19'}),
    p('Clarity of Mind',3,bonus,self,{next:['discipline','spell'],enemies:'save-disadvantage',protectAlliesInArea:true},minute),
    p('Flow State',5,bonus,{...self,requires:'already-concentrating'},{protectConcentration:'damage',
      spellSaveDC:4,spellAttack:4,end:['concentration-loss','concentration-replacement']},minute)
  ]),
  awakened('Phantasmal Mind',{disadvantage:'ranged-attacks-against-self'},[
    p('Haunt',all,action,creature,mind('int',10,perPsi(),{maximizeIf:['charmed','frightened']})),
    p('Ghostly Curse',3,action,creature,save('int',{condition:'charmed',tick:repeated,damage:dice(6,4),repeat:repeated}),
      concentration,hold('Damage type absent.')),
    p('Ethereal Fusion',5,action,{kind:'willing-creature'},{limit:1,temp:20,hostAsOrigin:true,immuneToHarm:true,
      end:['temp-hp-lost','voluntary-exit'],exitWithin:30,exitUnoccupied:true},long),
    over('Spectral Wail')
  ]),
  awakened('Psychic Distortion',{immunity:'blinded'},[
    p('Obscuring Veil',2,bonus,self,{appearance:'heavily-obscured'},minute),
    p('Psychic Double',3,bonus,{kind:'point'},{summon:'image',movePerTurn:1,swap:bonus,castFromImage:true},minute,
      hold('Image movement and projected casting limits absent.')),
    p('Mirage',5,action,self,{triggerFeet:10,copy:{ac:5,dexSave:5,end:'missed-by-attack'}},long),
    over('Illusory Horde',6),over('Ethereal Shroud')
  ]),
  awakened('Transcendent Form',{criticalThreshold:-1},[
    p('Transcendence',2,bonus,self,{psionicRangeMultiplier:2,psionicDurationMultiplier:2,
      durationKinds:['status','surface','summon'],speedMultiplier:0.5,extraReactions:1,end:bonus},long,
      {revision:'1.7.0.19',...hold('Eligible power list absent after changelog broadened coverage.')}),
    over('Psychic Brand',6),over('Spectral Arms')
  ])
];
