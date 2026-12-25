'use strict';
const {compile}=require('../../mapmaking/v2/unified/index.cjs');
const {pin,verify}=require('../../compiler64/verify.cjs');
const {isDeepStrictEqual:equal}=require('node:util');
const {reverse}=require('../index.cjs');

function check(ok,message){if(!ok)throw Error(message)}

// The standard reader represents each sheet as one room. Refuse edge
// barriers and independent actors it cannot represent. Interaction inlays
// on solid furniture use the unified compiler's adjacent approach.
function bridge(repaired,review){
  const {plan,holds}=repaired;
  check(holds.length===0,'Unresolved geometry');
  reverse(repaired); // Verify the repaired and original plan pins before use.
  check(review.placement.approved && review.questions.length===0,'Unapproved interpretation');
  check(repaired.revision===review.placement.revision&&equal(repaired.labels,review.placement.labels),
    'Stale source labels');
  const pack=structuredClone(verify(review.pack));
  for(const k of ['doors','walls','occupants','sealed'])
    check(!plan[k]?.length,'Unsupported in standard grid: '+k);
  const {ok,geo,report}=compile(plan);
  check(ok&&!report.waived.length,'Unified geometry failed '+report.errors.join(', '));
  function locate([layer,s,w]){
    const f=Object.values(geo.floors).find(f=>f.layer===layer);
    const x=f.fit.extent[1]-1-w;
    const at=[[x,s],[s,f.h-1-x],[f.w-1-x,f.h-1-s],[f.w-1-s,x]][f.rotation/90];
    return {id:f.id,at};
  }
  const entry=locate(geo.entry);
  check(pack.start===entry.id&&pack.areas.length===plan.floors.length,'Entry or floor mismatch');
  for(const a of pack.areas){
    const f=geo.floors[a.id];
    check(f&&a.grid.length===f.h&&a.grid.every(r=>r.length===f.w),'Sheet mismatch '+a.id);
    const rows=Array.from({length:f.h},()=>Array(f.w).fill('#'));
    for(const p of Object.values(geo.places))if(p.floor===a.id)
      for(const c of p.cells){
        const {at:[x,y]}=locate(c.at);
        rows[y][x]='.';
      }
    for(const p of geo.placements)if(p.solid&&p.at[0]===f.layer){
      const {at:[x,y]}=locate(p.at);
      rows[y][x]='#';
    }
    a.grid=rows.map(r=>r.join(''));
    if(a.id===entry.id)a.spawn=entry.at;
  }
  const travel=pack.areas.flatMap(a=>a.grid.flatMap((row,y)=>
    Array.from(row,(c,x)=>c==='.'?[a.id,y,x]:null).filter(Boolean)));
  check(equal(travel.map(String).sort(),repaired.walkable.map(String).sort()),'Walkable cells differ');
  const stairs=Object.values(geo.endpoints);
  const routes=repaired.links.flatMap(l=>[[l.a,l.b,l.requires],...l.oneWay?[]:[[l.b,l.a,l.reverseRequires]]]);
  check(routes.length===stairs.length,'Unmatched routes');
  check(pack.links.length===stairs.length,'Unmatched crossings');
  for(const link of pack.links){
    const choices=stairs.filter(e=>locate(e.at).id===link.from&&locate(e.landing).id===link.to);
    check(choices.length===1,'Missing or ambiguous crossing');
    const labels=review.placement.labels.filter(c=>c.kind==='connection'&&c.from===link.from&&c.to===link.to);
    check(labels.length===1&&equal(labels[0].requires,link.requires),'Unmatched gate');
    const edge=choices[0];
    stairs.splice(stairs.indexOf(edge),1);
    link.at=locate(edge.at).at;
    link.arrival=locate(edge.landing).at;
    const route=[[link.from,link.at[1],link.at[0]],[link.to,link.arrival[1],link.arrival[0]],link.requires];
    check(routes.some(r=>equal(r,route)),'Repaired route or gate differs');
  }
  const interactions=[];
  for(const action of geo.actions){
    const row=[...pack.items,...pack.events,...pack.npcs].find(r=>r.id===action.id);
    check(row&&action.prop&&locate(action.at).id===row.area,'Unsupported interaction '+action.id);
    row.at=locate(action.approach).at;
    interactions.push({id:row.id,area:row.area,prop:action.prop,footprint:locate(action.at).at,marker:row.at});
  }
  pack.revision=pin(pack);
  return {pack:verify(pack),interactions,geometry:report.digest,placement:review.placement.revision};
}
module.exports={bridge};
