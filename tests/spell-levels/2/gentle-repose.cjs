'use strict';
const assert=require('node:assert/strict');
const {ready,cold,p,suppress,Links}=require('./protection-from-poison.cjs');
const {longCast}=require('./prayer-of-healing.cjs');
const h=require('../../../campaign/spell-levels/2/gentle-repose.cjs');
const f=ready(h,2,'salt'),{s,q,a,other,engine}=f;
q.mode='ritual';s.context='field';
s.casters.hero.components.items.push({id:'library',type:'book',quantity:1,owner:'hero'});
Object.assign(s.units[other],{dead:true,hp:0,diedAt:90,deathId:'death.1',remains:'body',eyeCount:2});
Object.assign(a,{target:other,touch:true,remainsReviewed:true,death:'death.1',at:90,remains:'body',
  coins:[{item:'first',serial:'piece.1'},{item:'second',serial:'piece.2'}]});
for(const [eye,c] of a.coins.entries())s.units[c.item]={kind:'object',instance:c.serial,type:'copper-piece',
  copper:1,place:'room',position:p(1,0),onRemains:other,eye,destroyed:false,occupies:false,
  heldBy:null,wornBy:null,carriedBy:null};
const missing=cold(s);delete missing.units.first;
assert.throws(()=>engine.quote(missing,q));
const n=longCast(f,606);
assert(h.active(n,other));assert.deepEqual(h.intervals(n,other),[]);
const paused=suppress(Links.advance(n,12));
assert(!h.active(paused,other));
const resumed=Links.advance(paused,16);assert(h.active(resumed,other));
const lost=cold(resumed);lost.revision++;lost.units.first.onRemains=null;
assert(!h.active(Links.reconcile(resumed,lost),other));
const end=Links.advance(resumed,864000);
assert.deepEqual(h.intervals(end,other).map(x=>[x.start,x.end]),[[706,718],[724,864706]]);
assert.equal(end.units[other].diedAt,90);
assert(end.units[other].dead&&!h.active(end,other));
end.units[other].deathId='death.2';
assert.deepEqual(h.intervals(end,other),[]);
console.log('Gentle Repose · 606-second Wizard ritual, no slot, eye coins, 10 days less 6 seconds suppressed, original death retained');
