'use strict';
const {model,begin}=require('../../playtesting70/model.cjs');

// The reader normally walks automatically. Explicit walks are separate turns,
// useful for checking the approach, and can change timed consequences.
function route(pack,{order,seed=1,party='standard',walk=false,combatLimit=64}){
  if(!Array.isArray(order)||!order.every(id=>typeof id==='string')||typeof walk!=='boolean'||
     !Number.isSafeInteger(combatLimit)||combatLimit<0)throw Error('invalid route');
  const m=model(pack);
  let s=begin(m,seed,party);
  const ids=[];
  function play(id){
    s=m.reader.act(s,id);
    ids.push(id);
  }
  for(const [i,id] of order.entries()){
    const offered=()=>m.reader.view(s).actions.find(a=>a.id===id);
    const action=offered();
    if(!action)throw Error('unavailable route step '+i);
    if(walk&&action.kind!=='walk'&&action.path?.length>1){
      play('walk:'+action.path.at(-1).join(':'));
      if(!offered())throw Error('unavailable after walking at step '+i);
    }
    play(id);
    for(let n=0;s.mode==='combat';n++){
      if(n>=combatLimit)throw Error('combat budget exhausted at step '+i);
      const menu=m.reader.view(s).actions;
      const move=menu.find(a=>a.kind==='attack')||
        menu.find(a=>/^(missile|bolt|blast|bow):/.test(a.id))||menu.find(a=>a.id==='end');
      if(!move)throw Error('combat needs explicit commands at step '+i);
      play(move.id);
    }
    if(s.mode==='defeat')throw Error('defeat at step '+i);
  }
  return {seed,party,ids};
}
module.exports={route};
