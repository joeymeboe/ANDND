'use strict';
// Only the site's own reader can validate its entry check or substitute
// a terrain cost. Bind a single leg to the transient measured graph. No
// permission field in a saved state, point or player command is consulted.
const {key}=require('./geometry.cjs');
const check=ok=>{if(!ok)throw Error('Unresolved site movement.')};
const edge=Symbol('reviewed site edge');
function reader(id){
  if(id==='temple-of-the-gods')return require('../spell-levels/7/temple-of-the-gods.cjs');
  if(id==='mirage-arcane')return require('../spell-levels/7/mirage-arcane.cjs');
}
function at(s,place,from,to){
  let selected;
  for(const row of Object.values(s.wards??{})){
    if(row.place!==place)continue;
    const rule=reader(row.spell);
    if(!rule||!require('./wards.cjs').live(s,row)||!rule.covers(row,from)&&!rule.covers(row,to))continue;
    check(!selected);selected=row;
  }
  return selected;
}
function admit(s,g,e,row){
  const u=s.units[e.actor];
  check(e.kind==='walk'&&e.instance===row.instance&&e.caster===row.caster&&
    at(s,u.place,u.position,e.to)===row);
  g[edge]={actor:e.actor,revision:s.revision,instance:row.instance,place:u.place,
    stamp:s.sceneStamp,turn:s.turnNo,from:key(u.position),to:key(e.to)};
}
function allowed(s,g,actor,kind,from,to){
  const place=s.units[actor].place,row=at(s,place,from,to),a=g[edge];
  if(!row&&!a)return;
  check(kind==='walk'&&row&&a&&a.actor===actor&&a.revision===s.revision&&a.instance===row.instance&&
    a.stamp===s.sceneStamp&&a.turn===s.turnNo&&a.place===place&&a.from===key(from)&&a.to===key(to));
}
function leg(s,e,draw,row){
  check(e.kind==='walk'&&(e.instance===undefined||e.instance===row.instance)&&
    (e.caster===undefined||e.caster===row.caster));
  const result=reader(row.spell).step(s,{...e,instance:row.instance,caster:row.caster},draw);
  return row.spell==='mirage-arcane'?{world:result,events:[]}:result;
}
function reconcile(s){
  return Object.values(s.wards??{}).some(r=>r.spell==='mirage-arcane')?
    reader('mirage-arcane').reconcile(s):s;
}
module.exports={at,admit,allowed,leg,reconcile};
