'use strict';
// Disposable build and replay only. No campaign, movement or award authority.
const assert=require('node:assert/strict'),P=require('../game/pugilist44.js');
const {Characters:C}=require('../campaign/game-runtime.cjs'),K=C.creator2;
const eq=assert.deepEqual,bad=fn=>assert.throws(fn);
const draft=K.defaults('pugilist'),base=K.actor(draft);
const paths={'arena-royale':['persona-libre'],'bloodhound-bruisers':['ever-vigilant','detective-work'],
  'dog-and-hound':['brawlers-best-friend','mutt-with-moxie'],'hand-of-dread':['black-magic','dread-hand'],
  'piss-and-vinegar':['salty-salute'],'squared-circle':['groundwork','compression-lock','quick-pin','to-the-mat'],
  'sweet-science':['cross-counter']};
eq(Object.keys(P.clubs),Object.keys(paths));
eq(P.catalog.hitDie,8);eq(P.catalog.saves,['str','con']);
eq(P.catalog.skills.length,7);eq(P.catalog.count,2);
eq(P.catalog.armor,['light']);eq(P.catalog.weapons,['simple','improvised','whip','hand-crossbow']);
eq(Object.keys(P.tools).length,22);
const start=C.profile(base);
eq(start.ac,12+start.mods.con);eq(start.maxHp,8+start.mods.con);
eq(base.skills.length,2);eq(start.tools.filter(k=>k===draft.picks['class-tool'][0]).length,1);
const field=id=>K.options(draft).fields.find(f=>f.id===id);
eq(Object.keys(field('gear-tool').options).sort(),Object.keys(P.tools).sort());
assert(!field('class-tool').options.thieves);
eq(new Set(Object.keys(field('gear-pack').options)),new Set(['dungeon','explorer']));
bad(()=>K.actor({...draft,picks:{...draft.picks,'class-tool':['thieves']}}));
for(const item of ['leather','dagger','quarterstaff','greatclub']){
 const d=structuredClone(draft);d.picks['gear-primary']=[item];d.picks['class-tool']=['dice'];d.picks['gear-tool']=['cards'];
 const a=K.actor(K.adjust(d)),p=C.profile(a);
 assert(p.tools.includes('dice')&&!p.tools.includes('cards')&&a.inventory.some(x=>x.type==='cards'));
 eq(!!p.primary.fisticuffs,item!=='greatclub');
 if(p.primary.fisticuffs){eq(p.primary.ability,'str');eq(p.primary.finesse,false)}
}
for(const id of ['hero','ally'])for(const [club,grants] of Object.entries(paths)){
 let a=K.actor(draft,id);
 for(let level=1;level<=5;level++){
  if(level>1){
   const request={'growth-subclass':[club],'growth-asi-one':['str'],'growth-asi-two':[id==='hero'?'str':'con']};
   const {picks}=C.growth.options(a,level,request);
   const prior=structuredClone(a);
   const step={level,picks};
   if(level===3){
     eq(picks['growth-subclass'],[club]);
     bad(()=>C.growth.apply(a,{level,picks:{...picks,'growth-subclass':['phantom']}}));
     bad(()=>C.growth.apply(a,{level,picks:{...picks,'growth-nope':['x']}}));
   }
   if(level===4)eq(P.asi(a.scores,picks).picks,picks);
   a=C.growth.apply(a,step);
   eq(a,C.growth.apply(prior,structuredClone(step)));
  }
  const p=C.profile(a);
  eq(p.level,level);eq(p.hitDie,8);eq(p.proficiency,level===5?3:2);
  eq(p.die,level===5?8:6);eq(p.ac,12+p.mods.con);
  eq(p.primary.bonus,p.proficiency+p.mods.str);
  eq(p.maxHp,8+p.mods.con+(level-1)*(5+p.mods.con));
  eq(p.resourceLimits.moxie?.max??0,[0,0,2,2,3,3][level]);
  eq(a.resources.moxie??0,[0,0,2,2,3,3][level]);
  eq(a.resources['bloodied-but-unbowed']??0,Number(level>=3));
  for(const r of ['dig-deep','ability-score-improvement'])eq(p.features.includes(r),level>=4);
  for(const r of ['extra-attack','haymaker'])eq(p.features.includes(r),level>=5);
  for(const feature of Object.values(paths).flat())eq(p.features.includes(feature),level>=3&&grants.includes(feature));
  const advanced=level>=3;
  eq(a.subclass,advanced?club:null);
  if(advanced&&club==='dog-and-hound')eq(a.pugilist.hound.hp,[11,16,22][level-3]);
  else assert(!a.pugilist.hound);
  if(advanced&&club==='hand-of-dread'){
   eq(p.casting,'con');eq(p.spellAttack,p.mods.con+p.proficiency);
   eq(a.cantrips,['blade-ward','eldritch-blast','prestidigitation']);
   eq(a.resources['dread-hand'],1);assert(p.languages.includes('Abyssal'));
  }else eq(a.cantrips,[]);
  if(advanced&&club==='arena-royale')eq(a.resources.persona,Math.max(1,3+p.mods.cha));
  eq(new Set(p.trained).size,p.trained.length);eq(new Set(p.languages).size,p.languages.length);
  eq(C.profile(JSON.parse(JSON.stringify(a))),p);
  if(level===4)eq(a.scores.str,base.scores.str+(id==='hero'?2:1));
 }
 bad(()=>C.growth.options(a,6));
}
// The persona pool follows the resulting Charisma modifier, including
// a split or focused ASI. No growth or new HP can restore a fallen pet.
let persona=K.actor(draft);
for(let level=2;level<=4;level++){
 const {picks}=C.growth.options(persona,level,{'growth-subclass':['arena-royale'],
   'growth-asi-one':['cha'],'growth-asi-two':['cha']});
 persona=C.growth.apply(persona,{level,picks});
}
eq(persona.scores.cha,base.scores.cha+2);
eq(persona.resources.persona,Math.max(1,3+C.profile(persona).mods.cha));
const dog=P.state(3,'dog-and-hound');dog.hound.hp=6;
const worn=P.advanceState(dog,4,'dog-and-hound');
eq(worn.hound.hp,11);eq(dog.hound.hp,6);worn.hound.hp=0;
eq(P.advanceState(worn,5,'dog-and-hound').hound.hp,0);
bad(()=>P.advanceState(worn,5,'arena-royale'));
const capped={str:19,dex:20,con:18,int:10,wis:10,cha:12};
const split=P.asi(capped,{'growth-asi-one':['str'],'growth-asi-two':['str']});
eq(split.scores.str,20);eq(split.scores.con,19);
assert(!Object.hasOwn(split.fields[1].options,'str'));bad(()=>P.asi({...capped,str:21}));
const dagger={id:'dagger',die:4,kind:'melee',finesse:true};
eq(P.attack(dagger,5,3),{...dagger,die:8,dice:1,finesse:false,fisticuffs:true,bonus:6,damage:3,ability:'str',proficient:true});
for(const kit of [{armor:'mail'},{shield:true},{secondWeapon:'rapier'},{finesse:true}])eq(P.attack(dagger,4,3,kit),dagger);
eq(P.ac(3,null,true),null);eq(P.ac(3,'leather'),15);eq(P.ac(3,'mail'),null);
const choose=(club,trained)=>P.resolve({...base,level:2,trained},3,{'growth-subclass':[club]});
eq(choose('arena-royale',['Performance','Intimidation']).skills,['Persuasion']);
eq(choose('dog-and-hound',['Animal Handling','Perception']).skills,['Survival']);
eq(choose('bloodhound-bruisers',['Insight']).skills,['Investigation','Perception']);
eq(choose('piss-and-vinegar',['Intimidation']).skills,[]);
bad(()=>P.resolve(base,3));bad(()=>P.validateState({...base.pugilist,persona:true},1));
bad(()=>P.validateState({...base.pugilist,hound:{hp:1,tempHp:0}},1));
console.log('PASS Pugilist 3.5 · 7 clubs × 2 roles × 5 levels · replay, refusals, gear and ability increases');
