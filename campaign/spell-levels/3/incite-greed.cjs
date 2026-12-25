// Acquisitions Incorporated p. 76. A priced gem must be physically presented
// to the selected observers. Casting leaves the item with its owner.
'use strict';
const H=require('../../spell-rulings/influence.cjs');
const {subject,choice,check}=require('../../spell-rulings/host.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const id='incite-greed',level=3,feet=30;
function selection(s,q,a){
  const gem=s.casters[q.actor].components.items.find(i=>i.id===a.gem);
  check(a.presented===true&&gem?.owner===q.actor&&gem.type==='gem'&&gem.quantity>0&&gem.copper>=5000);
  return {spec:{kind:'creature',range:feet,sight:false,max:Object.keys(s.units).length}};
}
function presentation(a,components){
  check(components.method==='item'&&components.itemId===a.gem&&!components.consume);
}
function eligible(s,k,a){
  const o=choice(a.observers,k);
  check(o.seesCaster===true&&o.seesGem===true);
  return true;
}
function constraints(s,k){
  const r=H.live(s,id,k);
  if(!r)return null;
  const t=subject(s,k),c=subject(s,r.caster);
  const near=c.place===t.place&&distance(c.position,t.position)<=5;
  return {actions:false,bonus:false,reactions:false,movement:near?'still':'safe-approach',caster:r.caster};
}
function harm(s,e){
  const {out,row}=H.stage(s,id,e);
  subject(s,e.source);
  check(e.kind==='harm'&&typeof e.harmful==='boolean'&&typeof e.companion==='boolean');
  if(e.harmful&&(e.source===row.caster||e.companion))H.remove(out,row);
  return out;
}
module.exports=Object.freeze({id,level,feet,seconds:60,ability:'wis',condition:'charmed',
  components:'VSM',material:{id:'gem',minCopper:5000},selection,presentation,eligible,constraints,harm,
  walk:(s,e)=>H.travel(s,e,id),endTurn:(s,e,draw)=>H.turnEnd(s,e,id,draw)});
