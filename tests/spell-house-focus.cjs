'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {fixture,play}=require('./spell-house.cjs');
for(const battle of [false,true]){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-focus-'));
  let f;
  try{
    f=fixture(dir,battle);
    let v=f.initial(),n=0;
    const operation=()=>String(++n).padStart(32,'0');
    function pick(label){
      const a=v.actions.find(x=>x.label.startsWith(label));
      assert(a,JSON.stringify(v.actions));
      const q={op:'choose',play,width:320,stamp:v.stamp,choice:a.id,operation:operation()};
      v=f.request(q);
      return q;
    }
    pick('Bless · Both');pick('Confirm');
    if(!battle){
      pick('Control Echo');
      assert(!v.actions.some(a=>a.label.startsWith('End concentration')));
      pick('Detect Magic · Self · Slot');pick('Confirm');
      pick('Control Cora');
    }
    const before=f.snapshot();
    assert.equal(before.effects.filter(e=>e.spell==='bless').length,2);
    pick('End concentration · Bless');
    assert(v.pending&&v.text.includes('all targets'));
    assert.deepEqual(v.actions.map(a=>a.verb),['confirm','cancel']);
    const old={stamp:v.stamp,choice:v.actions[0].id};
    f.reopen();
    assert.deepEqual(f.request({op:'resume',play,width:320}),v);
    pick('Keep Bless');
    assert.deepEqual(f.snapshot(),before);
    pick('End concentration · Bless');
    assert.throws(()=>f.request({op:'choose',play,width:320,...old,operation:operation()}));
    const paid=pick('Confirm · End concentration');
    f.reopen();
    assert.deepEqual(f.request(paid),v);
    assert(!v.pending&&!v.actions.some(a=>a.label.startsWith('End concentration')));
    const after=f.snapshot();
    assert.deepEqual(after.effects,before.effects.filter(e=>e.spell!=='bless'));
    if(!battle)assert(after.effects.some(e=>e.spell==='detect-magic'));
    for(const key of ['clock','turn','casters','fieldHost','roomHost'])assert.deepEqual(after[key],before[key]);
    assert.equal(after.revision,before.revision+1);
    assert.equal(f.count(),0);
  }finally{f?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
console.log('PASS House focus · each seat, both recipients, review, keep, stale choice and retry');
