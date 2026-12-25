// Sigil and the Outlands p. 12. A stationary 30-foot cube. This is a
// travel veto only. Absence of a veto never grants permission to travel.
'use strict';
const {check}=require('../../spell-rulings/host.cjs');
const {location,measured}=require('../../spell-world/relocation.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const {inTime}=require('../../spell-engine/conditions.cjs');
const W=require('../../spell-world/wards.cjs');
const id='gate-seal',level=4;
function inside(corner,p){
  return ['q','r','z'].every(axis=>{
    const n=(p[axis]??0)-(corner[axis]??0);
    return n>=0&&n<6;
  });
}
function point(s,{place,position}){
  check(position&&[position.q,position.r,position.z??0].every(Number.isSafeInteger));
  return measured(s,place,position);
}
function sealed(s,endpoint){
  check(Number.isSafeInteger(s.clock));
  const p=point(s,endpoint);
  return Object.values(s.wards??{}).some(row=>row.spell===id&&row.place===endpoint.place&&
    W.live(s,row)&&inside(row.corner,p));
}
function blocks(s,{kind,from,to,portal}){
  check(['walk','teleport','portal','planar'].includes(kind));
  const entry=sealed(s,from),exit=sealed(s,to);
  if(kind==='portal')return (portal!==undefined&&sealed(s,portal))||entry||exit;
  check(portal===undefined);
  if(kind==='planar')return entry||exit;
  const a=location(s,from.place).plane,b=location(s,to.place).plane;
  check(typeof a==='string'&&a.length&&typeof b==='string'&&b.length);
  return a!==b&&(entry||exit);
}
function closures(s,place,corner){
  const hit=p=>inside(corner,point(s,{place,position:p}));
  const closed=[];
  for(const [name,r] of Object.entries(s.portals??{})){
    if(r.open===false||r.place!==place&&r.to?.place!==place)continue;
    check(r.open===true&&r.spell==='teleportation-circle'&&name==='circle-'+r.instance&&
      Number.isSafeInteger(r.instance)&&r.instance>0&&Array.isArray(r.cells)&&r.cells.length&&
      r.cells.some(p=>key(p)===key(r.position))&&r.to?.place);
    const source=r.place===place&&r.cells.map(hit).some(Boolean);
    const destination=r.to.place===place&&hit(r.to.position);
    if(source||destination)closed.push(name);
  }
  // Arcane Gate is a distinct concentration surface. Its owner must
  // authorize closing its paired rings and any loss of concentration.
  for(const r of s.effects){
    if(r.spell==='arcane-gate'&&r.surface?.place===place&&inTime(s,r))
      check(!r.surface.rings.some(ring=>ring.cells.some(hit)));
  }
  return closed;
}
function inspect(s,a,f){
  check(a.surveyed===true&&a.portalsComplete===true&&Number.isSafeInteger(s.clock+W.day));
  const corner=f.aim(a.corner,60,true);
  return {corner,closed:closures(s,f.place,corner)};
}
function apply(s,row,{corner,closed}){
  row.until=row.rank>=6?null:row.start+W.day;
  W.install(s,row,{corner,parts:['seal']});
  for(const name of closed)s.portals[name].open=false;
}
const rule=W.rule({id,level,source:'sato',range:60,minutes:1,seconds:W.day,
  material:{id:'broken-portal-key',consume:true},inspect,apply});
function handler(lookup){
  const h=rule.handler(lookup);
  return Object.freeze({...h,spec(row,grant){
    check(row.consumes===true&&row.tags.includes('higher-slot')&&row.range[0]==='point'&&
      row.range[1]==='feet'&&row.duration.length===1&&
      row.duration[0].join('/')==='timed/hour/24');
    const spec=h.spec(row);
    return grant?.rank>=6?{...spec,seconds:null}:spec;
  }});
}
function dispel(s,e){
  const row=W.get(s,e,id);
  check(e.kind==='dispel'&&e.caster===row.caster&&e.place===row.place&&e.effect==='seal'&&!s.focusSave);
  return W.dispel(s,e,id);
}
function expire(s,e){
  const row=W.get(s,e,id,true);
  check(e.kind==='expire'&&e.caster===row.caster&&e.place===row.place&&!s.focusSave);
  const n=structuredClone(s);delete n.wards[W.ref(row.instance)];n.revision++;
  return n;
}
module.exports=Object.freeze({id,level,handler,spec:row=>handler(()=>({})).spec(row),sealed,blocks,dispel,expire});
