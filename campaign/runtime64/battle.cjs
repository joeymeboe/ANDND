'use strict';
const {Characters:C}=require('../game-runtime.cjs');
const F=require('../combat-feedback.cjs');
const K=C.creator2;

function party(s){
  return Object.entries(s.sheets).map(([id,a])=>{
    const {maxHp,ac}=C.profile(a);
    return {id,name:a.name,hp:a.hp,maxHp,ac};
  });
}


function feedback(rows,log){
  for(const {row,result:r} of F.timeline(rows)){
    const line=row?.line||r?.line||[r.title,r.outcome,r.roll,r.breakdown||r.damage].filter(Boolean).join(' · ');
    if(line)log.push(line);
  }
  return F.read(rows);
}
throw Error('Retired battle binding.');
