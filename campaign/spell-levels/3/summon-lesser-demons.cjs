// XGE p. 167. Review placements for all three possible outcomes before any
// draw. A marked vial is reserved through the effect, spent only at its end.
'use strict';
const {check,choice}=require('../../spell-rulings/host.cjs');
const {build,group,member}=require('../../spell-rulings/summons.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const material='fresh-humanoid-blood';
function blood(s,k,id){
  const row=s.casters[k].components.items.find(x=>x.id===id),proof=choice(s.bloodProof,id);
  check(proof.reviewed===true&&proof.humanoid===true&&Number.isSafeInteger(proof.time)&&
    proof.time<=s.clock&&proof.time>=s.clock-86400&&row?.type===material&&row.owner===k&&row.quantity===1&&
    !Object.values(s.summons??{}).some(x=>x.caster===k&&x.circle?.item===id));
  return row;
}
// Additional restriction on a host-approved action. Being outside the
// circle is never independent permission to hit or see a target.
function permits(s,e){
  const g=group(s,e);
  check(g.spell==='summon-lesser-demons'&&typeof e.allowed==='boolean');
  member(s,g,e.demon);
  if(!e.allowed||!g.circle)return e.allowed;
  if(e.kind==='circle')return false;
  const v=choice(s.units,e.subject);
  check(e.kind==='target'&&v.place===g.place&&(v.width??1)===1);
  return key(v.position)!==key(g.circle.at);
}
module.exports=build({id:'summon-lesser-demons',source:'xge',page:167,level:3,feet:60,demons:true,material,
  branches({outcomes,rank}){
    check(Array.isArray(outcomes)&&outcomes.length===3);
    return [2,4,8].map((v,i)=>({count:rank>=6?v*2:v,max:2/v,type:'fiend',
      profile:outcomes[i].profile,positions:outcomes[i].positions}));
  },
  extra(s,o){
    check(typeof o.contain==='boolean');
    if(!o.contain)return {};
    const u=s.units[o.actor],item=blood(s,o.actor,o.vial);
    check(!item.held&&s.casters[o.actor].components.freeHands>0&&(u.width??1)===1&&
      o.ground===true&&o.outcomes.every(b=>b.positions.every(p=>key(p)!==key(u.position))));
    return {circle:{item:o.vial,at:u.position}};
  },
  items(s,q,extra,x){
    if(x.method==='item'){
      blood(s,q.actor,x.itemId);check(!extra.circle||x.itemId===extra.circle.item);
    }else check(['pouch','focus'].includes(x.method));
  }},{permits});
