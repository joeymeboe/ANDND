'use strict';
const {grid,p,rail}=require('./geometry.cjs');
const {cold}=require('./knowledge.cjs');
function setup(actor,id,rank){
  const other=actor==='hero'?'ally':'hero';
  const {cells,links}=grid([rail(27)]);
  const site={cells,links,plane:'one',authorized:true,landingComplete:true,landingOrder:cells};
  const unit=q=>({hp:15,willing:true,place:'room',position:p(q,0),items:['pack'],remaining:15,knownPlants:['exit']});
  const s={revision:1,clock:100,sceneStamp:'room',places:{room:site,hall:cold(site)},walls:{},
    units:{[actor]:unit(0),[other]:unit(1),watcher:{...unit(5),willing:false,saves:{wis:0}}},
    effects:[{spell:'bless',target:other,until:140}]};
  const e={revision:1,stamp:'room',actor,spell:id,rank,targets:[],kind:'resolved',instance:'cast-one'};
  return {s,actor,other,e};
}
module.exports={setup,p,cold};
