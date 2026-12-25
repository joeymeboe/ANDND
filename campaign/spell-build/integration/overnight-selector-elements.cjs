'use strict';
// Material identity and aiming point are both part of an elemental review.
// Only the three witnessed appearance branches are enabled here.
const {isDeepStrictEqual:equal}=require('node:util');
const {createHash}=require('node:crypto');
const {bind}=require('../bind.cjs');
const {sceneCapabilities}=require('./world-scene.cjs');
const {valid}=require('../../spell-rulings/host.cjs');
const branches={
  'control-flames':['mode','light','visible fits appearanceReviewed areaFactor color'],
  'mold-earth':['mode','pattern','subjectInstance revisionOfSoil pattern'],
  'shape-water':['kind','color','instance materialRevision waterVisible uniform color']
};
const ids=Object.freeze(Object.keys(branches));
function element(library,id,geometry,approvedFor){
  const [field,mode,extras]=branches[id];
  const allowed=new Set(['reviewed','actor','spell','rank','stamp','revision','place','subjects','point','token',
    field,...extras.split(' ')]);
  function current(s,k){
    if(!approvedFor||s.pending||s.localChoice||Object.values(s.counterOffers??{}).some(v=>v.includes(k)))return [];
    const g=geometry(s,k);
    if(!sceneCapabilities(s,g,{actor:k,id,stamp:s.sceneStamp,revision:s.revision,needs:['clock']}).ready)return [];
    const rows=approvedFor(s,k,id);
    if(!Array.isArray(rows))return [];
    const labels=new Set(),keys=new Set(),result=[];
    for(const candidate of rows){
      const a=candidate?.record,label=candidate?.label,p=a?.point;
      if(a?.[field]!==mode||a.reviewed!==true||a.revision!==s.revision||a.rank!==0||a.spell!==id||
        a.actor!==k||a.stamp!==s.sceneStamp||a.place!==g.id||!valid(a.token)||!equal(a.subjects,[])||
        typeof label!=='string'||!label.trim()||label.trim()!==label||/[\x00-\x1f\x7f]/.test(label)||
        !p||![p.q,p.r,p.z].every(Number.isSafeInteger)||!equal(p,{q:p.q,r:p.r,z:p.z})||
        Object.keys(a).some(key=>!allowed.has(key)||key!=='subjects'&&key!=='point'&&
          !['number','string','boolean'].includes(typeof a[key])))continue;
      const record=Object.fromEntries(Object.keys(a).sort().map(key=>[key,key==='point'?{q:p.q,r:p.r,z:p.z}:a[key]]));
      const serial=JSON.stringify(record);
      if(!equal(JSON.parse(serial),a))continue;
      if(labels.has(label)||keys.has(serial))return [];
      labels.add(label);keys.add(serial);
      const decision='e-'+createHash('sha256').update(JSON.stringify([library.edition,label,serial])).digest('hex');
      result.push({record,plan:{decision,target:label,targets:[],point:record.point}});
    }
    return result;
  }
  const lookup=(s,k)=>Object.fromEntries(current(s,k).map(({record,plan})=>[plan.decision,record]));
  const [h]=bind(library,[id],new Map([[id,{lookup}]]));
  const handler=Object.freeze({...h,bind(s,q,...args){
    if(q.id!==id||q.trigger!==null||q.ready||!current(s,q.actor).some(({plan})=>
      plan.decision===q.decision&&equal(plan.point,q.point)))throw Error('Changed material witness.');
    return h.bind(s,q,...args);
  }});
  return {id,handler,offers:(s,k,rank)=>rank===0?current(s,k).map(o=>o.plan):[]};
}
module.exports=Object.freeze({ids,element});
