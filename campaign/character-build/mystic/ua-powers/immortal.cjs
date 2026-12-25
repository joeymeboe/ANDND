'use strict';
const {all,element,perPsi,dice,damage,save,half,seen,aura,line,self,touch,conc,turn,next,bonus,action,
  reaction,unspecified,power:p,over,family}=require('./definitions.cjs');
const immortal=family('immortal'),weapon={kind:'held-weapon-or-unarmed'};
const traits=[
  ['Amphibious',2,{breathe:['air','water']}],['Climbing',2,{climb:'walk'}],['Flight',5,{fly:'walk'}],
  ['Keen Senses',2,{advantage:'wis.perception'}],['Perfect Senses',3,{seeInvisible:10,evenBlinded:true}],
  ['Swimming',2,{swim:'walk'}],['Tough Hide',2,{acBonus:2}]
];
// At most two different traits fit in one activation at this ceiling.
// Charge the combined amount exactly once, with a single duration.
function transformations(){
  const sets=traits.map(t=>[t]);
  traits.forEach((a,i)=>{
    for(const b of traits.slice(i+1))if(a[1]+b[1]<=5)sets.push([a,b]);
  });
  return sets.map(set=>p(11,set.map(t=>t[0]).join(' + '),set.reduce((n,t)=>n+t[1],0),bonus,self,
    {...Object.assign({},...set.map(t=>t[2])),end:['death','bonus-dismiss']},3600,
    {group:'bestial-transformation',traits:set.map(([name,price])=>({name,price}))}));
}
module.exports=[
  immortal(10,'Adaptive Body',{needs:{food:false,breath:false,sleep:false},longRestLightActivityHours:8},[
    p(10,'Environmental Adaptation',2,action,touch,{ignoreEnvironment:['extreme-heat','extreme-cold'],damageProtection:false},3600),
    p(10,'Adaptive Shield',3,reaction,self,{whenDamage:element,resist:'trigger-type',includeTrigger:true},next),
    p(10,'Energy Adaptation',5,action,touch,{chooseResistance:element},conc(3600)),
    over(10,'Energy Immunity')
  ]),
  immortal(11,'Bestial Form',{advantage:'wis.animal-handling'},[
    p(11,'Bestial Claws',all,unspecified,{kind:'creature',range:5,max:1},{attack:'melee-weapon',...damage('slashing',10)}),
    ...transformations()
  ]),
  immortal(11,'Brute Force',{advantage:'str.athletics'},[
    p(11,'Brute Strike',all,bonus,self,{nextMeleeDamage:damage('chosen-attack-type',6)},turn),
    p(11,'Knock Back',all,reaction,{kind:'melee-hit'},save('str',{push:perPsi(10),straight:true,
      onObjectCollision:{stop:true,...damage('bludgeoning',6)}})),
    p(11,'Mighty Leap',all,'movement',self,{jump:perPsi(20),direction:'any'}),
    p(11,'Feat of Strength',2,bonus,self,{strChecks:5},next)
  ]),
  immortal(12,'Celerity',{walkBonus:10},[
    p(12,'Rapid Step',all,bonus,self,{speedBonus:perPsi(10),speeds:['walk','existing-climb','existing-swim']},turn),
    p(12,'Agile Defense',2,bonus,self,{grant:'dodge'}),
    p(12,'Blur of Motion',2,action,self,{invisible:'while-moving'},turn),
    p(12,'Surge of Speed',2,bonus,self,{provoke:false,climb:'walk'},turn),
    p(12,'Surge of Action',5,bonus,self,{choice:['dash','one-weapon-attack']})
  ]),
  immortal(12,'Corrosive Metabolism',{resist:['acid','poison']},[
    p(12,'Corrosive Touch',all,action,{...touch,range:'reach'},half('dex','acid',10)),
    p(12,'Venom Strike',all,action,seen(30),half('con','poison',6,perPsi(),{condition:'poisoned'}),next),
    p(12,'Acid Spray',2,reaction,aura(5,'creatures'),{whenDamage:['slashing','piercing'],...damage('acid',6,2)}),
    p(12,'Breath of the Black Dragon',5,unspecified,line(60),half('con','acid',6,6)),
    over(12,'Breath of the Green Dragon')
  ]),
  immortal(14,'Diminution',{advantage:'dex.stealth'},[
    p(14,'Miniature Form',2,bonus,self,{size:'tiny',stealthBonus:5,gapInches:6},conc(600)),
    p(14,'Toppling Shift',2,bonus,seen(5),save('str',{condition:'prone'})),
    p(14,'Sudden Shift',5,reaction,self,{when:'hit',change:'miss',move:5,provoke:false}),
    over(14,'Microscopic Form')
  ]),
  immortal(14,'Giant Growth',{reachBonus:5},[
    p(14,'Ogre Form',2,bonus,self,{temp:10,minimumSize:'large',reachBonus:5,meleeWeaponBonus:damage('bludgeoning',4,1)},conc(60)),
    over(14,'Giant Form')
  ]),
  immortal(15,'Iron Durability',{acBonus:1},[
    p(15,'Iron Hide',all,reaction,self,{when:'hit',acBonus:perPsi(),includeTrigger:true},next),
    p(15,'Steel Hide',2,bonus,self,{resist:['bludgeoning','piercing','slashing']},next),
    over(15,'Iron Resistance')
  ]),
  immortal(23,'Psionic Restoration',{timing:bonus,stabilize:{...touch,hp:0}},[
    p(23,'Mend Wounds',all,action,touch,{heal:dice(8)}),
    p(23,'Restore Health',3,action,touch,{removeOne:['blinded','deafened','paralyzed','poisoned','disease']}),
    p(23,'Restore Life',5,action,{...touch,deadSecondsMax:60,exclude:['old-age','missing-vital-part']},{reviveHP:1}),
    over(24,'Restore Vigor')
  ]),
  immortal(24,'Psionic Weapon',{choose:weapon,type:'psychic',magical:true,omitDamageModifier:['str','dex']},[
    p(24,'Ethereal Weapon',1,bonus,weapon,{nextAttack:{replaceRoll:'dex-save',onFail:'normal-damage-and-riders',
      onSave:'half-no-riders'}},turn),
    p(24,'Lethal Strike',all,bonus,weapon,{nextHit:damage('psychic',10)},turn),
    p(24,'Augmented Weapon',5,bonus,{kind:'simple-or-martial-weapon',range:'touch'},
      {magical:true,attackBonus:3,damageBonus:3},conc(600))
  ])
];
