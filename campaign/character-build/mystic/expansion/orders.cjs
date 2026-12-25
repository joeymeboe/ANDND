'use strict';
const {id,action,bonus}=require('./definitions.cjs');
const {surges,cards,forms,spirits}=require('./tables.cjs');
const threshold={inert:21,stable:19,active:13,volatile:7,dangerous:1};
const styles=[
  ['Great Weapon Fighting','Psychic Smite',[1,2,3,4,5],{attack:'melee',extraDiePerPsi:6,timing:'unspecified'}],
  ['Dueling','Psychic Flourish',[3,5],{area:'cone',extraDiePerPsi:4,byCost:{3:{speed:10,ac:2},5:{speed:15,ac:3}},
    duration:'next-turn-start'}],
  ['Archery','Psychic Barrage',[3,5],{attack:'ranged',maxShots:{3:2,5:3}}],
  ['Thrown Weapon Fighting','Psychic Shockwave',[1,2,3,4,5],{attack:'thrown',radius:15,extraDiePerPsi:6,miss:'half'}]
].map(([style,name,costs,effect])=>({style:id(style),id:id(name),name,costs,timing:action,weaponDamage:true,...effect}));
const feature=(level,name,data)=>({level,id:id(name),name,...data});
function order(key,name,fixed,features,holds=[]){
  const bonus=key==='blade'?0:1;
  const grants=bonus?[feature(1,'Bonus Discipline',{count:bonus,fixed})]:[];
  return {id:key,name,section:'Order of the '+name,bonus,fixed,family:null,features:[...grants,...features],holds};
}
const orders=[
  order('ascetic','Ascetic',['brute-force'],[
    feature(1,'Unarmored Defence',{base:10,add:['dex','int'],incompatible:['armor','shield']}),
    feature(1,'Psionic Fists',{eligible:['unarmed','monk-weapon'],bestOf:['str','dex'],die:6,unarmedBonusAttack:true,
      unarmedTypes:['bludgeoning','psychic','force']}),
    feature(3,'Psionic Resonance',{trigger:'psi-paid',stacksPerPsi:1,cap:7,consume:'successful-unarmed-hit',
      damagePerStack:1,healPerStack:1}),
    feature(5,'Psionic Fists Improvement',{die:8})
  ],['Review monk weapon eligibility and stack duration before live use.']),
  order('blade','Blade',[],[
    feature(1,'Mystic Arsenal',{timing:action,styles:styles.map(s=>s.style),limit:1,persistsThroughRest:true}),
    feature(1,'Martial Training',{armor:['medium','heavy','shields'],weapons:['martial'],revision:'1.7.0.19'}),
    feature(3,'War Adept',{ability:'int',rolls:['attack','damage'],requires:'matching-style-and-weapon',techniques:styles})
  ],['Blade techniques list price tiers. The application of the discipline limit to Order spends is unresolved.',
    'Psychic Smite timing and Psychic Flourish cone size are unspecified.']),
  order('unbound','Unbound',['exp-mastery-of-time'],[
    feature(1,'Wild Psionics',{when:'discipline',maximumPerTurn:1,initial:'stable',minimumD20:19,surges}),
    feature(3,'Psionic Battery',{psiPerOwnSurge:1}),
    feature(3,'Chaos Control',{minimumD20ByState:threshold})
  ],['Check surge effect dependencies, repeated-roll probabilities and summon statistics.']),
  order('exorcist','Exorcist',[],[
    feature(1,'Spirit Ward',{timing:bonus,target:'ally',until:'long-rest',reduction:['proficiency','int-modifier'],
      uses:1,breakOnReduction:true,reset:'short-or-long-rest'}),
    feature(3,'Summoner of Spirits',{maximum:1,freePerDay:1}),
    feature(3,'Spirit Coercion',{timing:action,paidCost:3,freeUses:'daily-allowance',spirits}),
    feature(3,'Spirit Communion',{timing:action,spellIds:['speak-with-dead'],target:'fallen-humanoid',
      components:[],atWill:true,slot:false,costs:[0]}),
    feature(5,'Summoner of Spirits Improvement',{maximum:2,freePerDay:2})
  ],['Spirit statistics, action lists and dismissal rules are absent. Spirit Communion needs a witness-aware spell adapter.']),
  order('faceless','Faceless',[],[
    feature(1,'Psionic Allure',{skills:['Deception','Performance'],substitute:'int-for-cha-checks'}),
    feature(3,'Psychic Glamour',{timing:action,forms:forms.filter(f=>f.level===3),reassumeAfterManualDismissal:0}),
    feature(5,'Psychic Glamour Improvement',{forms:forms.filter(f=>f.level===5)})
  ],['Form prices, statistics, most action effects, duration and full reversion rules are missing.']),
  order('clairvoyant','Clairvoyant',[],[
    feature(1,'Deck of Intertwined Fates',{timing:bonus,paidCost:2,alternative:'omen',replaceHeld:true,immediate:'free',
      delayed:bonus,cards,spellIds:['darkness','invisibility','tashas-hideous-laughter']}),
    feature(1,'Omen',{charges:'proficiency',reset:'daily'}),
    feature(3,'Incredible Luck',{floor:2,rolls:['attack','save','check','damage']})
  ],['Review the die floor against natural rolls, Reaper duration and Coin redraw timing. Sleeve Draw is outside the level cap.'])
];
module.exports={orders,threshold};
