'use strict';

const {Characters:C,ExpandedClasses44,TarocchiDeck44,Pugilist44,Mastermind44}=require('../../game-runtime.cjs');
const {fromSheet}=require('../../spell-access.cjs');
const {library}=require('../spells.cjs');
const {check}=require('../validate.cjs');
const {key,children}=require('./sources.cjs');
const K=C.creator2,G=C.growth,H=C.house43;
const ownField=id=>id.startsWith('class-')||id.startsWith('gear-');
const originPicks=picks=>Object.fromEntries(Object.entries(picks).filter(([id])=>!ownField(id)));
const added=(current,prior=[])=>current.filter(id=>!prior.includes(id));

// Never repair a submitted choice. House options are a preview of the
// dependent menus. Only an exact submission is accepted by the reader.
function project(row,c,picks,options){
  const cls=row.parent??row.id,{actor,level}=c;
  check(!c.cls||c.cls===cls,'Wrong class');
  let next,start;
  if(level===1){
    check(!c.sheet&&!c.award&&c.draft?.creator===2&&c.draft.cls===cls,'Expected a new creator 2 draft');
    const fixed=originPicks(c.draft.picks);
    const draft={...c.draft,picks:{...fixed,...picks}};
    check(K.sameRecord(fixed,originPicks(draft.picks)),'Origin, background and notes belong to the draft');
    options.push(...H.creator.options(draft).fields.filter(f=>ownField(f.id)));
    check(K.sameRecord(draft.picks,H.creator.adjust(draft).picks),'Choose the required available skills, kit and class options');
    start=K.review(draft,actor);
    check(!start.gear.overCapacity,'Kit exceeds carrying capacity');
    next=start.actor;
  }else{
    const {award:a,sheet}=c;
    check(a?.verified===true&&a.kind==='level'&&a.actor===actor&&a.id===c.acquisition&&a.level===level,
      'No matching earned advancement');
    check(a.source==='fixture'||(a.source==='house'&&level<=3),'House awards stop at level 3');
    check(sheet?.creator===2&&sheet.id===actor&&sheet.cls===cls&&sheet.level===level-1&&sheet.hp>0&&!sheet.dead,
      'Expected the living owner at the preceding level');
    C.validate(sheet);
    const offer=H.level(sheet,level,picks);
    options.push(...offer.fields);
    check(K.sameRecord(picks,offer.picks),'Submit exactly the offered advancement choices');
    next=G.apply(sheet,{level,picks});
  }
  if(row.parent!==null)check(next.subclass===row.id,'Wrong subclass');
  if(next.subclass){
    const path=children.get(next.subclass);
    check(path?.parent===cls&&path.entry<=level,'Unknown or premature path');
    check(c.approved.includes(key(next.subclass,cls).source.digest),'Approve the selected subclass source');
    // A historic path can replay under creator2 even when no longer
    // selectable. Guard parent-row previews after the original choice too.
    if(!row.parent)check(row.grants.find(g=>g.level===level)?.seeSelectedPath?.includes(next.subclass),
      'This path is disabled in the House');
  }
  return {next,start,profile:C.profile(next)};
}

// The gear reader merges like items. Remove only the quantity from the
// background when attributing kit items to this class.
function kitGrant(start){
  const {gear,origin,actor}=start;
  const items=structuredClone(actor.inventory);
  if(gear.mode==='kit')for(const item of origin.backgroundGear){
    const current=items.find(i=>i.name===item.name&&i.weightHundredths===Math.round(item.weight*100)&&i.quantity>=item.quantity);
    check(current,'Background allocation is ambiguous');
    current.quantity-=item.quantity;
  }
  return {type:'equipment',mode:gear.mode,kit:actor.kit,items:items.filter(i=>i.quantity),
    purchaseBalance:gear.mode==='funds'?gear.copper:null};
}

