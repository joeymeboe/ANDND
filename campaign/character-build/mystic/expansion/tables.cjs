'use strict';
// Nested powers are scoped to the granting Order. No card or random effect
// becomes a learned power. Each table has its own namespace and roll order.
const {id,dice,damage,save,half}=require('./definitions.cjs');
const at=(kind,radius)=>({kind,radius});
const all=at('creatures',30),allies=at('allies',30),enemies=at('enemies',30);
const self={kind:'self'},one={kind:'creature'};
const grant=(...grants)=>({grants});
const surge=(roll,name,target,effect,duration='instant')=>({roll,id:id('Surge '+name),name,target,effect,duration});
const surges=[
  surge(1,'Turn Psionics',self,{when:'turn-start',surgesPerTick:1,excludeRolls:[1]},'5-turns'),
  surge(2,'Commander',all,{allies:grant('coordinated-movement','command-to-strike'),enemies:grant('commanders-sight')}),
  surge(3,'Aneurysm',all,{condition:'bleeding'},'unspecified'),
  surge(4,'Eureka',self,{free:['discipline']},'3-turns'),
  surge(5,'Surge of Action',self,{actions:1},'turn-end'),
  surge(6,'Supersonic',self,{...grant('blur-of-motion','rapid-step','agile-defense'),extraFeet:30}),
  surge(7,'Gigantic',all,grant('ogre-form'),'3-turns'),
  surge(8,'Pint-Sized',all,grant('miniature-form'),'3-turns'),
  surge(9,'Steel Hide',self,grant('steel-hide'),'2-turns'),
  surge(10,'Polyglot',self,grant('psychic-speech'),'long-rest'),
  surge(11,'Water Sphere',self,grant('water-sphere'),'3-turns'),
  surge(12,'Step from Sight',self,{condition:'invisible'},'3-turns'),
  surge(13,'Feat of Strength',self,grant('feat-of-strength'),'long-rest'),
  surge(14,'Flame Legion',all,grant('fire-form')),
  surge(15,'Riot',all,grant('punishing-fury')),
  surge(16,'Panic',all,save('wis',{condition:'frightened'}),'2-turns'),
  surge(17,'Precognition',self,grant('precognitive-hunch'),60),
  surge(18,'Wild Mutation',all,{randomGrant:['tough-hide','flight']},'long-rest'),
  surge(19,'Beacon',self,{light:'bright'},'unspecified'),
  surge(20,'Darkness',self,{cloud:'darkness',radius:20},'unspecified'),
  surge(21,'Summon Intellect Devourer',self,{summon:'intellect-devourer',hostile:true}),
  surge(22,'Overgrowth',all,grant('exp-regrowth'),'3-turns'),
  surge(23,'Planar Anomaly',self,{swapPositionsWhenTargetedBy:['talent','discipline']},'5-turns'),
  surge(24,'Mood Swings',self,{when:'turn-start',random:[{speedMultiplier:2,attack:'advantage'},
    {speedMultiplier:0.5,attack:'disadvantage'}]},'5-turns'),
  surge(25,'Enveloping Winds',all,grant('cloak-of-air'),'3-turns'),
  surge(26,'Victorious',self,{...grant('aura-of-victory'),scale:'overall-level'},60),
  surge(27,'Detonation',self,{cast:'detonation'}),
  surge(28,'Return to Earth',all,{setAC:10},'1-turn'),
  surge(29,'Safeguard',allies,grant('exp-twist-of-fate'),'1-turn'),
  surge(30,'Narcolepsy',self,{condition:'asleep'},'2-turns'),
  surge(31,'Double-Edged',all,grant('exp-sharpened-steel'),'1-turn'),
  surge(32,'Short Temper',self,grant('exp-titans-rage'),60),
  surge(33,'Bestial Speech',self,grant('exp-bestial-speech')),
  surge(34,'Ice Sheet',self,{surface:'ice'}),
  surge(35,'Heightened Psionics',self,{next:['discipline','talent'],enemySaves:'disadvantage'}),
  surge(36,'Devastating Psionics',self,{maximizeDamage:['discipline','talent']},'2-turns'),
  surge(37,'Depression',self,grant('dolorous-mind'),'3-turns'),
  surge(38,'Whisked Away',self,{cast:'exp-time-stop'},'next-turn-start'),
  surge(39,'Perceptive',enemies,grant('assess-foe','view-aura'),'1-turn'),
  surge(40,'Brain Rot',self,{turnStartPsiLoss:2},'combat-end'),
  surge(41,'Sudden Doom',enemies,{condition:'doomed',maxRemainingDistance:20},'within-distance'),
  surge(42,'Truant',all,save('cha',{skipTurns:1})),
  surge(43,'Repulsive',at('creatures',20),{push:10}),
  surge(44,'Cloudy Weather',at('creatures',60),{cloudPerTarget:'fog'}),
  surge(45,'Environmental Adaptation',self,grant('environmental-adaptation'),'long-rest'),
  surge(46,'Overconfident',self,grant('exp-hubris'),'3-turns'),
  surge(47,'Psionic Renewal',self,{heal:dice(8,3),remove:['disease','poison','paralyzed','blinded']}),
  surge(48,'Elation',allies,{temp:9,grants:[{id:'comforting-aura',turns:5},{id:'beacon-of-recovery',turns:1}]}),
  surge(49,'Amnesia',self,{autoFailSaves:['int','wis','cha'],forbid:['spell','talent','discipline']},'3-turns'),
  surge(50,'Grounded',self,{weight:'increased',speed:-10,jumpMultiplier:0.5,fallDamageMultiplier:3},'3-turns')
];
const card=(name,target,effect,duration='instant')=>({id:id('Card '+name),name:'The '+name,target,effect,duration});
const cards=[
  card('Archwizard',one,{free:['slots','psi','charges','similar']},'2-turns'),
  card('Balance',one,{vulnerableUses:1},60),
  card('Coin',self,{refillOmens:true,mayDrawAgain:true,sleeveDraw:'unavailable-through-5'}),
  card('Exile',{kind:'area'},{spell:'darkness',blocksRanged:true},60),
  card('Flame',one,{weaponHit:damage('fire',8,1)},60),
  card('Martyr',{kind:'ally'},{redirectDamageToCaster:true,ifCasterDownedRestore:1},'caster-at-zero'),
  card('Moon',allies,{heal:dice(10,2),plus:'level'}),
  card('Oracle',one,{guaranteedSaveUses:1},60),
  card('Reaper',one,{canHeal:false,speed:-15,undeadAttack:'disadvantage'},'unspecified'),
  card('Scroll',one,{checkBonus:10},60),
  card('Slayer',one,{criticalThreshold:-3},60),
  card('Storm',one,{againstMeleeAttackers:{...damage('thunder',8,1),push:10}},60),
  card('Sun',enemies,half('con','radiant',10,2,{plus:'level'})),
  card('Thief',one,{spell:'invisibility'},60),
  card('Tyrant',one,{conditions:['frightened','disarmed']},'1-turn'),
  card('Wanderer',one,{teleport:60,unoccupied:true}),
  card('Warden',one,{ac:5},60),
  card('Warrior',one,{attackBonus:5},60),
  card('Wave',one,{speed:15,ignoreDifficultTerrain:true,provoke:false,proneImmunityOn:['ice','grease']},60),
  card('Witch',one,save('wis',{spell:'tashas-hideous-laughter'}),60)
];
const forms=[
  [3,'Ettercap',['Web','Multiattack']],
  [3,'Hook Horror',['Pounce','Multiattack']],
  [3,'Redcap',['Open Wounds','Ironbound Pursuit','Bloodlust']],
  [5,'Minotaur',['Charge','Brutal Leap','Reckless Roar','Gore']],
  [5,'Hollyphant',['Trumpet of Blasting','Trumpet of Sparkles','Trumpet of Valor']]
].map(([level,name,actions])=>({level,id:id('Form '+name),name,actions:actions.map(action=>({
  id:id(name+' '+action),name:action,
  ...(action==='Bloodlust'?{concentration:true,target:'ally',extraWeaponAttacksPerTurn:1}:{}),
  ...(action==='Trumpet of Valor'?{costs:[0],target:'nearby-allies',temp:10}:{})
}))}));
const spirits=[
  ['Warrior','fighter','battle-master'],['Tracker','ranger','hunter'],['Mage','wizard','evocation'],
  ['Healer','cleric','life'],['Minstrel','bard','lore'],['Scoundrel','rogue','thief'],
  ['Occultist','warlock','fiend'],['Disciple','monk','open-hand']
].map(([name,cls,path])=>({id:id('Spirit '+name),name,cls,path}));
module.exports={surges,cards,forms,spirits};
