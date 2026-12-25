'use strict';
// Psychic focus is a member choice, independent of spell concentration.
// Only the reviewed intersection with learned disciplines is offered.
const {check}=require('../rules-expansion/record.cjs');
const grants={
  "crown-of-despair": {
    "name": "Crown of Despair",
    "skill": "intimidation",
    "description": "Advantage on intimidation"
  },
  "mantle-of-fear": {
    "name": "Mantle of Fear",
    "skill": "intimidation",
    "description": "Advantage on intimidation"
  },
  "mantle-of-joy": {
    "name": "Mantle of Joy",
    "skill": "persuasion",
    "description": "Advantage on persuasion"
  },
  "aura-sight": {
    "name": "Aura Sight",
    "skill": "insight",
    "description": "Advantage on insight"
  },
  "intellect-fortress": {
    "name": "Intellect Fortress",
    "resist": [
      "psychic"
    ],
    "description": "Resist psychic"
  },
  "psychic-assault": {
    "name": "Psychic Assault",
    "psychicTalentDamageBonus": 2,
    "description": "+2 psychic talent damage"
  },
  "psychic-disruption": {
    "name": "Psychic Disruption",
    "skill": "deception",
    "description": "Advantage on deception"
  },
  "psychic-phantoms": {
    "name": "Psychic Phantoms",
    "skill": "deception",
    "description": "Advantage on deception"
  },
  "bestial-form": {
    "name": "Bestial Form",
    "skill": "animal-handling",
    "description": "Advantage on animal handling"
  },
  "brute-force": {
    "name": "Brute Force",
    "skill": "athletics",
    "description": "Advantage on athletics"
  },
  "corrosive-metabolism": {
    "name": "Corrosive Metabolism",
    "resist": [
      "acid",
      "poison"
    ],
    "description": "Resist acid and poison"
  },
  "diminution": {
    "name": "Diminution",
    "skill": "stealth",
    "description": "Advantage on stealth"
  },
  "psionic-restoration": {
    "name": "Psionic Restoration",
    "description": "Stabilize by touch as a bonus action"
  },
  "nomadic-chameleon": {
    "name": "Nomadic Chameleon",
    "skill": "stealth",
    "description": "Advantage on stealth"
  },
  "mastery-of-fire": {
    "name": "Mastery of Fire",
    "resist": [
      "fire"
    ],
    "fireDamageBonus": 2,
    "description": "Resist fire · +2 fire damage"
  },
  "mastery-of-ice": {
    "name": "Mastery of Ice",
    "resist": [
      "cold"
    ],
    "description": "Resist cold"
  },
  "mastery-of-weather": {
    "name": "Mastery of Weather",
    "resist": [
      "lightning",
      "thunder"
    ],
    "description": "Resist lightning and thunder"
  },
  "exp-crown-of-envy": {
    "name": "Crown of Envy",
    "skill": "investigation",
    "description": "Advantage on investigation"
  },
  "exp-mantle-of-pride": {
    "name": "Mantle of Pride",
    "skill": "performance",
    "description": "Advantage on performance"
  },
  "exp-infinite-abyss": {
    "name": "Infinite Abyss",
    "skill": "insight",
    "description": "Advantage on insight"
  },
  "exp-metacognition": {
    "name": "Metacognition",
    "skill": "arcana",
    "description": "Advantage on arcana"
  },
  "exp-nomadic-alchemy": {
    "name": "Nomadic Alchemy",
    "skill": "medicine",
    "description": "Advantage on medicine"
  },
  "exp-nomadic-grace": {
    "name": "Nomadic Grace",
    "skill": "acrobatics",
    "description": "Advantage on acrobatics"
  },
  "exp-nomadic-guile": {
    "name": "Nomadic Guile",
    "skill": "sleight-of-hand",
    "description": "Advantage on sleight of hand"
  },
  "exp-nomadic-hunting": {
    "name": "Nomadic Hunting",
    "skill": "survival",
    "description": "Advantage on survival"
  },
  "exp-nomadic-kinship": {
    "name": "Nomadic Kinship",
    "skill": "animal-handling",
    "description": "Advantage on animal handling"
  },
  "exp-nomadic-legend": {
    "name": "Nomadic Legend",
    "skill": "history",
    "description": "Advantage on history"
  },
  "exp-mastery-of-nature": {
    "name": "Mastery of Nature",
    "skill": "nature",
    "description": "Advantage on nature"
  },
  'exp-mastery-of-life-and-death':{name:'Mastery of Life and Death',description:'Advantage on death saving throws'},
  'exp-mastery-of-stars':{name:'Mastery of Stars',description:'Resist radiant damage',resist:['radiant']},
  "exp-soul-reaper": {name:'Soul Reaper',description:'Recover HP equal to your Intelligence modifier when you defeat a foe'},
  "exp-mastery-of-time": {
    "name": "Mastery of Time",
    "skill": "perception",
    "description": "Advantage on perception"
  }
};
const has=id=>typeof id==='string'&&Object.hasOwn(grants,id);
function active(s,k){
  const m=s.members[k],a=s.sheets[k],id=m?.psychicFocus;
  if(!has(id)||!a?.hp||a.cls!=='mystic'||a.dead||m.status!=='alive'||s.fight?.board||
     s.fight?.effects?.[k]?.frozen)return null;
  return require('../game-runtime.cjs').Characters.profile(a).mystic.learning.disciplines.includes(id)?id:null;
}
function clear(s,k){if(s.members[k])delete s.members[k].psychicFocus}
function options(C,E,s,emit){
  const k=s.actor,a=s.sheets[k],m=s.members[k];
  if(a.cls!=='mystic'||!a.hp||a.dead||m.status!=='alive'||s.restChoices||s.pending||s.fight?.bonus||
    m.emerged||m.fallen||s.fight?.board||s.fight?.effects?.[k]?.frozen)return;
  const prior=active(s,k);
  for(const id of C.profile(a).mystic.learning.disciplines){
    if(!has(id)||id===prior)continue;
    const {name,description}=grants[id];
    const replace=prior?' · Replaces '+grants[prior].name:'';
    const label='Psychic Focus · '+name+' · '+description+replace+' · Bonus action · 0 psi';
    emit(id,label,rows=>{
      check(s.actor===k&&active(s,k)===prior);
      m.psychicFocus=id;
      E.effect(rows,'mystic.focus',k,[k],name+' · '+description+'.',{actor:k,discipline:id,prior});
    });
  }
}
function field(C,E,s,emit){
  options(C,E,s,(discipline,label,choose)=>{
    emit('ability',{id:'psychic-focus',target:s.actor,discipline,cost:0},label,'ability',{run(rows){
      choose(rows);E.tick(s,6,rows);
    }});
  });
}
function room(C,E,s,zone,add){
  const f=s.fight,k=s.actor;
  if(f.bonus)return;
  options(C,E,s,(discipline,label,choose)=>add('psychic-focus',k,0,label,'bonus',choose,{discipline}));
  if(active(s,k)!=='psionic-restoration')return;
  const {touch}=require('../session-restoration43.cjs');
  for(const id of f.party){
    const a=s.sheets[id],m=s.members[id],e=f.effects[id];
    if(id===k||a.hp!==0||a.dead||m.place!==f.place||m.fallen||m.emerged||m.status!=='alive'||
       !e||e.fail>=3||e.pass>=3||!touch(s,k,id,zone))continue;
    add('focus-stabilize',id,0,'Stabilize · '+a.name+' · Bonus action · 0 psi','bonus',rows=>{
      e.pass=3;e.fail=0;
      E.effect(rows,'mystic.stabilize',id,[k,id],a.name+' is stable at 0 HP.',{actor:k,target:id});
    });
  }
}
function advantage(id,skill){
  return has(id)&&grants[id].skill===skill.toLowerCase().replaceAll(' ','-');
}
function resists(id,type){return has(id)&&!!grants[id].resist?.includes(type)}
function extra(id,type,talent){
  const effect=has(id)&&grants[id];
  return type==='fire'?effect?.fireDamageBonus??0:type==='psychic'&&talent?effect?.psychicTalentDamageBonus??0:0;
}
module.exports={active,clear,field,room,has,advantage,resists,extra,grants};