// Summarize structural changes only. Paid balances are the reader's result,
// never a second grant of the capacity or a combat action.
function effects({next:a,start,profile:p},before){
  const prior=before?C.profile(before):null;
  const {hitDie,maxHp,proficiency}=p;
  const improved=before?Object.fromEntries(Object.keys(a.scores).filter(k=>before.scores[k]!==a.scores[k])
    .map(k=>[k,a.scores[k]-before.scores[k]])):{};
  const features=added(p.features,prior?.features??start.origin.features);
  const resources=Object.fromEntries(Object.entries(p.resourceLimits)
    .filter(([id])=>!['relentless-endurance','breath-weapon','infernal-legacy'].includes(id))
    .map(([id,rule])=>[id,{...rule,remaining:({'second-wind':a.wind,'action-surge':a.surge,
      'arcane-recovery':a.recovery})[id]??a.resources[id]}]));
  const grants=[
    {type:'level',cls:a.cls,level:a.level,subclass:a.subclass,hitDie,hitDice:a.hitDice,hp:a.hp,maxHp,
      hpGain:maxHp-(prior?.maxHp??0),improved,proficiency,resources},
    {type:'training',skills:added(a.skills,before?.skills),expertise:added(a.expertise,before?.expertise),
      tools:added(p.tools,prior?.tools??start.origin.tools),languages:added(p.languages,prior?.languages??start.origin.languages),
      features:features.filter(id=>!H.inactive(id,a.subclass)),inactive:features.filter(id=>H.inactive(id,a.subclass)),
      removedFeatures:added(prior?.features??[],p.features),removedSkills:added(before?.skills??[],a.skills),
      ...(start?{saves:start.training.saves,armor:start.training.armor,weapons:start.training.weapons}:{})}
  ];
  if(start)grants.push(kitGrant(start));
  if(p.casting){
    // A provider pointer alone is never a permission to cast. Special
    // grants remain with their actual owner, outside ordinary slot funding.
    const special=['tarocchi','pugilist'].includes(a.cls);
    const access=special?null:fromSheet(library,C,a);
    const preparedList=['cleric','druid','paladin'].includes(a.cls);
    grants.push({type:'casting',ability:p.casting,cantrips:a.cantrips,
      known:preparedList?[]:a.learned,preparationList:preparedList?a.learned:[],
      book:a.cls==='wizard'?a.learned:[],prepared:a.prepared,always:a.alwaysPrepared,
      nextPrepared:a.nextPrepared??a.prepared,rituals:access?.lists.rituals??[],
      pools:access?.pools??{},payments:access?.grants??[],
      owner:special?a.cls:'spell-access',freeUses:[]});
  }
  return grants;
}

function tarocchi(a,p){
  const view=TarocchiDeck44.view(a.cards,ExpandedClasses44.profile(p));
  return {type:'cards',owner:'TarocchiDeck44',handSize:view.handSize,force:view.force,ace:view.ace};
}
function pugilist(a){
  Pugilist44.validateState(a.pugilist,a.level,a.subclass);
  return {type:'pugilist',owner:'Pugilist44',moxie:a.resources.moxie??0,
    exhaustion:a.pugilist.exhaustion,hound:a.pugilist.hound??null};
}
function mastermind(a,p){
  check(a.cls==='rogue'&&a.subclass==='mastermind'&&Mastermind44.sneakDice(a.level)===p.sneakDice,
    'Mismatched Mastermind grant');
  return {type:'mastermind',owner:'Mastermind44',sneakDice:p.sneakDice,help:p.actions.includes('master-help')};
}
function adapter(expected){
  return ({row,context,picks})=>{
    const options=[];
    try{
      const result=project(row,context,picks,options);
      const {next,profile}=result;
      const hook=next.cls==='tarocchi'?tarocchi:next.cls==='pugilist'?pugilist:
        next.subclass==='mastermind'?mastermind:null;
      check(hook===expected||(!row.parent&&row.id==='rogue'&&hook===mastermind),'Wrong class handler');
      const grants=effects(result,context.sheet);
      if(hook)grants.push(hook(next,profile));
      return {eligible:true,options,grants,reasons:[]};
    }catch(error){
      return {eligible:false,options,grants:[],reasons:[error.message]};
    }
  };
}
const bindings={
  'class.reader':adapter(null),'class.tarocchi':adapter(tarocchi),
  'class.pugilist':adapter(pugilist),'class.mastermind':adapter(mastermind)
};
module.exports={bindings,project,ownField};
