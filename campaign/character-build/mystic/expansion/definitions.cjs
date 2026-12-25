'use strict';
// Source addresses are the discipline heading and subordinate heading in
// article 390. Use the UA builder's dice, timing, feet and seconds conventions.
const base=require('../ua-powers/definitions.cjs');
const id=name=>'exp-'+name.toLowerCase().replace(/['’]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/-$/,'');
const creature={kind:'creature'}, ally={kind:'ally'}, area={kind:'area'}, nearby={kind:'nearby-creatures'};
const long='long-rest', minute=60, concentration=base.conc(minute);
const hold=(...holds)=>({holds});
const tierLevel=price=>price<=2?1:price===3?3:5;
function power(name,price,timing,target,effect,duration='instant',extra={}){
  const costs=Array.isArray(price)?price:[price];
  const time=typeof duration==='object'?duration:{duration,concentration:false};
  const holds=timing==='unspecified'?['Activation timing absent from article 390.']:[];
  return {id:id(name),name,costs,minLevel:tierLevel(costs[0]),timing,target,effect,
    ...time,...extra,holds:[...holds,...extra.holds||[]]};
}
function over(name,minimumPsi=7){
  return {id:id(name),name,costs:[],minimumPsi,excluded:'above-level-5-limit'};
}
const family=family=>(name,effect,modes)=>({
  id:id(name),name,family,section:'Psionic Disciplines / '+name,
  focus:{id:id(name+' Focus'),timing:'bonus',target:base.self,concentration:false,duration:'focus',
    end:['incapacitated','focus-changed'],effect},modes
});
module.exports={...base,id,creature,ally,area,nearby,long,minute,concentration,hold,family,power,over};
