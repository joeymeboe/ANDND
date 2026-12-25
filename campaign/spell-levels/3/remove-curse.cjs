'use strict';
// PHB 2014 p. 271. A normal target loses all independently removable
// curses. On a cursed magic item only the attunement bond ends.
const {ward}=require('./nondetection.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const {check,subject,valid}=require('../../spell-rulings/host.cjs');
const id='remove-curse';
function inspect({s,target,u,o}){
  check(['creature','object'].includes(o.kind)&&o.standard===true);
  const sheet=(u.conditions??[]).filter(c=>c.kind==='curse');
  const links=s.effects.filter(e=>e.target===target&&e.condition==='curse'&&Conditions.inTime(s,e));
  if(o.kind==='object'){
    check(typeof u.cursedMagicItem==='boolean');
    if(u.cursedMagicItem){
      // Registered spell inventory has its own attunement and grant owner.
      check(o.attunementVerified===true&&!s.spellItems?.some(i=>i.instance===target)&&
        !links.length&&sheet.every(c=>c.intrinsic===true));
      const owner=u.attunedTo;
      check(owner===null||valid(owner));
      const bonded=Object.keys(s.units).filter(k=>s.units[k].attuned?.includes(target));
      check(owner===null?!bonded.length:bonded.length===1&&bonded[0]===owner&&
        subject(s,owner).attuned.filter(k=>k===target).length===1);
      return {item:true,owner,sheet};
    }
  }
  const ids=[];
  for(const curse of [...sheet,...links]){
    const key=links.includes(curse)?curse.conditionId:curse.id;
    check(curse.reversible===true&&!curse.suppressed&&!curse.intrinsic&&!curse.item&&
      valid(key)&&Conditions.unique(s,target,key));
    ids.push(key);
  }
  for(const link of links)check(link.spell==='bestow-curse'&&
    !s.effects.some(e=>e!==link&&e.caster===link.caster&&e.instance===link.instance));
  return {item:false,ids,sheet,links};
}
function apply(next,{target},facts){
  if(!facts.item){
    for(const key of facts.ids)Conditions.remove(next,target,key);
  }else if(facts.owner){
    const bearer=subject(next,facts.owner);
    bearer.attuned=bearer.attuned.filter(k=>k!==target);
    subject(next,target).attunedTo=null;
  }
}
const handler=lookup=>ward({id,range:5,inspect,apply},lookup);
module.exports=Object.freeze({id,handler});
