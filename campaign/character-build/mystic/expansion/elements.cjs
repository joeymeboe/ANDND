'use strict';
const {all,perPsi,dice,damage,save,half,action,bonus,reaction,creature,area,self,
  minute,concentration,hold,family,power:p,over}=require('./definitions.cjs');
const wu=family('wu-jen');
const friendly={kind:'friendly-creature-or-self'};
module.exports=[
  wu('Mastery of Gravity',{jumpMultiplier:1.5},[
    p('Gravitational Slam',all,action,creature,half('str','force',8,perPsi(),{condition:'prone'})),
    p('Density Shift',3,action,creature,{choose:{
      light:{speed:10,jumpMultiplier:2,fallDamageMultiplier:0},
      heavy:save('cha',{speed:-10,jumpMultiplier:0.5,fallDamageMultiplier:3})
    }},minute),
    p('Crushing Force',5,action,{kind:'sphere',radius:15},half('str','force',10,4,{speedMultiplier:0.5,turns:1})),
    over('Singularity',6),over('Spatial Compression')
  ]),
  wu('Mastery of Life and Death',{advantage:'death-save'},[
    p('Energy Drain',all,action,creature,save('con',{...damage('necrotic',8),repeat:{timing:action,cost:0,
      requires:'original-concentration'}}),concentration,hold('Repeat targeting and scaling absent.')),
    p('Vitality Transfer',3,bonus,{kind:'willing-creature'},{swap:'current-hp-percent'},'instant',
      hold('Resolve fractional and zero HP after exchange.')),
    p('Energy Burst',5,action,{...area,exclude:['construct']},{choose:{
      positive:{ordinary:{heal:dice(6,4)},undead:damage('radiant',6,6)},
      negative:{ordinary:half('con','necrotic',6,6),undead:{temp:dice(6,4)}}
    }},'instant',hold('Burst size absent. Undead temporary HP lists both dice and a flat value.')),
    over('Positive Energy Flood')
  ]),
  wu('Mastery of Metal',{criticalAgainstSelf:'normal-hit'},[
    p('Shrapnel Blast',all,action,creature,half('dex','slashing',8,perPsi(),{
      bleed:{turns:3,disadvantage:'con-save',slashingPerTurn:2,except:['construct','undead','cannot-bleed']}})),
    p('Sharpened Steel',3,bonus,creature,{nextWeaponAttack:'automatic-critical',targetCooldownTurns:1},'1-round'),
    p('Magnetize',5,action,{kind:'construct-or-metal-armored-creature'},{condition:'slowed',repeat:'con-save-turn-end',
      construct:{hitsBecomeCritical:true,disadvantageOnRepeat:true}},concentration),
    over('Fortified Plating',6),over('Magnetic Storm')
  ]),
  wu('Mastery of Nature',{advantage:'nature'},[
    p('Toxic Spines',all,action,creature,{attack:'ranged-spell',...damage('piercing',8),condition:'poisoned',
      delayed:{when:'target-next-turn-end',...damage('poison',4)}},'instant',hold('Poisoned duration absent.')),
    p('Thorny Briars',3,action,creature,{attack:'ranged-spell',...damage('slashing',4,2),speedMultiplier:0.5,
      everyFiveFeet:damage('slashing',4,2)},concentration),
    p('Regrowth',5,action,creature,{turnStartHeal:15,unlessRecentDamage:['acid','fire'],end:'zero-hp'},
      minute,hold('Lookback for acid or fire absent.')),
    over('Brambleskin',6),over('Mass Entanglement')
  ]),
  wu('Mastery of Time',{advantage:'perception'},[
    p('Borrowed Time',1,bonus,friendly,{spell:'haste',casterAfter:{condition:'lethargic',turns:1}},
      'unspecified',{spellIds:['haste'],...hold('Haste duration and concentration requirement absent.')}),
    p('Twist of Fate',3,bonus,friendly,{advantage:'saves',incomingAttack:'disadvantage',dexHalfSave:'evasion',
      afterImmunityTurns:1},'1-turn'),
    p('Future Sight',3,reaction,{kind:'friendly-creature'},{when:'incoming-attack',apply:'disadvantage'}),
    p('Time Stop',5,action,creature,save('cha',{condition:'banished',autoFail:'ally'}),'1-turn',{revision:'1.7.0.19'}),
    over('Chronoward',6),over('Acceleration Zone')
  ]),
  wu('Mastery of Stars',{resistance:'radiant'},[
    p('Astral Mote',all,action,creature,{attack:'ranged-spell',...damage('radiant',8),advantage:'next-attack-against-target'}),
    p('Moonlight',3,bonus,self,{nearby:'reveal-and-prevent-invisibility'},minute,hold('Moonlight radius absent.')),
    p('Solar Flare',5,action,area,half('dex','fire',6,6,{blindRounds:1,sunSensitive:{saveDisadvantage:true,
      ...damage('fire',6,2)}}),'instant',{aliases:['Sunburst'],revision:'1.7.0.19',...hold('Blast radius absent.')}),
    over('Star Rail',6),over('Starstorm')
  ]),
  wu('Mastery of Sound',{training:'musical-instruments',resistance:'thunder'},[
    p('Discordant Burst',all,action,creature,half('con','thunder',4,perPsi(),{
      regardlessOfSave:{radius:10,includesTarget:true,...damage('thunder',6)}})),
    p('Singing Weapon',3,action,creature,{when:'weapon-hit',enemiesWithinTarget:15,...damage('thunder',6,2)},concentration),
    p('Sonic Boom',5,action,{kind:'creatures',area:'cone',length:30},half('con','thunder',6,6,{push:30})),
    over('Sound Quake')
  ])
];
