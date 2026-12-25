'use strict';
// AitFR-AVT p. 9. Both inscriptions must be within actual measured
// reach when created. The local adapter assumes one common distance map.
const {inscription,investigate}=require('../../spell-rulings/inscription.cjs');
const {check,valid,subject}=require('../../spell-rulings/host.cjs');
const {remember}=require('../../spell-rulings/knowledge.cjs');
const {traits}=require('../../spell-engine/conditions.cjs');
const {graph,key,distance}=require('../../spell-world/geometry.cjs');
const {location}=require('../../spell-world/relocation.cjs');
const W=require('../../spell-world/wards.cjs');
const mile=5280;
const rule=inscription({id:'linked-glyphs',source:'aitfr-avt',cost:30000,
  matches:row=>row.tags.includes('requires-discovery')&&row.tags.includes('restricted'),
  inspect(a,f){
    check(a.mode==='alarm'&&a.discovered===true&&a.effectTouch===true&&
      valid(a.effectAnchor)&&a.effectAnchor!==a.anchor);
    const effect=f.aim(a.effectPoint);
    check(key(effect)!==key(a.point)&&distance(effect,a.point)<=100*mile);
    return {effectAnchor:a.effectAnchor,effect,noticed:[]};
  }});
function target(s,e){
  const row=W.get(s,e,rule.id),detect=e.side==='detection';
  check(!s.focusSave&&(detect||e.side==='effect')&&row.place===e.place&&
    e.anchor===(detect?row.anchor:row.effectAnchor)&&key(e.at)===key(detect?row.center:row.effect));
  return row;
}
function search(s,e,draw){
  return investigate(s,e,draw,target(s,e),e.side==='detection'?'observed':'noticed');
}
function view(s,observer,place){
  const found=[];
  for(const row of Object.values(s.wards??{})){
    if(row.spell!==rule.id||row.place!==place||s.units[observer]?.place!==place||!W.live(s,row))continue;
    for(const side of ['observed','noticed'])if(row[side].includes(observer))found.push({found:true});
  }
  return found;
}
function carry(s,e){
  const row=target(s,e),n=structuredClone(s),ref=W.ref(e.instance);
  check(e.kind==='carry'&&e.continuous===true&&e.toPlace===row.place);
  const point=graph(location(s,row.place)).position(e.to);
  const r=n.wards[ref];
  r[e.side==='detection'?'center':'effect']=structuredClone(point);
  if(distance(r.origin,r.center)>10||distance(r.center,r.effect)>100*mile)delete n.wards[ref];
  n.revision++;return n;
}
function trigger(s,e){
  const row=target(s,e),u=subject(s,e.actor);
  check(e.side==='detection'&&e.kind==='trigger'&&e.trigger===row.trigger&&e.rule===row.rule&&
    e.witnessed===true&&typeof e.matches==='boolean'&&typeof e.exempt==='boolean'&&
    u.place===row.place&&!u.dead&&u.kind!=='object'&&distance(row.center,row.effect)<=100*mile);
  if(!e.matches||e.exempt||e.trigger==='read'&&traits(s,e.actor).canRead===false)return s;
  const caster=subject(s,row.caster);
  check(caster.place===row.place);
  const map=graph(location(s,row.place));
  const heard=!caster.dead&&distance(map.position(caster.position),map.position(row.effect))<=mile;
  const n=structuredClone(s);delete n.wards[W.ref(e.instance)];
  if(heard){
    // Sleep with a separate magical or condition source needs its own
    // cleanup. Never replace unconsciousness with a generic wake-up.
    check(typeof caster.sleeping==='boolean'&&!(caster.conditions??[]).some(c=>c.kind==='unconscious')&&
      !s.effects.some(r=>r.target===row.caster&&r.spell==='catnap'&&!r.suppressed&&r.until>s.clock));
    n.units[row.caster].sleeping=false;
    remember(n,row.caster,'You sense your alarm.');
  }
  n.revision++;return n;
}
module.exports=Object.freeze({...rule,search,view,carry,trigger});
