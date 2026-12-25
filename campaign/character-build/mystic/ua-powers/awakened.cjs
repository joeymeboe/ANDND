'use strict';
const {all,from3,mental,perPsi,dice,damage,save,mind,seen,sphere,self,conc,next,bonus,action,reaction,
  unspecified,power:p,over,family}=require('./definitions.cjs');
const awakened=family('awakened'),charm={immuneIf:'charmed'},repeat='target-turn-end';
const telepathic=(name,price,effect,duration)=>p(26,name,price,action,{kind:'creature',telepathic:true,max:1},
  save('int',{...charm,onSave:'block-same-subject-until-long-rest',...effect}),duration);

module.exports=[
  awakened(11,'Aura Sight',{advantage:'wis.insight'},[
    p(11,'Assess Foe',2,bonus,seen('sight'),{learn:['hp','immunities','resistances','vulnerabilities']}),
    p(11,'Read Moods',2,bonus,seen('sight',6),{learn:['one-word-emotion']}),
    p(11,'View Aura',3,action,{kind:'creature',max:1},{whileVisible:['magic-or-psionics-present','hp','emotion'],
      advantageAgainst:['wis.insight','cha']},conc(3600)),
    p(11,'Perceive the Unseen',5,bonus,self,{seeCreaturesIgnoring:['hidden','invisible','lighting']},conc(60))
  ]),
  awakened(14,'Intellect Fortress',{resist:['psychic']},[
    p(14,'Psychic Backlash',2,reaction,{kind:'visible-attacker'},{when:'attacked',disadvantage:'attack',onHit:damage('psychic',10,2)}),
    p(14,'Psychic Parry',all,reaction,self,{when:'save-before-result',abilities:mental,saveBonus:perPsi()}),
    p(14,'Psychic Redoubt',5,action,{kind:'creature',max:'any',range:30},{resist:['psychic'],saveAdvantage:mental},conc(600))
  ]),
  awakened(15,'Mantle of Awe',{chaChecks:'half-int-mod-min-1'},[
    p(15,'Charming Presence',all,action,{kind:'creature',max:'any',range:30},{budget:dice(8,perPsi(2)),
      order:'ascending-max-hp',subtract:'max-hp',skip:['incapacitated','charm-immune','combat'],
      condition:'charmed',attitude:'friendly-acquaintance'},600),
    p(15,'Center of Attention',2,action,seen(),save('cha',{invisibleToTarget:'other-creatures',
      end:['caster-unseen-and-unheard','damaged']}),conc(60)),
    over(15,'Invoke Awe')
  ]),
  awakened(23,'Precognition',{advantage:'initiative'},[
    p(23,'Precognitive Hunch',2,bonus,self,{bonus:dice(4,1),rolls:['attack','save','check']},conc(60)),
    p(23,'All-Around Sight',3,reaction,self,{when:'hit',disadvantage:'triggering-attack'}),
    p(23,'Danger Sense',5,action,self,{surprise:false,advantageAgainst:false,initiativeBonus:10},conc(28800)),
    over(23,'Victory Before Battle')
  ]),
  awakened(24,'Psychic Assault',{psychicTalentDamageBonus:2},[
    p(24,'Psionic Blast',all,action,seen(),damage('psychic',8)),
    p(24,'Ego Whip',3,action,seen(),mind('int',8,3,{actions:['dodge','disengage','hide']}),'target-next-turn'),
    p(24,'Id Insinuation',5,action,seen(),mind('int',8,5,{actions:['dodge','attack']}),'target-next-turn'),
    over(24,'Psychic Blast',6),over(24,'Psychic Crush')
  ]),
  awakened(24,'Psychic Disruption',{advantage:'cha.deception'},[
    p(24,'Distracting Haze',all,action,seen(),mind('int',10,perPsi(),{maxSight:10}),conc(60)),
    p(25,'Daze',3,action,seen(),save('int',{condition:'incapacitated',end:'any-damage'}),next),
    p(25,'Mind Storm',5,action,sphere(60),mind('wis',8,6,{disadvantage:'saves'}),next)
  ]),
  awakened(25,'Psychic Inquisition',{detectLies:'telepathic-communication'},[
    p(25,'Hammer of Inquisition',all,action,seen(),mind('int',10,perPsi(),{disadvantage:'next-wis-save'}),next),
    p(25,'Forceful Query',2,action,{kind:'creature',max:1,range:30,seesCaster:true,hearsCaster:true},
      save('wis',{...charm,answer:'truthful-yes-or-no',failIf:'non-binary-question'})),
    p(25,'Ransack Mind',5,unspecified,{...seen(30),continuous:true},{onFullDuration:{
      save:'int',attempts:3,keyMemoryHoursByFailures:[0,12,24,48]}},conc(3600)),
    over(25,'Phantom Idea',6)
  ]),
  awakened(25,'Psychic Phantoms',{advantage:'cha.deception'},[
    p(25,'Distracting Figment',all,action,seen(),mind('int',10,perPsi(),{reactions:false,
      advantageAgainst:'melee-attacks',perception:'unseen-threat'}),next),
    p(25,'Phantom Foe',from3,action,seen(),save('int',{reactions:false,repeat,perception:'adjacent-monster',
      tick:{when:'target-turn-start',...damage('psychic',8,perPsi(1,-2))}}),conc(60)),
    p(26,'Phantom Betrayal',5,action,seen(),save('int',{...charm,repeat,attackAndDamageTargets:'own-allies'}),conc(60)),
    over(26,'Phantom Riches')
  ]),
  awakened(26,'Telepathic Contact',{telepathy:{ifKnown:6,otherwise:1}},[
    telepathic('Exacting Query',2,{answer:'one-truthful-reply'}),
    telepathic('Occluded Mind',2,{belief:{words:10,subject:['caster','visible-creature','visible-object']}},300),
    telepathic('Broken Will',5,{control:['movement','action']},'target-next-turn'),
    over(26,'Psychic Grip',6),over(26,'Psychic Domination')
  ])
];
