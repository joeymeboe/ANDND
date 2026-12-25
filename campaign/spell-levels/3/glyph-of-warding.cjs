'use strict';
// PHB 2014 p. 245. The ward and its tests are private. The host supplies
// an approved anchor and a witnessed event, never an arbitrary predicate.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,subject,valid}=require('../../spell-rulings/host.cjs');
const {has}=require('../../spell-world/surfaces.cjs');
const {location}=require('../../spell-world/relocation.cjs');
const {graph,distance,key}=require('../../spell-world/geometry.cjs');
const {traits}=require('../../spell-engine/conditions.cjs');
const {hit}=require('../../spell-rulings/bursts.cjs');
const W=require('../../spell-world/wards.cjs');
const {inscription,investigate}=require('../../spell-rulings/inscription.cjs');
const energy=['acid','cold','fire','lightning','thunder'];
const {id,level,spec,handler}=inscription({id:'glyph-of-warding',source:'phb',cost:20000,
  matches:row=>equal(row.damageTypes,energy),inspect(a){
    check(a.mode==='runes'&&energy.includes(a.energy));
    return {type:a.energy};
  }});
function target(s,e){
  const row=W.get(s,e,id);
  check(row.anchor===e.anchor&&row.place===e.place&&key(row.center)===key(e.at)&&!s.focusSave);
  return row;
}
// Call for every displacement of the marked support, including the first
// step beyond ten feet. Returning an object cannot reconstitute a ward.
function carry(s,e){
  const row=target(s,e),n=structuredClone(s),ref=W.ref(e.instance);
  check(e.kind==='carry'&&e.continuous===true&&valid(e.toPlace));
  // Unrelated map coordinates have no common metric.
  check(e.toPlace===row.place);
  const at=graph(location(s,row.place)).position(e.to);
  if(distance(row.origin,at)>10)delete n.wards[ref];
  else n.wards[ref].center=structuredClone(at);
  n.revision++;return n;
}
function search(s,e,draw){
  return investigate(s,e,draw,target(s,e),'observed');
}
function view(s,observer,place){
  return Object.values(s.wards??{}).filter(row=>row.spell===id&&row.place===place&&
    row.observed.includes(observer)&&s.units[observer]?.place===place&&W.live(s,row)).map(()=>({found:true}));
}
function trigger(s,e,scene,draw){
  const row=target(s,e),u=subject(s,e.actor);
  check(e.kind==='trigger'&&e.trigger===row.trigger&&e.rule===row.rule&&e.witnessed===true&&
    typeof e.matches==='boolean'&&typeof e.exempt==='boolean'&&u.place===row.place&&!u.dead&&u.kind!=='object'&&
    scene.id===row.place&&scene.revision===s.revision);
  if(!e.matches||e.exempt||e.trigger==='read'&&traits(s,e.actor).canRead===false)return s;
  check(e.complete===true);
  const site=require('../../spell-world/space.cjs').restricted(s,row.place),map=graph(site),cells=map.burst(row.center,20);
  const ids=[];
  for(const [k,v] of Object.entries(s.units)){
    if(v.place!==row.place||v.kind==='object'||v.dead)continue;
    check((v.width??1)===1);
    const point=map.position(v.position);
    if(!has(cells,point))continue;
    // The host reviews cover along the actual spreading route. Visibility
    // along the direct ray is not a requirement for explosive runes.
    const cover=e.cover?.[k];
    check([0,2,5].includes(cover)&&Number.isSafeInteger(v.saves?.dex)&&
      Number.isSafeInteger(v.hp)&&Number.isSafeInteger(v.maxHp)&&v.hp>=0&&v.hp<=v.maxHp);
    ids.push({id:k,cover});
  }
  const n=structuredClone(s),rolls=[];
  const die=sides=>{
    const value=draw(sides,rolls.length);check(Number.isInteger(value)&&value>0&&value<=sides);
    rolls.push({sides,value});return value;
  };
  delete n.wards[W.ref(e.instance)];
  const events=hit(n,{instance:e.instance},ids,'dex',row.type,row.rank+2,8,row.dc,die,scene);
  n.lastGlyph={instance:e.instance,events,rolls};n.revision++;
  return require('../../spell-engine/links.cjs').reconcile(s,n);
}
module.exports=Object.freeze({id,level,spec,handler,carry,search,view,trigger});
