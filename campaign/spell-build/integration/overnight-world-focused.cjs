'use strict';
// Optional explicit single-subject modes. No inferred secondaries, split
// rays or enumeration of a creature's private conditions.
const {describe,bind}=require('../bind.cjs');
const Support=require('../../spell-support.cjs');
const {sceneCapabilities}=require('./world-scene.cjs');
const ids=Object.freeze(['scorching-ray','chain-lightning','lesser-restoration','greater-restoration']);
function focused(library,selection,targetsFor){
  if(!Array.isArray(selection)||!selection.every(id=>ids.includes(id))||typeof targetsFor!=='function')
    throw Error('Unsupported focused spell.');
  const handlers=new Map(bind(library,selection).map(h=>[h.id,h]));
  return selection.map(id=>{
    const row=library.lookup(id),h=handlers.get(id),descriptor=describe(row);
    const cure=id.endsWith('-restoration'),rays=id==='scorching-ray';
    if(descriptor.decision||descriptor.adapter!==(cure?'support':'standard'))
      throw Error('Unexpected selector adapter.');
    return {id,offers(s,actor,rank,g){
      if(!['board','room','field'].includes(s.context)||g.mode!==s.context||!s.casters[actor]||
        !Number.isSafeInteger(rank)||rank<row.level||rank>7||s.units[actor]?.dead)return [];
      const grant={id,rank,characterLevel:s.casters[actor].characterLevel};
      const {target:spec}=cure?Support.spec(row,grant):h.spec(grant);
      if(cure?spec.kind!=='creature'||spec.range!==5:
        spec.kind!=='either'||(rays?spec.repeat!==true||spec.min!==rank+1||spec.max!==spec.min:
          spec.link?.from!=='first'||spec.min!==1))return [];
      const offers=[],seen=new Set();
      for(const candidate of targetsFor(s,actor,id,rank,g)){
        const {id:k,label,condition}=candidate;
        if(Object.keys(candidate).some(key=>!['id','label','condition'].includes(key))||
          typeof k!=='string'||!g.observers?.[actor]?.ids?.includes(k)||!Object.hasOwn(s.units,k)||
          typeof label!=='string'||!label.trim()||seen.has(k))continue;
        const u=s.units[k];
        if(!u||u.hidden||u.dead||u.destroyed||u.kind==='object'||u.place!==g.id)continue;
        const targets=Array(rays?spec.min:1).fill(k);
        const needs=['clock','measured-range',cure?'touch':rays?'ordered-targets':'sight'];
        if(!sceneCapabilities(s,g,{actor,id,targets,spec,needs,revision:s.revision,stamp:s.sceneStamp}).ready)continue;
        if(cure){
          // The caller must already have one reviewed, observable selection.
          // Never put a source, private condition ID or diagnosis in the label.
          if(typeof condition!=='string'||!condition)continue;
          try{Support.validate(s,{id,targets,condition})}catch{continue}
          // A second selection for one recipient cannot be silently preferred.
          if(offers.some(o=>o.targets[0]===k)){
            offers.splice(offers.findIndex(o=>o.targets[0]===k),1);
            seen.add(k);
            continue;
          }
          offers.push({targets,target:label,condition});
        }else if(condition===undefined){
          seen.add(k);
          offers.push({targets,target:label+(rays?' · All '+targets.length+' rays':' · Primary only')});
        }
      }
      return offers;
    }};
  });
}
module.exports=Object.freeze({ids,focused});
