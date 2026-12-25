'use strict';
const {all,from3,perPsi,dice,damage,save,mind,seen,aura,self,conc,turn,next,their,bonus,action,reaction,
  power:p,over,family}=require('./definitions.cjs');
const avatar=family('avatar'),allies=(n,r=60)=>seen(r,n,'ally');
const charm={autoSaveIfImmune:'charmed'},repeat='target-turn-end';
const dialogue={kind:'interlocutor',conversationSeconds:60},disruption='target-or-visible-ally-attacked-or-damaged';

module.exports=[
  avatar(12,'Crown of Despair',{advantage:'cha.intimidation'},[
    p(12,'Crowned in Sorrow',all,action,seen(),mind('cha',8,perPsi(),{reactions:false}),'target-next-turn-start'),
    p(12,'Call to Inaction',2,action,dialogue,save('wis',{...charm,sit:true,condition:'incapacitated',
      end:disruption,undetectedOnSave:true}),conc(600)),
    p(12,'Visions of Despair',from3,action,seen(),mind('cha',6,perPsi(),{speed:0}),their),
    p(12,'Dolorous Mind',5,action,seen(),save('cha',{condition:'incapacitated',speed:0,repeat}),conc(60))
  ]),
  avatar(13,'Crown of Disgust',{aura:aura(5,'enemy'),difficult:true,ignoreIfImmune:'frightened'},[
    p(13,'Eye of Horror',all,action,seen(),mind('cha',6,perPsi(),{approach:false}),their),
    p(13,'Wall of Repulsion',3,action,{kind:'wall',range:60,maxLength:30,height:10,width:1},
      {invisible:true,eachCrossing:{includesForced:true,...save('wis',{blockUntil:'target-next-turn-start'})}},conc(600)),
    p(13,'Visions of Disgust',5,action,seen(),mind('wis',6,5,{tick:{when:repeat,perCreatureWithin:5,
      ...damage('psychic',6,1)}}),conc(60)),
    over(13,'World of Horror')
  ]),
  avatar(13,'Crown of Rage',{aura:aura(5,'enemy'),disadvantage:'melee-vs-others'},[
    p(13,'Primal Fury',all,action,seen(),save('cha',{...charm,...damage('psychic',6),reaction:'move-speed-straight-to-nearest-enemy'})),
    p(13,'Fighting Words',2,action,dialogue,save('wis',{...charm,mark:'named-or-described-creature',
      trigger:'mark-seen',rounds:5,hostile:['weapons','spells'],otherwise:'unarmed',end:disruption,
      exceptSource:'mark',undetectedOnSave:true}),conc(600)),
    p(13,'Mindless Courage',2,bonus,seen(),save('wis',{...charm,voluntaryMove:'toward-nearest-visible-enemy'}),next),
    p(14,'Punishing Fury',5,bonus,seen(),save('wis',{...charm,when:'target-melee-attack',
      grant:{within:5,timing:reaction,attack:'melee-against-target'}}),conc(60))
  ]),
  avatar(15,'Mantle of Command',{when:'stationary-turn-end',timing:reaction,target:{...allies(1,30),able:true},
    move:'half-speed',path:'caster'},[
    p(15,'Coordinated Movement',2,bonus,allies(5),{optionalReaction:'move-half-speed',path:'caster'}),
    p(15,"Commander's Sight",2,action,seen(),{advantage:'allied-attacks-vs-target'},conc('next-turn-start')),
    p(15,'Command to Strike',3,action,allies(1),{optionalReaction:'attack-action',targets:'caster'}),
    p(15,'Strategic Mind',5,action,aura(60,'ally'),{timing:bonus,choice:['dash','disengage',
      {attackBonus:dice(4,1),reuseRoll:true,until:turn}]},conc(60)),
    over(16,'Overwhelming Attack')
  ]),
  avatar(16,'Mantle of Courage',{aura:aura(10,'self-and-allies-seeing-caster'),advantage:'save-vs-frightened'},[
    p(16,'Incite Courage',2,bonus,seen(60,6),{remove:'frightened'}),
    p(16,'Aura of Victory',all,bonus,aura(30,'self-and-allies'),{when:'visible-enemy-drops-to-zero',temp:perPsi(2)},conc(600)),
    over(16,'Pillar of Confidence',6)
  ]),
  avatar(16,'Mantle of Fear',{advantage:'cha.intimidation'},[
    p(16,'Incite Fear',2,action,seen(),save('wis',{condition:'frightened',repeat,repeatIf:'caster-unseen'}),conc(60)),
    p(16,'Unsettling Aura',3,bonus,aura(60,'enemies-seeing-caster'),{approachExtraPerFoot:1,ignoreIfImmune:'frightened'},conc(3600)),
    p(16,'Incite Panic',5,action,{...seen(90,8),seesCaster:true},{tick:{when:'target-turn-start',...save('wis',{
      condition:'frightened',until:'target-next-turn-start',odd:'half-speed-random-direction-no-action',
      even:'melee-random-in-reach',noReach:'as-odd',endAfterSuccesses:3})}},conc(60))
  ]),
  avatar(16,'Mantle of Fury',{when:'combat-turn-start',aura:aura(10,'self-and-allies'),walkBonus:5,until:turn},[
    p(16,'Incite Fury',2,bonus,{...allies(3),mayIncludeSelf:true},{meleeWeaponDamageBonus:dice(4,1)},conc(60)),
    p(16,'Mindless Charge',2,bonus,seen(60,3),{optionalReaction:'move-up-to-speed-straight-to-nearest-enemy'}),
    p(16,'Aura of Bloodletting',3,bonus,aura(60,'self-and-all-creatures'),{advantage:'melee-attacks'},conc(60)),
    p(16,'Overwhelming Fury',5,action,seen(),save('cha',{actions:['melee-attack'],repeat}),conc(60))
  ]),
  avatar(17,'Mantle of Joy',{advantage:'cha.persuasion'},[
    p(17,'Soothing Presence',all,bonus,seen(60,3),{temp:perPsi(3)}),
    p(17,'Comforting Aura',2,bonus,{...allies(3,'sight'),mayIncludeSelf:true},{saveBonus:dice(4,1)},conc(60)),
    p(17,'Aura of Jubilation',3,bonus,aura(60,'creatures-seeing-caster'),{disadvantage:['perception','investigation']},conc(60)),
    p(17,'Beacon of Recovery',5,bonus,{...allies(5),plusSelf:true},{immediateSaves:['turn-start','turn-end']})
  ])
];
