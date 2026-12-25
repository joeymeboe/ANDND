'use strict';
const {run,assert,cast,ask,O,K,cold}=require('../../dm-spell-oracle.cjs');
run(require('../../../campaign/spell-levels/5/legend-lore.cjs'),fixture=>{
  const f=fixture(),{s,q,actor,engine}=f;
  s.localChoice.legendary=false;
  const out=cast(f),items=out.casters[actor].components.items;
  assert.deepEqual(K.view(out,actor).memories,[]);
  assert.equal(items.find(i=>i.type==='incense')?.quantity??0,0);
  assert.equal(items.find(i=>i.type==='ivory-strip').quantity,4);
  const book=s.casters[actor].components.items;
  for(const [item,key] of [[book.at(-1),'quantity'],[book.at(-1),'copper'],[book.at(-2),'copper']]){
    item[key]--;assert.throws(()=>engine.quote(s,q));item[key]++;
  }
  assert.throws(()=>engine.quote(s,{...q,mode:'ritual'}));
  s.witnesses={[actor]:['Earlier clue']};assert.throws(()=>engine.quote(s,q));
});
