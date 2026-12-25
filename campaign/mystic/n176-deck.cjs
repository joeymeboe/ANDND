'use strict';
// A fresh, independent d20 in the approved Mystic table order. No draw
// filtering, die floor, shuffle bag, cross-class state or paid redraw.
const {fields,check,integer}=require('../rules-expansion/record.cjs');
const {cards}=require('../character-build/mystic/expansion/tables.cjs');
function bind(receipts,actor,g){
  check(Array.isArray(receipts)&&receipts.length<=512&&g.cards.length===20&&
    new Set(g.cards).size===20&&g.cards.every((id,i)=>id===cards[i].id));
  let previous=-1;
  return receipts.map(r=>{
    fields(r,['actor','revision','d20']);
    check(r.actor===actor&&integer(r.revision,previous+1,511)&&integer(r.d20,1,20));
    previous=r.revision;
    return g.cards[r.d20-1];
  });
}
function prepare(s,o,r){
  if(o.kind==='draw'){
    fields(o,['actor','verified','revision','kind','allowed','pay','replacing'],['dice']);
    check((s.held?.id??null)===o.replacing&&['omen','psi'].includes(o.pay));
  }else if(o.kind==='play'&&o.card==='exp-card-coin'&&o.redraw===true){
    fields(o,['actor','verified','revision','kind','allowed','card','redraw'],['dice']);
  }else return false;
  check(r&&r.revision===s.revision&&r.actor===o.actor);
  return true;
}
module.exports={bind,prepare};
