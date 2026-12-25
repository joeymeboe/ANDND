'use strict';
// Reader 20 expansion subset. Each eligible use explicitly selects Inert
// before spending. No surge outcome can be selected, skipped or redrawn.
const {check,integer}=require('../rules-expansion/record.cjs');
const unbound=a=>a?.cls==='mystic'&&a.subclass==='unbound';
const luck=(a,n)=>a?.cls==='mystic'&&a.subclass==='clairvoyant'&&a.level===3&&n===1?2:n;
function control(a,cost){
  if(!cost||!unbound(a))return {};
  return integer(a.level,3,5)?{chaos:'inert'}:null;
}
function checkUse(a,cost,choice){
  const required=control(a,cost);
  check(required&&required.chaos===choice);
  return !!required.chaos;
}
function field(E,s,rows,cost,choice){
  const k=s.actor,f=s.fight;
  if(!checkUse(s.sheets[k],cost,choice)||f?.inertChecked)return;
  // N61's check occurs at most once per turn. Inert requires 21 on d20.
  const face=E.die(s);
  if(f)f.inertChecked=true;
  E.effect(rows,'mystic.inert',k,[k],'Chaos Control · Inert. No surge.',{actor:k,face,minimum:21});
}
module.exports={control,checkUse,field,luck};
