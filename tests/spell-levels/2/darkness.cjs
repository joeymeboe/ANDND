'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {fixture,follow,commit,denied,p,cold,ray}=require('../3/wall-of-sand.cjs');
const {scene}=require('../../spell-world/authority.cjs');
const h=require('../../../campaign/spell-levels/2/darkness.cjs');
test('Darkness · extinguish low-rank light, cover and move a source, overlapping Daylight dispels',()=>{
  const actor='ally',a={object:'stone',serial:'one',accessible:true,dimOverlap:true,lightReviewed:true};
  const f=fixture(h,actor,2,a,12,1),{s,other}=f;
  const item={kind:'object',place:'room',position:p(6,0),carriedBy:null,heldBy:null,wornBy:null,
    destroyed:false,occupies:false,opaqueCover:false};
  s.units.stone={...item,instance:'one',heldBy:other};denied(f);s.units.stone.heldBy=null;
  s.units.lamp={...item,instance:'two',position:p(9,0)};
  s.effects.push({spell:'continual-flame',caster:other,target:'lamp',instance:12,rank:2,
    object:'two',start:0,until:null,concentration:false});
  const {next}=commit(f);assert.deepEqual(next.effects.map(x=>x.spell),['darkness']);
  const path=[p(2,0),p(3,0),p(4,0)];
  assert(!h.sight(next,'room',path,ray).visible);assert(h.sight(next,'room',path,ray,true).visible);
  const sync=n=>h.reconcile(n,scene(n,actor),follow(n,actor,{kind:'light',place:'room',lightReviewed:true}));
  const hidden=cold(next);hidden.units.stone.opaqueCover=true;
  const covered=sync(hidden);assert(!h.dark(covered,'room',p(6,0)));
  covered.units.stone.opaqueCover=false;covered.units.stone.carriedBy=other;
  const moved=sync(covered);assert(h.dark(moved,'room',p(0,0)));assert(!h.dark(moved,'room',p(6,0)));
  moved.effects.push({spell:'daylight',caster:other,target:'@light/13',place:'room',point:p(8,0),
    instance:13,rank:3,start:100,until:3700,concentration:false});
  assert.deepEqual(sync(moved).effects.map(x=>x.spell),['daylight']);
});
