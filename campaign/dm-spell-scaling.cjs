'use strict';
// Compute the 2014 parameters of a paid higher slot. A changed spell level
// alone never adds damage, extends an effect or grants a recipient.
const A=require('./spell-access.cjs');
const {isDeepStrictEqual:equal}=require('node:util');
const {distance}=require('./spell-world/geometry.cjs');
const check=b=>{if(!b)throw Error('Unavailable upper spell parameters.')};
const shapes={
  'animate-objects':n=>({weight:10+2*n}),
  'banishment':n=>({targets:1+n}),
  'bigbys-hand':n=>({fist:[4+2*n,8],grasp:[2+2*n,6],addCastingModToGrasp:true}),
  'blight':n=>({damage:[8+n,8]}),
  'cloudkill':n=>({damage:[5+n,8]}),
  'cone-of-cold':n=>({damage:[8+n,8]}),
  'confusion':n=>({radius:10+5*n}),
  'conjure-elemental':n=>({maxCR:5+n}),
  'creation':n=>({edge:5+5*n}),
  'dominate-beast':n=>({seconds:[60,600,3600,28800][n]}),
  'dominate-person':n=>({seconds:[60,600,3600][n]}),
  'flame-strike':(n,boost)=>({fire:[4+(boost==='fire'?n:0),6],radiant:[4+(boost==='radiant'?n:0),6]}),
  'geas':n=>({duration:n===2?[1,'year']:[30,'day']}),
  'ice-storm':n=>({bludgeoning:[2+n,8],cold:[4,6]}),
  'insect-plague':n=>({damage:[4+n,10]}),
  'mass-cure-wounds':n=>({healing:[3+n,8],addCastingMod:true}),
  'modify-memory':n=>({maxAgeDays:[1,7,30][n],eventMinutes:10}),
  'mordenkainens-private-sanctum':n=>({maxEdge:100+100*n}),
  'phantasmal-killer':n=>({damage:[4+n,10]}),
  'planar-binding':n=>({days:[1,10,30][n]}),
  'wall-of-fire':n=>({damage:[5+n,8]}),
  'danse-macabre':n=>({corpses:5+2*n}),
  'enervation':n=>({saved:[2+n,8],failed:[4+n,8],subsequent:[4+n,8]}),
  'infernal-calling':n=>({maxCR:6+n,withMatchingTalisman:7+n}),
  'storm-sphere':n=>({impact:[2+n,6],bolt:[4+n,6]}),
  'summon-greater-demon':n=>({maxCR:5+n}),
  'vitriolic-sphere':n=>({initial:[10+2*n,4],delayed:[5,4]}),
  'wall-of-light':n=>({damage:[4+n,8]}),
  'gravity-sinkhole':n=>({damage:[5+n,10]}),
  'raulothims-psychic-lance':n=>({damage:[7+n,6]}),
  'galders-speedy-courier':()=>({returnTransfer:false}),
  'gate-seal':n=>({duration:n>=2?'until-dispelled':86400})
};
for(const id of ['charm-monster','elemental-bane','temporal-shunt','hold-monster'])
  shapes[id]=n=>({targets:1+n,pairFeet:30});
for(const id of ['conjure-minor-elementals','conjure-woodland-beings'])
  shapes[id]=n=>({multiplier:n===2?2:1,requiresRuling:n===3});
for(const id of ['summon-aberration','summon-celestial','summon-construct','summon-elemental',
  'summon-draconic-spirit','spirit-of-death'])
  shapes[id]=(n,b,rank)=>({statBlockLevel:rank});
Object.freeze(shapes);
function describe(lib,p,grant,boost){
  const row=lib.lookup(grant.id),rank=grant.rank;
  check(p.edition===lib.edition&&row&&row.id===grant.id&&[4,5].includes(row.level)&&
    ['use','slot','ritual'].includes(grant.mode)&&Number.isSafeInteger(rank)&&rank>=row.level&&rank<=7&&
    (grant.mode!=='ritual'||rank===row.level&&row.tags.includes('ritual'))&&
    A.funding(p,row.id).some(g=>equal(g,grant)));
  check((row.id==='flame-strike'&&rank>5)?['fire','radiant'].includes(boost):boost===undefined);
  const higher=Object.hasOwn(shapes,row.id);
  check(row.tags.includes('higher-slot')===higher);
  const values=higher?shapes[row.id](rank-row.level,boost,rank):{};
  return {id:row.id,rank,level:row.level,values};
}
// Only the extra recipient constraint. The shared reader still owns range,
// type, visibility, willingness, current positions and occupancy.
function cluster(spec,ids,units){
  const {targets,pairFeet}=spec.values;
  check(Number.isSafeInteger(targets)&&Array.isArray(ids)&&ids.length&&ids.length<=targets&&
    ids.length===new Set(ids).size);
  const points=ids.map(id=>{
    check(typeof id==='string'&&Object.hasOwn(units,id));
    const p=units[id].position;
    check(p&&[p.q,p.r,p.z??0].every(Number.isSafeInteger));
    return p;
  });
  if(pairFeet)for(const [i,x] of points.entries())for(const y of points.slice(i+1))check(distance(x,y)<=pairFeet);
  return true;
}
module.exports=Object.freeze({describe,cluster});
