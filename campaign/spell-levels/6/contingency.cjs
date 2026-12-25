// PHB 2014 p. 227. Storage for a completed pair, never a second payment
// route. Registration waits for a compound receipt from the shared engine.
'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const {check,valid,subject,begin,sync}=require('../../spell-rulings/host.cjs');
const id='contingency',level=6;
function figurine(s,actor,item){
  return s.casters[actor].components.items.some(x=>x.id===item&&x.type==='figurine'&&x.quantity>=1&&
    x.owner===actor&&x.represents===actor&&x.copper>=150000&&x.carried===true);
}
function arm(s,e,receipt,library){
  const next=begin(s,e,id,level),caster=e.actor;
  const {linked,condition,item,outer}=receipt;
  check(e.targets[0]===caster&&receipt.authorized===true&&receipt.instance===e.instance&&
    receipt.completedAt===s.clock&&receipt.startedAt>=0&&s.clock-receipt.startedAt===600&&
    receipt.uninterrupted===true&&valid(condition)&&figurine(s,caster,item));
  check(outer.actor===caster&&outer.spell===id&&outer.rank===e.rank&&outer.paid===true&&
    outer.components===true&&outer.figurine===item);
  const row=library.lookup(linked.spell);
  check(row?.id===linked.spell&&row.level<=5&&Number.isSafeInteger(linked.rank)&&
    linked.rank>=row.level&&linked.rank<=5&&row.casting.some(([n,k])=>n===1&&k==='action')&&
    !row.tags.includes('concentration')&&linked.actor===caster&&linked.canCast===true&&
    linked.paid===true&&linked.components===true&&linked.canTargetSelf===true&&linked.target===caster);
  (next.contingencies??={})[caster]={instance:e.instance,item,condition,started:s.clock,until:s.clock+864000,
    spell:linked.spell,rank:linked.rank};
  return next;
}
// The host translates one witnessed occurrence to its approved condition ID.
// Remove first, then run the stored self effect within the same transaction.
function processEvent(s,e,resolve,matched=true){
  sync(s,e);subject(s,e.actor);
  const next=structuredClone(s),a=e.actor,stored=next.contingencies?.[a];
  if(stored?.occurrence)check(require('../../spell-engine/witnessed-trigger.cjs').verified(e));
  check(stored&&stored.started<=s.clock&&e.instance===stored.instance&&valid(e.condition));
  next.revision++;
  if(stored.until<=s.clock||!figurine(s,a,stored.item)){
    delete next.contingencies[a];return next;
  }
  if(!matched||stored.condition!==e.condition)return next;
  delete next.contingencies[a];
  const key={actor:a,target:a,spell:stored.spell,rank:stored.rank,instance:stored.instance};
  const result=resolve(next,Object.freeze(key));
  check(result?.target===a&&result.instance===stored.instance&&result.resolved===true&&
    equal(s.casters,next.casters)&&next.clock===s.clock&&next.revision===s.revision+1);
  return next;
}
module.exports={id,level,arm,processEvent};
