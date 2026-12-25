'use strict';
// These direct rules require both a staged witness and an explicit point.
// The point is read from the approved record, never the player's command.
const {isDeepStrictEqual:equal}=require('node:util');
const {stamp}=require('../../spell-rulings/host.cjs');
const {scene,sceneCapabilities}=require('./world-scene.cjs');
const fields=Object.freeze({'arcane-eye':'at','galders-speedy-courier':'at','healing-spirit':'center','conjure-volley':'point'});
const ids=Object.freeze(Object.keys(fields));
function staged(library,h,geometry,approvedFor){
  const {id}=h;
  if(!ids.includes(id)||h.kind!=='local-effect')throw Error('Unexpected point binding.');
  function offers(s,actor,rank,g){
    const a=s.localChoice;
    if(!a||!approvedFor||a.reviewed!==true||a.actor!==actor||a.spell!==id||a.rank!==rank||
      a.place!==g.id||a.revision!==s.revision||a.stamp!==s.sceneStamp||!stamp(a.token)||
      !equal(a.subjects,[])||s.pending||Object.values(s.counterOffers??{}).some(v=>v.includes(actor)))return [];
    const rows=approvedFor(s,actor,id);
    if(!Array.isArray(rows)||rows.length!==1||!equal(rows[0]?.record,a))return [];
    const label=rows[0].label,point=a[fields[id]];
    if(typeof label!=='string'||!label.trim()||label.trim()!==label||/[\x00-\x1f\x7f]/.test(label)||
      !point||Object.keys(point).some(k=>!['q','r','z'].includes(k))||
      ![point.q,point.r,point.z].every(Number.isSafeInteger))return [];
    const spec=h.spec(library.lookup(id)).target;
    if(!sceneCapabilities(s,g,{actor,id,revision:s.revision,stamp:g.stamp,spec,point,
      targets:[],needs:['clock','point','measured-range']}).ready||!scene(s,actor,g).knownPoint(actor,point))return [];
    return [{target:label,targets:[],decision:a.token,point:{...point}}];
  }
  const handler=Object.freeze({...h,bind(s,q,...args){
    if(q.trigger!==null||q.ready||q.mode==='ritual'||q.id!==id||!equal(q.targets,[])||
      !offers(s,q.actor,q.rank,geometry(s,q.actor)).some(o=>o.decision===q.decision&&equal(o.point,q.point)))
      throw Error('Missing current point approval.');
    return h.bind(s,q,...args);
  }});
  return {id,handler,offers};
}
module.exports=Object.freeze({ids,staged});
