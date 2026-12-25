'use strict';
// Desktop registration only. The ordinary reader owns the list, confirmation,
// debits and replay. Never turn the discovery list into automatic grants.
const {bind,describe,edition}=require('../bind.cjs');
const base=require('../admission.cjs');
const world=require('./overnight-world.cjs');
const focused=require('./overnight-world-focused.cjs');
const point=require('./overnight-world-point.cjs');
const area=require('./overnight-world-area.cjs');
const selector=require('./overnight-selector.cjs');
const reviewed=require('./overnight-selector-reviewed.cjs');
const literal=require('./overnight-selector-literals.cjs');
const pinned=require('./overnight-selector-points.cjs');
const material=require('./overnight-selector-elements.cjs');
const {sceneCapabilities}=require('./world-scene.cjs');
const {ledger}=require('./knowledge-eligibility.cjs');
const {open}=require('../../spell-world/cast.cjs');
const initial='fire-bolt blight guidance resistance cure-wounds healing-word shield-of-faith death-ward heal regenerate'.split(' ');
const directIds=Object.freeze([...initial,...world.ids,...focused.ids,point.id,...area.areaIds]);
const privateIds=Object.freeze([...reviewed.previous,...reviewed.added,...literal.ids,...pinned.ids,...material.ids]);
const ids=Object.freeze([...directIds,...privateIds]);
const assert=ok=>{if(!ok)throw Error('Unsupported witnessed spell selection.')};
const none=()=>[];
function create(library,geometryFor,selection,sources={}){
  assert(library?.edition===edition&&typeof geometryFor==='function'&&Array.isArray(selection)&&
    selection.length&&new Set(selection).size===selection.length&&selection.every(id=>ids.includes(id)));
  const eligibleIds=Object.freeze([...selection]);
  const {subjectsFor,pointFor,choicesFor,groundFor,approvedFor}=sources;
  for(const fn of [subjectsFor,pointFor,choicesFor,groundFor,approvedFor])
    assert(fn===undefined||typeof fn==='function');
  const subset=set=>eligibleIds.filter(id=>set.includes(id));
  const direct=subset(directIds),keys=subset([...reviewed.previous,...reviewed.added]);
  for(const id of eligibleIds){
    const d=describe(library.lookup(id));
    assert(d.route!=='held'&&Boolean(d.decision)===privateIds.includes(id));
  }
  function geometry(s,k){
    const g=geometryFor(s,k);
    assert(g&&(g.revision===undefined||g.revision===s.revision));
    return g;
  }
  // Single targets once arrived unstamped. Require an actual authorization
  // envelope before passing just its reviewed alternatives to N2.
  function subjects(s,actor,id,rank,g){
    const a=subjectsFor?.(s,actor,id,rank,g);
    if(!a||a.reviewed!==true||a.actor!==actor||a.id!==id||a.rank!==rank||
      a.place!==g.id||a.stamp!==s.sceneStamp||a.revision!==s.revision||!Array.isArray(a.subjects))return [];
    const cure=id==='lesser-restoration'||id==='greater-restoration';
    const seen=new Set();
    for(const item of a.subjects){
      if(!item||typeof item.id!=='string'||!Object.hasOwn(s.units,item.id)||seen.has(item.id)||
        typeof item.label!=='string'||!item.label.trim()||/[\x00-\x1f\x7f]/.test(item.label)||
        Object.keys(item).some(k=>k!=='id'&&k!=='label'&&!(cure&&k==='condition')))return [];
      seen.add(item.id);
    }
    return a.subjects;
  }
  const terms=bind(library,subset([...literal.ids,...pinned.ids])).map(h=>
    (literal.ids.includes(h.id)?literal.literals:pinned.staged)(library,h,geometry,approvedFor));
  for(const id of subset(material.ids))terms.push(material.element(library,id,geometry,approvedFor));
  const policies=area.combine(terms,base.measured(library,subset(initial),subjects),
    world.measured(library,subset(world.ids),subjects),focused.focused(library,subset(focused.ids),subjects),
    direct.includes(point.id)?point.atPoint(library,pointFor??(()=>null)):[],
    area.measured(library,subset(area.ids),choicesFor??none,groundFor));
  const privateReader=keys.length?selector.create(library,geometry,keys,approvedFor??none):null;
  const handlers=Object.freeze([...area.withGround(bind(library,direct),groundFor),
    ...terms.map(t=>t.handler),...(privateReader?.handlers??[])]);
  const inventory=ledger(library,geometry,eligibleIds);
  const cast=open(library,geometry,handlers);

  function plans(s){
    const actor=s.turn?.active;
    if(!s.spellLedger?.records||!s.spellLedger?.balances||!s.casters?.[actor]||
      !['room','board','field'].includes(s.context)||s.review||s.pending||s.interrupt||s.focusSave)return [];
    const g=geometryFor(s,actor);
    if(!g||g.stamp!==s.sceneStamp||g.mode!==s.context||g.revision!==undefined&&g.revision!==s.revision||
      !Array.isArray(g.permitted?.[actor]))return [];
    const permitted=new Set(g.permitted[actor]),out=[];
    // One binding for each shared single/group ID. A projected source may
    // have a grant absent from the unprojected character's own pools.
    for(const {id,offers} of policies){
      if(!permitted.has(id)||Boolean(s.localChoice)!==pinned.ids.includes(id)||
        s.localChoice&&s.localChoice.spell!==id)continue;
      const seen=new Set();
      for(const source of inventory.routes(s,id)){
        const {rank,mode,provider}=source;
        const head={schema:1,id,actor,revision:s.revision,trigger:null,rank,mode,provider};
        let staged;
        try{staged=inventory.project(s,head)}catch{continue}
        for(const {measurement,target,...pick} of offers(staged,actor,rank,g)){
          const plan={id,rank,target,...pick},key=JSON.stringify(plan);
          if(seen.has(key))continue;
          if(measurement&&!sceneCapabilities(staged,g,
            {...measurement,actor,id,revision:s.revision,stamp:g.stamp,targets:pick.targets}).ready)continue;
          try{cast.quote(staged,{...head,...pick})}catch{continue}
          seen.add(key);
          out.push(plan);
        }
      }
    }
    if(privateReader)out.push(...privateReader.plans(s));
    return out;
  }
  return Object.freeze({library,geometryFor:geometry,eligibleIds,handlers,plans});
}
// Keep the original inventory and pinned reader dependency closure.
// Only an explicit high-rank field host loads this separate extension.
function openHigh(options){
  return require('./overnight-high-spells.cjs').open(options);
}
// Separately selected field casts, including journaled long actions.
// This never expands the ordinary inventory or grants access in an old save.
function openMore(options){
  return require('./overnight-high-more.cjs').open(options);
}
// Explicit opt-in. No new choices are added to existing readers.
function openRemaining(options){
  return require('./overnight-remaining-field.cjs').open(options);
}
function openRemainingRoom(options){
  return require('./overnight-remaining-room.cjs').open(options);
}
function openRemainingReaction(options){
  return require('./overnight-remaining-reactions.cjs').open(options);
}
// Alternative time only, with no expansion to existing readers.
function openTimed(options){
  return require('./overnight-high-more.cjs').openTimed(options);
}
module.exports=Object.freeze({create,openTimed,ids,directIds,privateIds,openHigh,openMore,openRemaining,
  openRemainingRoom,openRemainingReaction});
