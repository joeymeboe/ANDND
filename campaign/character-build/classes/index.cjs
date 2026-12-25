'use strict';

const {inventory,key,children,missing,byOwner}=require('./sources.cjs');
const {Characters:C,Advancement44}=require('../../game-runtime.cjs');
const {bindings,ownField}=require('./reader.cjs');
const {check}=require('../validate.cjs');
const K=C.creator2,H=C.house43,G=C.growth;
const all=Array.from({length:Advancement44.ceiling},(_,i)=>i+1);
const gaps=[
  'Class coverage uses creator edition 2, the reviewed 44 expansion and class-linked spell sources. No complete noncaster subclass lists for the other supplements are pinned.',
  'Artificer and the unmatched supplement paths need reviewed class readers. Spell lists and optional features are references only.'
];

function definition(id,parent,entry,blocked){
  const cls=parent??id;
  const special=id==='mastermind'?id:['tarocchi','pugilist'].includes(cls)?cls:null;
  const route=blocked?'held':special?'custom':'native';
  const groups=byOwner.get(id)??[];
  const refs=groups.flatMap(g=>g.routes.map((_,index)=>({group:g.id,index})));
  const spells=groups.map(g=>({
    group:g.id,source:g.source,gate:g.gate??null,review:g.review??null,requires:g.requires??[],
    routes:g.routes.map(r=>({min:r.min??null,rank:r.rank??null,access:r.access,list:r.requiresList??null}))
  }));
  const implementation=entry===null?[]:all.filter(n=>n>=entry&&
    (n<=3||G.coreFive?.(cls,parent?id:null,n)||Advancement44.supported({cls,subclass:parent?id:cls==='rogue'?'mastermind':null},n)));
  const levels=blocked?[]:implementation;
  const holds=blocked?[blocked]:[];
  if(entry!==null){
    if(entry>1)holds.push('Requires '+cls+' level '+entry+' before selecting this path.');
    holds.push('No reviewed growth after level '+implementation.at(-1)+'.');
  }
  const book=entry===null?groups.find(g=>['class','subclass'].includes(g.kind)).source:
    id==='mastermind'?'scag':special?'andnd':'phb';
  const data={book,entry,implementation,levels,heldLevels:all.filter(n=>!levels.includes(n)),
    historyCapacity:Advancement44.ceiling,houseAwardLimit:3,houseAwards:levels.filter(n=>n===2||n===3),spells};
  if(spells.length)data.spellPolicy='References only. The current approved sheet controls selections. Unbound alternate lists, conditional uses and costs remain unavailable.';
  if(cls==='rogue'&&!parent&&!G.coreFive)data.onlyMastermind=[4,5];
  if(!blocked){
    data.reader='Characters.house43 + creator2 + growth';
    data.choiceScope='Public default draft. The adapter recalculates domains, exclusions, costs and grants for the submitted choices.';
    data.hpPolicy='Maximum first die, fixed half die plus one thereafter. Recompute Constitution changes and class and origin bonuses via growth.';
  }
  return {...key(id,parent),parent,route,handler:blocked?null:'class.'+(special??'reader'),
    requires:entry===null?[]:[{creator:2,cls,entry},{growth:'Verified next-level award for a living owner'}],
    choices:[],grants:[],holds,data,refs};
}

function record(row,{fields,actor,origin},prior){
  const p=C.profile(actor),level=actor.level;
  for(const f of fields){
    const {id,label,count,options,locked,disabled}=f;
    row.choices.push({level,id,label,count,options:Object.keys(options),
      unavailable:disabled??{},locked:locked??null});
  }
  const before=prior?C.profile(prior):null;
  const old=before?.features??origin.features;
  const features=p.features.filter(id=>!old.includes(id));
  row.grants.push({level,example:true,features:features.filter(id=>!H.inactive(id,actor.subclass)),
    inactive:features.filter(id=>H.inactive(id,actor.subclass)),removed:old.filter(id=>!p.features.includes(id)),
    hitDie:p.hitDie,hpGain:p.maxHp-(before?.maxHp??0),proficiency:p.proficiency,
    resources:p.resourceLimits,casting:p.casting,slots:p.maxSlots,
    cantrips:actor.cantrips.length,learned:actor.learned.length,prepared:actor.prepared.length,
    nextPrepared:(actor.nextPrepared??actor.prepared).length,
    ...(prior?{}:{skills:actor.skills,kit:actor.kit,saves:p.saveProficiencies})});
}

// Discover the real class menu, then branch at its actual unlock. Compare
// each menu against the independently pinned paths, including disabled ones.
function compileClass(cls){
  const base=definition(cls,null,1,null);
  const draft=H.creator.defaults(cls);
  const start=picks=>{
    const d=H.creator.adjust({...draft,picks:{...draft.picks,...picks}});
    const {actor,origin,gear}=K.review(d);
    check(!gear.overCapacity,'Default gear exceeds capacity for '+cls);
    return {fields:H.creator.options(d).fields.filter(f=>ownField(f.id)),actor,origin};
  };
  let prior;
  const step=(a,level,picks={})=>{
    if(level===1)return start(picks);
    const offer=H.level(a,level,picks);
    return {fields:offer.fields,actor:G.apply(a,{level,picks:offer.picks})};
  };
  for(const n of base.data.levels){
    const initial=step(prior,n);
    const {fields,actor}=initial;
    const menu=fields.find(f=>f.id==='class-subclass'||f.id==='growth-subclass');
    if(!menu){
      record(base,initial,prior);
      prior=actor;
      continue;
    }
    base.data.pathEntry=n;
    base.data.paths=Object.keys(menu.options);
    base.choices.push({level:n,id:menu.id,label:menu.label,count:menu.count,
      options:base.data.paths,unavailable:menu.disabled??{},locked:null});
    const rows=[base];
    for(const id of base.data.paths){
      const path=children.get(id);
      check(path?.parent===cls&&path.entry===n,'Review path or entry level '+cls+'/'+id);
      const blocked=menu.disabled?.[id]?'Historical path disabled for new House choices by game/house-choices43.js.':null;
      const row=definition(id,cls,n,blocked);
      let a=prior;
      for(const level of row.data.levels){
        const result=level===n&&actor.subclass===id?initial:step(a,level,level===n?{[menu.id]:[id]}:{});
        check(result.actor.subclass===id,'Unexpected path replacement for '+id);
        record(row,result,a);
        a=result.actor;
      }
      rows.push(row);
    }
    for(const level of base.data.levels.filter(level=>level>=n)){
      const paths=rows.slice(1).filter(r=>r.data.levels.includes(level)).map(r=>r.id);
      check(paths.length,'Missing growth for '+cls+' level '+level);
      base.grants.push({level,seeSelectedPath:paths});
    }
    return rows;
  }
  throw Error('No subclass menu for '+cls);
}
function compile(){
  // Mystic has its own learning and psi ledger, including expansion Orders.
  // Its dedicated branch emits the only Mystic class keys.
  const rows=Object.keys(K.classes).filter(id=>id!=='mystic').flatMap(compileClass);
  for(const [id,parent] of missing){
    rows.push(definition(id,parent,null,
      'Spell source only. Requires a reviewed '+(parent?'subclass entry and level grants for '+parent:'class, starting kit and growth reader')+'.'));
  }
  return structuredClone(rows);
}
module.exports={inventory,compile,bindings,gaps};
