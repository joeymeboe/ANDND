'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {fixture,digest}=require('../spell-joined.cjs');
const {createHash}=require('node:crypto');
const hash=f=>createHash('sha256').update(fs.readFileSync(require.resolve(f))).digest('hex');
function run(seat,hidden){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-visible-'));
  let f;
  try{
    f=fixture(dir,seat,hidden);
    f.tap('Bless');f.tap('Confirm');f.tap('End turn');
    const offer=f.view();
    assert.equal(offer.actor,f.wizard);
    assert.equal(offer.actions.length,1);assert.match(offer.actions[0].label,/^Fire Bolt · Guardian · Cantrip$/);
    f.tap('Fire Bolt');const review=f.view();
    assert(review.pending);assert.equal(review.actor,f.wizard);
    assert.deepEqual(review.actions.map(a=>a.verb),['confirm','cancel']);
    assert.equal(review.actions[0].label,'Confirm · '+offer.actions[0].label);
    assert.notEqual(review.stamp,offer.stamp);
    assert.throws(()=>f.choose(offer.stamp,offer.actions[0].id));
    f.resume();assert.deepEqual(f.view(),review);
    f.tap('Cancel');const returned=f.view();
    assert.deepEqual(returned.actions.map(a=>a.label),[offer.actions[0].label]);
    assert(!returned.pending);assert.deepEqual(f.rolls,[]);
    assert.equal(f.state().casters[seat].pools['slot-1'].remaining,1);
    assert.equal(f.state().turn.actions,1);
    return [offer,review,returned];
  }finally{f?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
const checks=[];
for(const seat of ['hero','ally']){
  const a=run(seat,false),b=run(seat,true);
  assert.equal(JSON.stringify(a),JSON.stringify(b));
  checks.push({seat,offer:a[0].actions[0].label,clear:a.map(digest),concealed:b.map(digest)});
}
console.log(JSON.stringify({fixture:hash('../spell-joined.cjs'),session:hash('../../campaign/spell-session.cjs'),checks}));
