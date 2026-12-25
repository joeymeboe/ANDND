'use strict';
const {element,save,damage,seen,self,turn,next,bonus,action,power}=require('./definitions.cjs');
const talent=(page,name,...args)=>power(page,name,0,...args);
const strike=(ability,type,sides,rider={})=>save(ability,{...damage(type,sides,{talentDice:true}),...rider});
const move={when:'damage-and-large-or-smaller',optional:true,straight:10,allowLiftIf:['airborne','underwater']};

module.exports=[
  talent(27,'Beacon',bonus,self,{bright:20,dimBeyond:20,color:'choice',dismiss:bonus},3600),
  talent(27,'Blade Meld',bonus,{kind:'held-one-handed-melee-weapon'},{cannotRelease:true,cannotDisarm:true},60),
  talent(27,'Blind Spot',action,seen(120),save('wis',{casterInvisibleTo:'target'}),next),
  talent(27,'Delusion',action,seen(),{audience:'target-only',choice:[
    {sound:['whisper','scream']},{staticImage:{cube:5,reflective:false,visualOnly:true,end:'target-touch'}}]},60),
  talent(27,'Energy Beam',action,seen(90),strike('dex',element,8)),
  talent(27,'Light Step',bonus,self,{walkBonus:10,freeStand:'first-with-positive-speed'},turn),
  talent(27,'Mind Meld',bonus,{...seen(120),willing:true},{telepathy:true,languageRequired:false,
    failureBelowInt:2,spendOnFailure:true,memory:{choice:'target',count:1,scope:'seen-or-done'}},turn),
  talent(28,'Mind Slam',action,seen(),strike('con','force',6,{prone:'damage-and-large-or-smaller'})),
  talent(28,'Mind Thrust',action,seen(120),strike('int','psychic',10)),
  talent(28,'Mystic Charm',action,seen(120,1,'humanoid'),save('cha',{condition:'charmed'}),next),
  talent(28,'Mystic Hand',action,{kind:'object',max:1,range:30,maxLb:10,exclude:'worn-or-carried-by-another'},
    {manipulate:true,moveIfLoose:30,fallIfSuspended:turn}),
  talent(28,'Psychic Hammer',action,seen(120),strike('str','force',6,{move}))
];
