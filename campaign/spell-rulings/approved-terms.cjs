'use strict';
// PHB 218, 223. Interpret only these closed adjudications from the current
// private lookup. No text interpretation, callbacks or player-supplied terms.
const {isDeepStrictEqual:eq}=require('node:util');
const {check,subject,valid,stamp}=require('./host.cjs');
const {physical}=require('../spell-levels/2/immovable-object.cjs');
const {key}=require('../spell-world/geometry.cjs');
const C=require('../spell-engine/conditions.cjs');
const n=Number.isSafeInteger;
function approval(s,a,k,clause){
  const t=a.ruling;
  check(t&&valid(t.ref)&&a.actor===s.turn.active&&a.stamp===s.sceneStamp&&
    a.reviewed===true&&eq(a.subjects,[k])&&eq(t,{v:1,ref:t.ref,reviewed:true,actor:a.actor,
      stamp:s.sceneStamp,revision:s.revision,subject:k,rank:a.rank,spell:a.spell,place:a.place,...clause}));
  return t.ref;
}
function curse(s,a,k){
  const {scope,ability}=a.ruling??{};
  check(a.spell==='bestow-curse'&&a.curse==='custom'&&a.ability===undefined&&
    ['checks','saves'].includes(scope)&&['str','dex','con','int','wis','cha'].includes(ability));
  const ref=approval(s,a,k,{scope,ability,noStronger:true});
  return {curse:'custom',scope,ability,ref};
}
function held(s,k,r){
  const obj=physical(s,r.item,r.serial,Number.MAX_SAFE_INTEGER,k);
  check(obj.place===r.place&&!obj.secured&&!obj.attached&&!obj.items?.length&&!obj.destroyed&&
    !s.effects.some(x=>x.target===r.item)&&!s.spellLedger&&!s.spellPath&&!s.pendingContacts);
  return obj;
}
function standing(u,r){
  check(n(r.speed)&&r.speed>0&&r.speed===u.speedFeet&&n(u.remaining)&&
    u.remaining>=Math.floor(r.speed/2)&&valid(r.prone)&&
    u.conditions?.filter(c=>c.kind==='prone').length===1&&
    u.conditions.filter(c=>c.id===r.prone).length===1&&u.conditions.some(c=>eq(c,{id:r.prone,kind:'prone'})));
}
function order(s,a,k,scene){
  if(a.rulings!==undefined){
    const all=a.rulings,ids=a.subjects;
    check(a.ruling===undefined&&ids.length>1&&ids.length<=a.rank&&all&&
      eq(Object.keys(all).sort(),[...ids].sort())&&ids.includes(k)&&
      new Set(ids.map(id=>all[id]?.ref)).size===ids.length&&
      ids.every(id=>all[id]?.word===all[k]?.word&&all[id]?.outcome===all[k]?.outcome));
    // Each independently attested subject is checked by the normal
    // one-recipient proof. Never share an item, posture or approval.
    a={...a,subjects:[k],ruling:all[k]};
  }
  const t=a.ruling,u=subject(s,k);
  check(a.spell==='command'&&a.word==='custom'&&t&&typeof t.word==='string'&&
    /^[a-z]{1,40}$/.test(t.word)&&!['custom','approach','drop','flee','grovel','halt'].includes(t.word)&&
    a.recipients[k].safe===true&&a.recipients[k].audible===true&&
    ['stand','release-one'].includes(t.outcome)&&!u.dead);
  const clause={word:t.word,outcome:t.outcome,endTurn:true,safe:true};
  if(t.outcome==='stand'){
    standing(u,t);
    Object.assign(clause,{speed:t.speed,prone:t.prone});
  }else{
    check(valid(t.item)&&stamp(t.serial)&&scene.known(a.actor,t.item));
    const item=held(s,k,t);
    check(scene.entities.some(x=>x.id===t.item&&x.kind==='object'&&key(x.position)===key(item.position)));
    Object.assign(clause,{item:t.item,serial:t.serial});
  }
  approval(s,a,k,clause);
  return structuredClone(t);
}
function verifyOrder(out,r,e){
  const t=r.ruling,k=r.target,u=subject(out,k);
  check(t&&t.subject===k&&t.actor===r.caster&&t.ref===e.ruling&&t.stamp===out.sceneStamp&&
    u.place===t.place&&e.safe===true&&e.noInterrupts===true&&typeof e.possible==='boolean'&&
    eq(Object.keys(e).sort(),['actor','instance','noInterrupts','possible','reviewed','revision','ruling','safe','stamp','startOfTurn','turn']));
}
function perform(out,r,e){
  verifyOrder(out,r,e);
  check(e.possible);
  const t=r.ruling,k=r.target,u=subject(out,k);
  if(t.outcome==='stand'){
    standing(u,t);
    check(C.traits(out,k).canMove&&C.list(out,k).filter(c=>c.kind==='prone').length===1);
    u.remaining-=Math.floor(t.speed/2);
    u.conditions=u.conditions.filter(c=>c.id!==t.prone);
  }else{
    check(t.outcome==='release-one');
    const item=held(out,k,t);
    for(const list of [u.items,u.held])list.splice(list.indexOf(t.item),1);
    item.heldBy=item.carriedBy=null;
    item.position={...u.position};
  }
  return t.outcome;
}
module.exports={order,verifyOrder,perform,curse};
