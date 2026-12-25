'use strict';
// Offline review only. These strings describe published requirements. They
// cannot authorize a spell, add a component or establish current ownership.
const assert=require('node:assert/strict');
const {bind,describe}=require('../spell-build/bind.cjs');
const Support=require('../spell-support.cjs');
const names=Object.freeze({'diamond-dust':'Diamond dust',
  'gem-encased-undead-eye':'Undead eye encased in a gem',
  'platinum-plated-dragon-scale':'Platinum-plated dragon scale'});
function review(library,report){
  const rows=[];
  for(const id of new Set(report.rows.map(r=>r.id))){
    const row=library.lookup(id);
    const receipts=report.rows.filter(r=>r.id===id&&!r.stage);
    if(!row.costCp&&!row.consumes){
      assert(receipts.every(r=>!r.material));
      continue;
    }
    assert(receipts.length);
    const {adapter}=describe(row);
    assert(['support','direct'].includes(adapter));
    const rule=adapter==='support'?Support:bind(library,[id])[0];
    const {material:m}=rule.spec(row,{id,rank:row.level}).component;
    assert(m&&Object.hasOwn(names,m.id)&&m.minCopper===row.costCp);
    const label=names[m.id],consumed=!!m.consume;
    assert.equal(consumed,!!row.consumes);
    for(const r of receipts){
      assert(r.material.type===m.id&&r.material.cp>=m.minCopper&&r.consumed===Number(consumed));
      if(consumed)assert.equal(r.material.label,label);
    }
    const minimumGp=m.minCopper/100;
    const requirement=consumed?null:label+' · '+minimumGp+' gp minimum · Kept';
    rows.push({id,type:m.id,label,minimumGp,consumed,quotedRanks:receipts.map(r=>r.rank),
      configured:receipts.every(r=>r.material.label===label),requirement});
  }
  return {task:'N3.5',edition:library.edition,scope:'Only priced or consumed materials in the 63 synthetic careers.',
    items:names,rows};
}
module.exports=Object.freeze({names,review});
