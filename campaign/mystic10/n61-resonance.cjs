'use strict';
// Campaign member state survives room changes. Only native spending and a
// resolved unarmed hit can change it. Nothing is read from a client command.
const {check,integer}=require('../rules-expansion/record.cjs');
const ascetic=a=>a.cls==='mystic'&&a.subclass==='ascetic'&&integer(a.level,1,5);
const enabled=a=>ascetic(a)&&a.level>=3;
const die=a=>a.level===5?8:6;
const monk=new Set(['club','dagger','handaxe','javelin','light-hammer','mace','quarterstaff','sickle','spear','shortsword']);
function weapon(a,u,w,m){
  if(!ascetic(a)||a.kit!=='unarmored'||u.shield||w.kind!=='melee'||w.heavy||w.twoHanded||
     !u.mystic.features.includes('exp-psionic-fists')||w.id!=='unarmed'&&!monk.has(w.id))return null;
  const str=Math.floor((a.scores.str-m.strain-10)/2),dex=u.mods.dex;
  const damage=Math.max(str,dex);
  return {...w,ability:dex>=str?'dex':'str',bonus:damage+(w.proficient?u.proficiency:0),
    damage,die:Math.max(die(a),w.die),dice:1};
}
function current(a,m){
  if(!enabled(a))return 0;
  check(integer(m.resonance??0,0,7));return m.resonance??0;
}
function spend(a,m,n){
  if(!enabled(a)||!n)return;
  check(integer(n,1,5));
  m.resonance=Math.min(7,current(a,m)+n);
}
function consume(s,k,aid,u){
  const a=s.sheets[k],m=s.members[k],stacks=current(a,m);
  if(!stacks)return null;
  delete m.resonance;
  const hp=()=>s.aid?aid.read(s,k).hp:a.hp;
  const before=hp();
  if(s.aid)aid.heal(s,k,stacks);
  else a.hp=Math.min(u.maxHp-m.drain,a.hp+stacks);
  return {stacks,healed:hp()-before};
}
module.exports={weapon,current,spend,consume,die};
