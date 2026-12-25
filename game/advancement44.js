// 2014 character advancement. The schedule describes the whole single-class
// progression. A class still needs a reviewed grant for each playable level.
const Advancement44=(()=>{
  'use strict';
  const ceiling=20;
  const standard=[4,8,12,16,19];
  const paths={
    tarocchi:{through:5,improvements:standard},
    pugilist:{through:5,improvements:standard},
    mastermind:{through:5,improvements:[4,8,10,12,16,19]}
  };
  const names={str:'Strength',dex:'Dexterity',con:'Constitution',
    int:'Intelligence',wis:'Wisdom',cha:'Charisma'};
  function path(a){
    if(a.cls==='rogue')return a.subclass==='mastermind'?paths.mastermind:null;
    if(a.cls==='tarocchi'||a.cls==='pugilist')return paths[a.cls];
  }
  function supported(a,level){
    return Number.isInteger(level)&&level>=2&&level<=ceiling&&level<=path(a)?.through;
  }
  // Recompute the second menu from the first point. A 19 may be raised
  // once and a score of 20 never appears, even on a replayed selection.
  function improve(a,picks,scores){
    const fields=[],values={};
    const preferred=a.cls==='rogue'?'dex':a.cls==='pugilist'?'str':a.casting;
    for(const key of ['one','two']){
      const id='growth-asi-'+key;
      const available=Object.keys(names).filter(k=>scores[k]<20);
      const options=Object.fromEntries(available.map(k=>[k,names[k]+' · '+scores[k]+' → '+(scores[k]+1)]));
      const choice=Array.isArray(picks[id])?picks[id][0]:null;
      const selected=[choice,preferred,'con',...available].find(k=>available.includes(k));
      if(!selected)throw Error('No ability below 20.');
      fields.push({id,label:key==='one'?'First point':'Second point',
        group:'Ability score improvement',count:1,options});
      values[id]=[selected];
      scores[selected]++;
    }
    return {fields,picks:values};
  }
  function resolve(a,level,picks){
    if(!supported(a,level)||a.level!==level-1)throw Error('Choose the next available level.');
    const scores={...a.scores},asi=path(a).improvements.includes(level)?improve(a,picks,scores):null;
    const {training,casting}=ExpandedClasses44.resolve({...a,scores},level,picks);
    const features=[...training.features],actions=[...training.actions];
    const removedFeatures=[...(training.removedFeatures||[])];
    if(asi)features.push('ability-score-improvement');
    if(level===5&&a.cls==='pugilist')features.push('extra-attack');
    if(level===5&&a.cls==='rogue'){
      removedFeatures.push('sneak-attack-2d6');
      features.push('sneak-attack-3d6','uncanny-dodge');
      actions.push('uncanny-dodge');
    }
    return {scores,casting,training:{...training,features,actions,removedFeatures,
      fields:[...(asi?.fields||[]),...training.fields],picks:{...asi?.picks,...training.picks}}};
  }
  function applyScores(row,scores,level){
    const {actor:a,profile:p}=row;
    const oldCon=p.mods.con;
    a.scores=scores;
    p.proficiency=DMRules.proficiency(level);
    for(const key of Object.keys(names)){
      p.mods[key]=Math.floor((scores[key]-10)/2);
      p.saves[key]=p.mods[key]+(p.saveProficiencies.includes(key)?p.proficiency:0);
    }
    p.strSave=p.saves.str;p.dexSave=p.saves.dex;p.conSave=p.saves.con;
    // The new level's fixed gain will use the new modifier separately.
    p.maxHp+=a.level*(p.mods.con-oldCon);
  }
  // Re-derive the actual equipment after an ability or class die change.
  // The starting gear resolver uses level-one proficiency for its rows.
  function equipment(row){
    const {actor:a,profile:p,origin,training,gear}=row;
    const kit=CreatorGear.resolve(a,{...origin,scores:a.scores,features:p.features,
      fightingStyle:p.style,subclass:p.subclass,
      heavyArmor:training.armor.includes('heavy'),martialWeapons:training.weapons.includes('martial')},a.id);
    if(kit.attack.id!==gear.attack.id||kit.armor!==gear.armor||kit.shield!==gear.shield)
      throw Error('Starting equipment changed during advancement.');
    const attacks=kit.attacks.map(w=>w.proficient?{...w,bonus:w.bonus+p.proficiency-2}:w);
    const primary=attacks.find(w=>w.id===kit.attack.id);
    Object.assign(p,{attacks,primary,attack:primary.bonus,damage:primary.damage,
      die:primary.die,dice:primary.dice,speed:kit.speed/5,ac:kit.ac,capacity:kit.capacity});
  }
  return Object.freeze({ceiling,supported,resolve,applyScores,equipment});
})();
