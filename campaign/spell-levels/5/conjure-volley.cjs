'use strict';
// PHB 226. Use one approved nonmagical supply and a single shared damage
// roll. The private survey includes creatures unknown to the caster.
const {instant,named,creature,World,check,dice}=require('../../dm-spell-instant.cjs');
const {valid}=require('../../spell-rulings/host.cjs');
const {save}=require('./circle-of-power.cjs');
const id='conjure-volley',level=5;
const target={kind:'point',range:150,sight:false,area:{shape:'cylinder',size:40,height:20}};
function measure(s,q,scene){
  const o=named(s,q),item=s.supplies?.[q.actor];
  check(o.overhead===true&&o.surveyed===true&&o.ready===true&&valid(o.supply)&&
    item?.owner===q.actor&&item.id===o.supply&&item.approved===true&&item.magical===false&&
    item.kind===o.kind&&['ammunition','thrown'].includes(item.kind)&&
    (item.kind==='thrown'||item.compatible===true)&&['bludgeoning','piercing','slashing'].includes(item.type)&&
    Number.isSafeInteger(item.quantity)&&item.quantity>0);
  const f=World.bind(scene,q.actor,target,[],q.point);
  check(!q.targets.length);
  return {item,ids:f.result.ids,cover:f.result.cover,at:f.result.ids.map(k=>creature(s,k,'dex').position)};
}
function apply(s,c,m,dc,draw,scene){
  const item=s.supplies[c.actor];item.quantity--;
  if(!m.ids.length)return [];
  const packet={type:item.type,...dice(draw,8,8)};
  const events=m.ids.map((k,i)=>({id:k,...save(s,scene,k,
    {key:'dex',dc,cover:m.cover[i],magical:true,half:true,causes:[]},draw)}));
  require('../../spell-engine/attacks.cjs').simultaneous(s,events,packet,scene,draw);
  return events;
}
module.exports=Object.freeze(instant({id,level,target,type:'piercing',components:'VSM',
  material:'volley-supply',measure,subjects:d=>d.ids,apply}));
