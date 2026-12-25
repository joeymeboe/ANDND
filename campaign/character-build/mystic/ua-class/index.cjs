'use strict';
// Public, offline previews only. This reader never accepts a calculated stat,
// a resource balance or a level award as one of its character choices.
const {Characters:C,DMRules}=require('../../../game-runtime.cjs');
const {check,fields,plain,strings,unique}=require('../../validate.cjs');
const {Origins,equipment}=require('./starter.cjs');
const {preview}=require('./features.cjs');

const source={
  edition:'2014', locator:'https://media.wizards.com/2017/dnd/downloads/UAMystic3.pdf#page=2',
  digest:'b079101671f5712836eedd14198a10631730c40bd29c8f070dc3e05d644ab302'
};
const levels=[
  [1,2,1,1,4,2],[2,2,1,1,6,2],[3,2,2,2,14,3],[4,2,2,2,17,3],[5,3,2,3,27,5]
].map(([level,proficiency,talents,disciplines,psi,limit])=>({level,proficiency,talents,disciplines,psi,limit}));
const skills=['Arcana','History','Insight','Medicine','Nature','Perception','Religion'];
const common=[
  {level:1,id:'psionics',page:3,ability:'int',reset:'long-rest',focus:'bonus-action'},
  {level:1,id:'mystic-order',page:4},
  {level:2,id:'mystical-recovery',page:4,timing:'bonus-action',trigger:'immediate-discipline-spend'},
  {level:2,id:'telepathy',page:4,rangeFeet:120},
  {level:4,id:'ability-score-improvement',page:4,points:2,cap:20},
  {level:4,id:'strength-of-mind',page:4,replace:'wis',options:['str','dex','con','cha'],reset:'short-or-long-rest'}
];
function path(id,name,page,first,third){
  const bonus=id==='soul-knife'?0:2;
  const features=bonus?[{id:'bonus-disciplines',level:1,page,count:bonus,family:id}]:[];
  return {id,name,bonus,family:bonus?id:null,holds:third.holds??[],features:[
    ...features,...first.map(f=>({level:1,page,...f})),{level:3,page,...third}
  ]};
}
const orders=[
  path('avatar','Avatar',5,[{id:'armor-training',armor:['medium','shields']}],
    {id:'avatar-of-battle',rangeFeet:30,initiative:2,timing:'ally-initiative',requiresAllySight:true}),
  path('awakened','Awakened',6,[{id:'awakened-talent',count:2,
    skills:['Animal Handling','Deception','Insight','Intimidation','Investigation','Perception','Persuasion']}],
    {id:'psionic-investigation',minutes:10,concentration:true,reset:'short-or-long-rest',
      holderHours:24,eventHours:1,rangeFeet:20,sensorHours:24,sensorTiming:'action',sensorUntil:'start-next-turn'}),
  path('immortal','Immortal',7,[{id:'immortal-durability',hpPerLevel:1,unarmored:['dex','con']}],
    {id:'psionic-resilience',timing:'turn-start',temporaryHp:'int',minimum:0,requiresHp:1}),
  path('nomad','Nomad',7,[{id:'breadth-of-knowledge',count:2,options:['skills','tools','languages'],reset:'long-rest'}],
    {id:'memory-of-one-thousand-steps',timing:'reaction',trigger:'hit',since:'previous-turn-start',reset:'short-or-long-rest'}),
  path('soul-knife','Soul Knife',7,[
    {id:'martial-training',armor:['medium'],weapons:['martial']},
    {id:'soul-knife',page:8,timing:'bonus-action',options:['manifest','dismiss','parry'],
      hands:2,damage:'1d8',damageType:'psychic',properties:['light','finesse'],parryAC:2,
      parryEnds:['start-next-turn','incapacitated']}
  ],{id:'hone-the-blade',page:8,minutes:10,prices:[{psi:2,bonus:1},{psi:5,bonus:2},{psi:7,bonus:4}],
    disciplineLimit:false,timing:'unspecified',holds:['Hone the Blade has a price and duration but no explicit action timing on page 8.']}),
  path('wu-jen','Wu Jen',8,[{id:'hermits-study',count:2,skills:['Animal Handling',...skills,'Survival']}],
    {id:'elemental-attunement',timing:'resisted-discipline-damage',psi:1,disciplineLimit:true})
];
const expansions=['ascetic','blade','unbound','exorcist','faceless','clairvoyant'];
function definition(order,level){
  const original=orders.find(row=>row.id===order);
  check(original||expansions.includes(order),'Unknown Mystic Order');
  check(Number.isInteger(level)&&level>=1&&level<=levels.length,'Mystic levels 1–5 only');
  return original?.features??[];
}
function defaults(order,level=1){
  const study=definition(order,level).find(f=>f.skills);
  const base={str:8,dex:14,con:13,int:15,wis:12,cha:10};
  const ability={method:'standard',base,rolls:[]};
  const origin='Human',background='Hermit';
  const originPicks=Origins.resolve({cls:'mystic',origin,background,ability}).picks;
  return {origin,background,ability,originPicks,skills:['Arcana','History'],
    orderSkills:study?['Animal Handling','Insight']:[],
    gear:{mode:'kit',primary:'spear',armor:'studded',simple:'crossbow-set',pack:'scholar',wear:true},
    ...(level>=4?{asi:['int','int']}:{})};
}
function originOptions({ability,background,origin,originPicks={},gear}){
  C.creator.abilityPlan(ability);
  return Origins.resolve({cls:'mystic',origin,background,ability,picks:{...originPicks,'gear-mode':[gear.mode]}});
}
function profile({actor,level,order,picks},orderTraining={}){
  const path=definition(order,level);
  check(actor==='hero'||actor==='ally','Unknown Mystic owner');
  plain(picks);
  fields(picks,['origin','background','ability','originPicks','skills','orderSkills','gear',...(level>=4?['asi']:[])]);
  const {origin,originPicks,orderSkills,asi=[]}=picks;
  const o=originOptions(picks);
  check(C.creator2.sameRecord(originPicks,o.picks),'Check origin and background choices');
  const study=path.find(f=>f.skills);
  check(strings(picks.skills)&&picks.skills.length===2&&picks.skills.every(s=>skills.includes(s)),'Choose two Mystic skills');
  check(strings(orderSkills)&&orderSkills.length===(study?.count??0)&&orderSkills.every(s=>study.skills.includes(s)),
    'Check Order skills');
  const trained=[...o.skills,...picks.skills,...orderSkills,...orderTraining.skills??[]];
  check(unique(trained),'Choose distinct skills across origin, background, class and Order');

  const scores={...o.scores};
  check(strings(asi)&&asi.length===(level>=4?2:0),'Choose two ability points at level 4');
  for(const k of asi){
    check(C.abilities.includes(k)&&scores[k]<20,'Choose an ability below 20');
    scores[k]++;
  }
  const mods=Object.fromEntries(C.abilities.map(k=>[k,DMRules.mod(scores[k])]));
  const proficiency=DMRules.proficiency(level),attack=mods.int+proficiency;
  check(proficiency===levels[level-1].proficiency,'Mismatched proficiency table');
  const learned=[...common,...path].filter(f=>f.level<=level);
  const grants=key=>[...learned.flatMap(f=>f[key]??[]),...orderTraining[key]??[]];
  const training={skills:trained,saves:['int','wis'],tools:o.tools,languages:o.languages,
    armor:[...new Set(['light',...o.armorProficiencies,...grants('armor')])],
    weapons:[...new Set(['simple',...o.weaponProficiencies,...grants('weapons')])]};
  const saves=Object.fromEntries(C.abilities.map(k=>[k,mods[k]+(training.saves.includes(k)?proficiency:0)]));
  const skillBonuses=Object.fromEntries(Object.entries(C.skillAbilities).map(([k,a])=>[k,mods[a]+(trained.includes(k)?proficiency:0)]));
  const hpPerLevel=o.hpPerLevel+(learned.find(f=>f.hpPerLevel)?.hpPerLevel??0);
  const hp=8+mods.con+(level-1)*Math.max(1,5+mods.con)+level*hpPerLevel;
  const kit=equipment(actor,{origin},o,training,picks.gear,scores,mods,order);
  return {actor,order,level,hp,maxHp:hp,hitDie:8,hitDice:level,scores,mods,proficiency,attack,dc:8+attack,
    training,saves,skills:trained,skillBonuses,features:learned.map(f=>f.id),ac:kit.ac,equipment:kit};
}

function previewFeature(build,event){
  plain(event);
  const p=profile(build);
  check(p.actor===event.actor&&p.features.includes(event.id),'Wrong owner or unavailable feature');
  const feature=[...common,...definition(p.order,p.level)].find(f=>f.id===event.id);
  return {actor:p.actor,id:feature.id,...preview(p,feature,event,levels[p.level-1])};
}

module.exports={source,orders,levels,common,skills,defaults,profile,originOptions,previewFeature};
