'use strict';
// AI 76. The royalty has a separate owner. No fee is inferred from the
// spell rank or charged to the component pouch. The thrown coin survives.
const {action}=require('../5/destructive-wave.cjs');
const {check,subject,stamp}=require('../../spell-rulings/host.cjs');
const {named,World,Conditions}=require('../../dm-spell-instant.cjs');
const {measured}=require('../4/aura-of-life.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const Circle=require('../5/circle-of-power.cjs');
const id='jims-glowing-coin',level=2;
function spec(row){
  check(row.id===id&&row.level===level&&row.components.join('')==='SMR'&&row.source==='ai'&&
    row.range.join('/')==='point/feet/60'&&row.duration[0].join('/')==='timed/minute/1'&&
    row.casting[0].join('/')==='1/action'&&row.saves.join('/')==='wisdom'&&
    !row.tags.includes('concentration')&&!row.costCp&&!row.consumes);
  const coin={id:'coin',quantity:1,minCopper:0,consume:false};
  return {local:true,target:{kind:'local'},focus:false,seconds:60,
    component:{verbal:false,somatic:true,material:{alternatives:[[coin]]}}};
}
function measure(s,q,scene){
  const a=named(s,q),{place,royalty,coin}=a;
  check(a.landingReviewed===true&&scene.id===place&&subject(s,q.actor).place===place&&
    measured(s,scene,q.actor).kind==='creature'&&stamp(coin)&&royalty?.reviewed===true&&
    royalty.settled===true&&stamp(royalty.receipt)&&Number.isSafeInteger(royalty.copper)&&royalty.copper>0&&
    !s.effects.some(r=>r.spell===id&&r.anchor&&Conditions.inTime(s,r)&&
      (r.caster===q.actor&&r.coin===coin||r.receipt===royalty.receipt)));
  const {point:center,positions}=World.bind(scene,q.actor,{kind:'point',range:60,sight:false},[],a.center);
  if(q.targets.length){
    check(!Conditions.traits(s,q.actor).blinded);
    World.bind(scene,q.actor,{kind:'creature',range:90,sight:true,max:scene.entities.length},q.targets);
  }
  const targets=q.targets.map(k=>{
    const u=subject(s,k),p=measured(s,scene,k).position;
    check(u.place===place&&!u.dead&&u.kind!=='object'&&Number.isSafeInteger(u.saves?.wis)&&
      distance(center,p)<=30&&scene.ray(center,p,k)?.clear===true);
    return {id:k,position:p,wis:u.saves.wis};
  });
  return {place,center,positions,coin,targets,receipt:royalty.receipt,copper:royalty.copper};
}
function apply(s,c,result,draw,link,scene){
  const {place,center,coin,targets,receipt,copper}=result.detail;
  Object.assign(link,{anchor:true,place,center,coin,receipt,copper});
  const view={...scene,revision:s.revision};
  const events=targets.map(({id})=>({id,...Circle.save(s,view,id,
    {key:'wis',dc:result.dc,cover:0,magical:true,half:false,causes:[]},draw)}));
  for(const e of events)if(!e.save.passes)s.effects.push({spell:id,instance:c.instance,rank:c.rank,
    caster:c.actor,target:e.id,concentration:false,start:link.start,until:link.until,distracted:true});
  return events;
}
// SMR needs the shared duration and completion checks, with a physical
// bundle instead of the priced-item reader's ordinary material rule.
const cast=action({id,level,seconds:60,measure,apply});
function bind(s,q,scene,components,grant,debit){
  const bound=cast.bind(s,q,scene,components,grant,debit),items=components.items;
  check(components.method==='bundle'&&items.length===1&&items[0].type==='coin'&&
    items[0].itemId===bound.result.detail.coin&&items[0].quantityBefore===1&&items[0].spent===0);
  return bound;
}
function disadvantage(s,k,kind){
  return ['perception','initiative'].includes(kind)&&s.effects.some(r=>r.spell===id&&r.target===k&&
    r.distracted&&!r.suppressed&&Conditions.inTime(s,r));
}
function light(s,instance){
  const r=s.effects.find(t=>t.spell===id&&t.anchor&&t.instance===instance&&!t.suppressed&&Conditions.inTime(s,t));
  return r?{place:r.place,center:{...r.center},brightFeet:20,dimAdditionalFeet:20}:null;
}
module.exports=Object.freeze({id,level,kind:'local-effect',spec,bind,finish:cast.finish,disadvantage,light});
