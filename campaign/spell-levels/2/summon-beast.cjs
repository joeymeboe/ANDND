'use strict';
// TCE p. 109, 2014 bestial spirit. The roster owner confirms the chosen
// appearance is native to the form and the scene supports its movement.
const {spirit,member,group}=require('../../spell-rulings/summons.cjs');
const {check}=require('../../spell-rulings/host.cjs');
const id='summon-beast';
const effect=spirit(id,2,109,'bestial-spirit',['air','land','water'],'gilded-acorn',20000,
  (rank,form)=>({
    page:109,type:'beast',size:'small',dex:11,initiative:0,ac:11+rank,
    hp:(form==='air'?20:30)+5*(rank-2),speed:30,climb:form==='land'?30:0,
    fly:form==='air'?60:0,swim:form==='water'?30:0,flyby:form==='air',
    packTactics:form!=='air',waterOnly:form==='water',darkvision:60
  }));
function attacks(s,e){
  const g=group(s,e),b=member(s,g,e.target);
  check(g.spell===id&&b.rank===g.rank&&b.species==='bestial-spirit');
  return {count:b.attacks,attack:b.spellAttack,range:5,type:'piercing',dice:[1,8],flat:4+g.rank,
    packTactics:b.packTactics};
}
module.exports=Object.freeze({...effect,attacks});
