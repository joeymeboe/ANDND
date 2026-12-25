'use strict';
const {compile}=require('../campaign/compiler64/index.cjs');
const {pin}=require('../campaign/compiler64/verify.cjs');
function seal(p){p.revision=pin(p);return p}
function fork(){
  const p=compile(`Adventure harbor | Two ferries
Start pier
Room pier 0,0 | Pier | The ferries wait.
..
Take fare 0,0 | Fare
Inspect north 0,0 | North | Board the north ferry.
Inspect south 1,0 | South | Board the south ferry.
Goal 0,0 | Cast off`);
  p.rules={facts:{route:'none',late:false},events:{tide:{once:true,effects:[{fact:'late',value:true}]}}};
  for(const r of p.events){
    r.requires=['fare'];r.when={fact:'route',eq:'none'};
    r.effects=[{fact:'route',value:r.id},{event:'tide',delay:1}];
  }
  p.objective.requires=['fare'];
  p.objective.when={any:p.events.map(r=>({fact:'route',eq:r.id}))};
  return seal(p);
}
module.exports={fork,seal};
function lock(){
  const p=fork();
  p.events[0].effects=[{fact:'route',value:'trapped'}];
  return seal(p);
}
function battle(lethal=false){
  const p=structuredClone(require('../campaign/compiler64/control.json'));
  if(lethal)Object.assign(p.encounters[0].foe,{hp:5000,ac:40,attack:40,damage:'20d20+99'});
  return seal(p);
}
module.exports={fork,lock,battle,seal};
