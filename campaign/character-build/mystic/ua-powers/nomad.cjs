'use strict';
const {all,from2,from3,perPsi,byPsi,damage,save,seen,self,conc,turn,bonus,action,reaction,unspecified,
  power:p,over,family}=require('./definitions.cjs');
const nomad=family('nomad'),destination=range=>({...seen(range,1,'space'),unoccupied:true});
const swap={teleport:'swap',wasteIfCannotFit:true};
const identify={id:'identify',level:1,source:'phb',page:252,components:[],slots:0,grant:false,
  edition:'6d41e6897a3c92b87ca28814f474dbaa4b77927757e1885e8fa2b22e1dc73a8f'};

module.exports=[
  nomad(21,'Nomadic Arrow',{rangedWeapon:'cancel-both-if-disadvantage'},[
    p(21,'Speed Dart',all,bonus,{kind:'held-ranged-weapon'},{nextHit:damage('psychic',10)},turn),
    p(21,'Seeking Missile',2,reaction,{kind:'missed-ranged-weapon-target'},{repeatAttackRoll:true}),
    p(21,'Faithful Archer',5,bonus,{kind:'ranged-weapon'},{freeAttack:'turn-start',returnIfThrown:'each-attack'},conc(60))
  ]),
  nomad(22,'Nomadic Chameleon',{advantage:'dex.stealth'},[
    p(22,'Chameleon',2,action,self,{hide:'ignore-prerequisites',recheck:turn},turn),
    p(22,'Step from Sight',from3,bonus,{...seen(60,perPsi(1,-3)),plusSelf:true},{condition:'invisible',
      individualEnd:'target-damage-or-affect-a-creature'},conc(60)),
    over(22,'Enduring Invisibility')
  ]),
  nomad(22,'Nomadic Mind',{chooseOne:['skill','tool','read-write-language']},[
    p(22,'Wandering Mind',from2,unspecified,self,{onFullDuration:{seconds:3600,
      skillCount:byPsi({2:1,3:1,4:2,5:2}),skills:['animal-handling','arcana','history','medicine','nature',
        'performance','religion','survival']}},conc(600)),
    p(22,'Find Creature',2,unspecified,{kind:'specified-creature'},{onFullDuration:{
      learn:'approximate-location-or-different-plane',dmAreaMiles:[1,3]}},conc(3600)),
    p(22,'Item Lore',3,unspecified,{kind:'item',range:5,continuous:true},
      {onFullDuration:{spell:identify}},conc(3600),{spellIds:['identify'],holds:[
        'Activation action unspecified in UA','Identify needs a reviewed spell and item knowledge adapter']}),
    p(22,'Psychic Speech',5,action,self,{understand:['heard','read'],understoodBy:'language-users'},3600),
    over(22,'Wandering Eye',6),over(22,'Phasing Eye')
  ]),
  nomad(22,'Nomadic Step',{after:'own-turn-teleport',oncePerTurn:true,walkBonus:10,until:turn},[
    p(22,'Step of a Dozen Paces',all,bonus,destination(perPsi(20)),{requiresStationary:true,teleport:true,speed:0},turn),
    p(23,'Nomadic Anchor',1,action,{...seen(120,1,'space'),cube:5},{anchor:'nomadic-step-only',overrideSight:true,
      overrideRange:false,invisible:true,intangible:true},28800),
    p(23,'Defensive Step',2,reaction,destination(10),{when:'hit',triggerACBonus:4,then:'teleport'}),
    p(23,'There and Back Again',2,bonus,destination(20),{teleport:true,move:'half-speed',
      optionalReturn:'same-plane-origin-unoccupied'},turn),
    p(23,'Transposition',3,bonus,seen(60,1,'ally'),{requiresStationary:true,...swap,speed:0},turn),
    p(23,'Baleful Transposition',5,action,seen(120),save('wis',swap)),
    over(23,'Phantom Caravan',6),over(23,"Nomad's Gate")
  ]),
  nomad(26,'Third Eye',{darkvision:60,extendIfAtLeast60:10},[
    p(26,'Tremorsense',2,bonus,self,{tremorsense:30},conc(60)),
    p(26,'Unwavering Eye',2,bonus,self,{advantage:'wis.checks'},60),
    p(27,'Piercing Sight',3,bonus,self,{seeThrough:30,maxThickness:1},conc(60)),
    p(27,'Truesight',5,bonus,self,{truesight:30},conc(60))
  ])
];
