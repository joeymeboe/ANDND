'use strict';
// These direct handlers consume the approved skill name or energy verbatim.
// A skill name can include spaces and capitals. Never turn it into a key,
// normalize it or depend on an unverified proficiency list.
const {isDeepStrictEqual:equal}=require('node:util');
const {sceneCapabilities}=require('./world-scene.cjs');
const ids=Object.freeze(['borrowed-knowledge','skill-empowerment','protection-from-energy']);
function literals(library,h,geometry,approvedFor){
  const {id}=h,row=library.lookup(id),self=id==='borrowed-knowledge';
  if(!ids.includes(id)||h.kind!=='local-effect')throw Error('Unexpected literal binding.');
  function offers(s,actor,rank,g){
    if(!approvedFor||s.localChoice||s.pending||Object.values(s.counterOffers??{}).some(v=>v.includes(actor)))return [];
    const spec=h.spec(row).target,needs=self?['clock']:['clock','touch','willing'];
    const rows=approvedFor(s,actor,id);
    if(!Array.isArray(rows))return [];
    const labels=new Set(),seen=new Set(),out=[];
    for(const item of rows){
      const a=item?.record,label=item?.label;
      if(!a||typeof label!=='string'||!label.trim()||label!==label.trim()||/[\x00-\x1f\x7f]/.test(label)||
        a.actor!==actor||a.reviewed!==true||a.spell!==id||a.rank!==rank||a.place!==g.id||
        a.revision!==s.revision||a.stamp!==s.sceneStamp||Object.keys(a).length!==9||
        !Array.isArray(a.subjects)||a.subjects.length!==(self?0:1)||typeof a.token!=='string')continue;
      const targets=[...a.subjects],k=self?actor:targets[0],u=s.units[k];
      if(typeof k!=='string'||!Object.hasOwn(s.units,k)||u.hidden||u.dead||u.destroyed||u.kind==='object'||
        u.place!==g.id||!g.observers?.[actor]?.ids?.includes(k))continue;
      if(k!==actor){
        const willing=g.observers[actor].willing;
        if(!Array.isArray(willing)||!willing.includes(k))continue;
      }
      if(!sceneCapabilities(s,g,{id,actor,rank,revision:s.revision,stamp:g.stamp,targets,spec,needs}).ready)continue;
      let options;
      try{options=Array.isArray(h.choices)?h.choices:h.choices(s,k)}catch{continue}
      if(!options.includes(a.token))continue;
      const key=JSON.stringify([targets,a.token]);
      if(seen.has(key)||labels.has(label))return [];
      seen.add(key);labels.add(label);
      out.push({target:label,targets,decision:a.token});
    }
    return out;
  }
  const handler=Object.freeze({...h,bind(s,q,...args){
    if(q.trigger!==null||q.ready||q.mode==='ritual'||q.id!==id||
      !offers(s,q.actor,q.rank,geometry(s,q.actor)).some(o=>o.decision===q.decision&&equal(o.targets,q.targets)))
      throw Error('Missing current literal approval.');
    return h.bind(s,q,...args);
  }});
  return {id,handler,offers};
}
module.exports=Object.freeze({ids,literals});
