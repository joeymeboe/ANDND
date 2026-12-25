'use strict';
const {all,from2,from3,perPsi,byPsi,damage,save,half,seen,aura,sphere,line,self,touch,conc,next,bonus,action,
  power:p,over,family}=require('./definitions.cjs');
const wu=family('wu-jen'),wall={kind:'wall',portionWithin:60,length:60,height:15,width:1};
const grapple={kind:'grappled-by-this-grasp',range:60},requires={requiresMode:'grasp'};
const water=(extra)=>half('str','bludgeoning',6,perPsi(),extra);
const escape={targetChecks:['athletics','acrobatics'],opposedBy:'int-plus-proficiency'};

module.exports=[
  wu(17,'Mastery of Air',{fallDamage:false,ignoreDifficult:'walk'},[
    p(17,'Wind Step',all,'movement',self,{fly:perPsi(20),fallIfUnsupported:true}),
    p(17,'Wind Stream',all,action,line(30),half('str','bludgeoning',8,perPsi(),{condition:'prone'})),
    p(17,'Cloak of Air',3,bonus,self,{disadvantage:'attacks-against',reaction:'visible-melee-miss-repeat-vs-attacker'},conc(600)),
    p(17,'Wind Form',5,bonus,self,{fly:60},conc(600)),
    over(17,'Misty Form',6),over(17,'Animate Air')
  ]),
  wu(17,'Mastery of Fire',{resist:['fire'],fireDamageBonus:2},[
    p(17,'Combustion',all,action,seen(120,1,'creature-or-object'),half('con','fire',10,perPsi(),{
      tick:{when:'target-turn-end',...damage('fire',6,1)},end:'self-or-adjacent-action'}),conc(60)),
    p(17,'Rolling Flame',3,action,{kind:'cube',width:20,range:5},{tick:{when:['activation','occupant-turn-end'],fire:5}},conc(60)),
    p(18,'Detonation',5,action,sphere(120),half('con','fire',6,7,{condition:'prone'})),
    p(18,'Fire Form',5,bonus,aura(5,'creatures'),{tick:{when:'occupant-turn-end',...damage('fire',6,3)}},conc(60)),
    over(18,'Animate Fire')
  ]),
  wu(18,'Mastery of Force',{advantage:'str.checks'},[
    p(18,'Push',all,action,seen(),half('str','force',8,perPsi(),{pushMax:perPsi(5),straight:true})),
    // The weight table deliberately has no 4-point row.
    p(18,'Move',[2,3,5],action,{...seen(60,1,'object'),maxLb:byPsi({2:25,3:50,5:250}),maxSide:20,
      exclude:['worn-or-carried-by-another','secured']},{move:60,continuousSight:true,falls:true,
      onImpact:save('dex',{dc:10,...damage('bludgeoning',6,byPsi({2:2,3:4,5:6}))})}),
    p(18,'Inertial Armor',2,action,self,{baseAC:'14+dex',resist:['force'],end:'wear-armor'},28800),
    p(18,'Telekinetic Barrier',3,action,{...wall,length:40,height:10,width:1/12},
      {transparent:true,section:{width:10,ac:10,hp:10}},conc(600)),
    p(18,'Grasp',3,action,seen(),save('str',{condition:'grappled',endBeyond:60,escape}),conc(60)),
    p(18,'Grasp Boost',all,'escape-contest',grapple,{checkBonus:perPsi()},'instant',requires),
    p(18,'Grasp Crush',all,action,grapple,damage('bludgeoning',6),'instant',requires),
    p(18,'Grasp Move',all,action,grapple,{move:perPsi(5),suspendUntil:'grapple-ends',then:'fall'},'instant',requires)
  ]),
  wu(19,'Mastery of Ice',{resist:['cold']},[
    p(19,'Ice Spike',all,action,seen(120),half('dex','cold',8,perPsi(),{speedMultiplier:0.5}),'next-turn-start'),
    p(19,'Ice Sheet',2,action,{...seen(60,1,'ground'),radius:20},{difficult:true,afterMovementOver:10,
      trigger:save('dex',{condition:'prone'}),proneOnSlope:'slide-to-bottom'},600),
    p(19,'Frozen Sanctuary',3,bonus,self,{temp:20}),
    p(19,'Frozen Rain',5,action,sphere(120),half('con','cold',6,6,{speed:0,escape:{
      timing:action,check:'athletics',dc:'discipline'}}),conc(60)),
    over(19,'Ice Barrier',6)
  ]),
  wu(19,'Mastery of Light and Darkness',{ignoreDarkness:30,includingMagical:true},[
    p(19,'Darkness',all,action,sphere(60,perPsi(10)),{magicalDarkness:true,blocksDarkvision:true,
      suppressSpellLightUpTo:2}),
    p(19,'Light',2,action,{...touch,kind:'creature-or-object'},{bright:20,dimBeyond:20,
      creature:save('dex',{hide:false,advantageAgainst:'attacks'})},conc(60)),
    p(19,'Shadow Beasts',3,action,{...seen(60,2,'space'),min:2,unoccupied:true},{summon:'shadow',count:2,
      initiative:'roll',commands:'verbal',control:'caster',dismiss:'effect-end'},conc(60),
      {holds:['Requires reviewed shadow statistics and entity placement']}),
    p(19,'Radiant Beam',5,action,seen(),half('dex','radiant',6,6,{condition:'blinded',repeat:'target-turn-end'}),conc(60))
  ]),
  wu(19,'Mastery of Water',{swim:'walk',breatheUnderwater:true},[
    p(20,'Desiccate',all,action,seen(),half('con','necrotic',10)),
    p(20,'Watery Grasp',from2,action,{kind:'square',side:20,borderWithin:5},water({condition:'prone',pullMax:10})),
    p(20,'Water Whip',from3,action,line(60),water({optionalMove:'unoccupied-touching-line'})),
    p(20,'Water Breathing',5,action,{...seen(60,10),willing:true,plusSelf:true},{breatheUnderwater:true},86400),
    over(20,'Water Sphere',6),over(20,'Animate Water')
  ]),
  wu(20,'Mastery of Weather',{resist:['lightning','thunder']},[
    p(20,'Cloud Steps',all,action,{kind:'square',side:10},{stairs:'solid-translucent-spiral',height:perPsi(20)},conc(600)),
    p(20,'Hungry Lightning',all,action,seen(),half('dex','lightning',8,perPsi(),{saveDisadvantage:'heavy-armor'})),
    p(20,'Wall of Clouds',2,action,wall,{blocksSight:true,blocksMovement:false},conc(600)),
    p(20,'Whirlwind',2,action,sphere(60),save('str',{...damage('bludgeoning',6,1),move:'unoccupied-in-area',
      alsoMoveLooseObjectsUpToLb:100})),
    p(20,'Lightning Leap',5,action,line(60),half('dex','lightning',6,6,{afterAll:'optional-teleport-unoccupied-touching-line'})),
    over(21,'Wall of Thunder',6),over(21,'Thunder Clap')
  ]),
  wu(21,'Mastery of Wood and Earth',{acBonus:1},[
    p(21,'Animate Weapon',all,action,{...seen(30),requires:'held-one-handed-melee-weapon'},
      {attack:'melee-weapon',weaponDamageMod:'discipline-attack',bonus:damage('force',10),return:true}),
    p(21,'Warp Weapon',2,action,{...seen(),requires:'held-nonmagical-weapon'},save('str',{weaponAttack:false}),next),
    p(21,'Warp Armor',3,action,{...seen(),requires:'worn-nonmagical-armor'},save('con',{baseAC:'10+dex'}),next),
    p(21,'Wall of Wood',3,action,wall,{section:{width:5,ac:12,hp:100,hole:5}},conc(3600)),
    over(21,'Armored Form',6),over(21,'Animate Earth')
  ])
];
