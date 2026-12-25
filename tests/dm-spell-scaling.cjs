'use strict';
const assert=require('node:assert/strict');
const {describe,cluster}=require('../campaign/dm-spell-scaling.cjs');
const {earned}=require('./dm-spell-earned.cjs');
const lib=require('./spell-source-join.cjs'),A=require('../campaign/spell-access.cjs');
const origins=require('../evidence/production/spells/1.6/r6/earned.json');
const work=require('../evidence/production/spells/1.8/r5/worklist.json');
const damage=x=>[x.count,x.sides];
const pairs=['temporal-shunt','hold-monster','charm-monster','elemental-bane'];
const variants=['spirit-of-death','summon-celestial','summon-draconic-spirit','summon-construct',
  'summon-elemental','summon-aberration'];
function independent(id,r,v,boost){
 const index=r-4,high=r-5;
 if(pairs.includes(id))return assert.deepEqual(v,{targets:r-lib.lookup(id).level+1,pairFeet:30});
 if(variants.includes(id))return assert.deepEqual(v,{statBlockLevel:r});
 switch(id){
 case 'animate-objects':return assert.equal(v.weight,require('../campaign/spell-levels/5/animate-objects.cjs').capacity(r));
 case 'flame-strike':{
   const a=require('../campaign/spell-levels/5/flame-strike.cjs').spec({rank:r,boost});
   for(const d of a.damage)assert.deepEqual(v[d.type],damage(d));return;
 }
 case 'blight':return assert.deepEqual(v.damage,damage(require('../campaign/spell-levels/4/blight.cjs').spec({rank:r}).damage));
 case 'ice-storm':{
   const a=require('../campaign/spell-levels/4/ice-storm.cjs').spec({rank:r});
   for(const d of a.damage)assert.deepEqual(v[d.type],damage(d));return;
 }
 case 'vitriolic-sphere':{
   const a=require('../campaign/spell-levels/4/vitriolic-sphere.cjs').spec({rank:r});
   assert.deepEqual(v.initial,damage(a.damage));return assert.deepEqual(v.delayed,[5,4]);
 }
 case 'cone-of-cold':return assert.deepEqual(v.damage,damage(require('../campaign/spell-levels/5/cone-of-cold.cjs').spec({rank:r}).damage));
 case 'mass-cure-wounds':return assert.deepEqual(v.healing,damage(require('../campaign/spell-levels/5/mass-cure-wounds.cjs').spec({rank:r}).heal));
 case 'banishment':return assert.equal(v.targets,[1,2,3,4][index]);
 case 'cloudkill':return assert.deepEqual(v.damage,[r,8]);
 case 'confusion':return assert.equal(v.radius,[10,15,20,25][index]);
 case 'conjure-elemental':return assert.equal(v.maxCR,r);
 case 'conjure-minor-elementals':case 'conjure-woodland-beings':
   assert.equal(v.requiresRuling,r===7);return assert.equal(v.multiplier,[1,1,2,1][index]);
 case 'creation':return assert.equal(v.edge,[5,10,15][high]);
 case 'dominate-beast':return assert.equal(v.seconds/60,[1,10,60,480][index]);
 case 'dominate-person':return assert.equal(v.seconds/60,[1,10,60][high]);
 case 'geas':return assert.deepEqual(v.duration,r<7?[30,'day']:[1,'year']);
 case 'insect-plague':return assert.deepEqual(v.damage,[r-1,10]);
 case 'modify-memory':return assert.equal(v.maxAgeDays,[1,7,30][high]);
 case 'mordenkainens-private-sanctum':return assert.equal(v.maxEdge,[100,200,300,400][index]);
 case 'phantasmal-killer':return assert.deepEqual(v.damage,[r,10]);
 case 'planar-binding':return assert.equal(v.days,[1,10,30][high]);
 case 'wall-of-fire':return assert.deepEqual(v.damage,[r+1,8]);
 case 'danse-macabre':return assert.equal(v.corpses,[5,7,9][high]);
 case 'enervation':
   assert.deepEqual(v.saved,[r-3,8]);assert.deepEqual(v.failed,[r-1,8]);return assert.deepEqual(v.subsequent,v.failed);
 case 'infernal-calling':assert.equal(v.maxCR,r+1);return assert.equal(v.withMatchingTalisman,r+2);
 case 'storm-sphere':assert.deepEqual(v.impact,[r-2,6]);return assert.deepEqual(v.bolt,[r,6]);
 case 'summon-greater-demon':return assert.equal(v.maxCR,r+1);
 case 'wall-of-light':return assert.deepEqual(v.damage,[r-1,8]);
 case 'gravity-sinkhole':return assert.deepEqual(v.damage,[r+1,10]);
 case 'raulothims-psychic-lance':return assert.deepEqual(v.damage,[r+3,6]);
 case 'galders-speedy-courier':return assert.equal(v.returnTransfer,false);
 case 'gate-seal':return assert.equal(v.duration,r<6?86400:'until-dispelled');
 case 'bigbys-hand':assert.deepEqual(v.fist,[[4,8],[6,8],[8,8]][high]);
   return assert.deepEqual(v.grasp,[[2,6],[4,6],[6,6]][high]);
 default:assert(!lib.lookup(id).tags.includes('higher-slot'));assert.deepEqual(v,{});
 }
}
function run(){
 const rows=[],ids=work.spells.filter(x=>[4,5].includes(x.level));
 const tally={ids:ids.length,tagged:0,profiles:0,spends:0,variants:0,rituals:0,denied:0};
 const deny=f=>{assert.throws(f);tally.denied++};
 for(const {id,castRanks,level,owner} of ids){
   assert.equal(owner,'6.'+(level+1));
   const slot=lib.lookup(id).tags.includes('higher-slot');tally.tagged+=Number(slot);
   const out={id,owner,level,slot,checks:[]};
   for(const actor of ['hero','ally']){
     const {caster:p,record}=earned(actor,id);
     assert.deepEqual(record,origins.rows.find(x=>x.actor===actor&&x.id===id));
     tally.profiles++;
     const list=A.funding(p,id);
     assert.deepEqual(list.filter(g=>g.mode==='slot').map(g=>g.rank),castRanks);
     for(const grant of list){
       const {rank,mode,pool}=grant;
       const both=id==='flame-strike'&&rank>5;
       const row={actor,mode,rank,values:[]};
       for(const boost of both?['radiant','fire']:[undefined]){
         const spec=describe(lib,p,grant,boost);
         independent(id,rank,spec.values,boost);
         if(spec.values.targets){
           const at=q=>({position:{q,r:0}}),units={a:at(0),b:at(6),c:at(-6)};
           assert(cluster(spec,['a'],units));deny(()=>cluster(spec,['a','a'],units));
           if(spec.values.targets>1)assert(cluster(spec,['a','b'],units));
           if(spec.values.targets>2&&spec.values.pairFeet)deny(()=>cluster(spec,['a','b','c'],units));
         }
         row.values.push(spec.values);tally.variants++;
       }
       const a=A.spend(p,grant);
       if(mode==='slot'){
         assert.equal(a.pools[pool].remaining,p.pools[pool].remaining-1);
         const b=structuredClone(a);b.pools[pool].remaining=0;
         deny(()=>describe(lib,b,grant,both?'fire':undefined));tally.spends++;
       }else{assert(mode==='ritual'&&rank===level&&pool===null);tally.rituals++}
       deny(()=>describe(lib,p,grant,both?undefined:'fire'));
       for(const edit of [{rank:8},{rank:level-1},{provider:'forged'},{pool:'free'}])
         deny(()=>describe(lib,p,{...grant,...edit},both?'fire':undefined));
       out.checks.push(row);
     }
   }
   rows.push(out);
 }
 assert.equal(tally.ids,115);assert.equal(tally.tagged,44);
 return {edition:lib.edition,tally,rows};
}
if(require.main===module)console.log(JSON.stringify(run()));
module.exports={run};
