'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {fixture,follow,commit,denied,p,cold}=require('../3/wall-of-sand.cjs');
const {scene}=require('../../spell-world/authority.cjs');
const h=require('../../../campaign/spell-levels/2/skywrite.cjs');
for(const [actor,words] of [['hero','Rain at dusk'],['ally','Meet at noon']])
test('Skywrite · '+actor+' approved message, sight, literacy, no substitution, permanent dispersal in wind',()=>{
  const a={skyReviewed:true,skyPoint:p(6,0),visibleSky:true,strongWind:false,message:'rain'};
  const f=fixture(h,actor,2,a,8,1),{s,other}=f;
  s.units[other].reads=['common'];
  s.skyMessages={rain:{author:actor,reviewed:true,language:'common',words:'A B C D E F G H I J K'}};
  denied(f);s.skyMessages.rain.words=words;
  const {next}=commit(f),read=n=>h.read(n,follow(n,other,{canSee:true,permitted:true,strongWind:false}),scene(n,other));
  assert.equal(read(next),words);assert(!JSON.stringify(next.effects).includes(words));
  const absent=cold(next);absent.units[other].reads=[];assert.equal(read(absent),null);
  const changed=cold(next);changed.skyMessages.rain.words='Sunshine';assert.throws(()=>read(changed));
  const wind=follow(next,actor,{kind:'wind',place:'room',strongWind:true});
  for(const patch of [{place:'elsewhere'},{strongWind:false},{reviewed:false}])
    assert.throws(()=>h.disperse(next,{...wind,...patch}));
  const gone=h.disperse(next,wind);assert.equal(read(gone),null);assert.throws(()=>h.disperse(gone,wind));
  assert.deepEqual(gone,h.disperse(cold(next),wind));
});
