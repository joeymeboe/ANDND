'use strict';
const {assert,cold,point:p}=require('../dm-spell-ceremony.cjs');
const {setup}=require('./travel.cjs');
const {cross}=require('../../campaign/spell-levels/5/teleportation-circle.cjs');
const {hash}=require('./knowledge.cjs');
const {s}=setup('hero','teleportation-circle',5);
s.circles={post:{approved:true,permanent:true,place:'hall',position:p(10)}};
s.turnSerial=2;s.turn={active:'hero'};
s.portals={'circle-1':{caster:'hero',spell:'teleportation-circle',open:true,instance:1,
  sequence:'post',to:{place:'hall',position:p(10)},openedTurn:1,place:'room',position:p(2),cells:[p(2)]}};
const e={kind:'entry',actor:'hero',turn:2,revision:2,instance:1,stamp:s.sceneStamp,reviewed:true,edgeReviewed:true,
  contactFree:true,arrivalReviewed:true};
function use(b){
  const n=cold(b);n.units.hero.position=p(2);n.revision++;
  return cross(b,n,e);
}
const allowed=use(s);assert.deepEqual(allowed.units.hero.position,p(10));
const ward={spell:'forbiddance',place:'hall',start:0,until:200,floor:[p(10)],height:30};
assert.throws(()=>use({...s,wards:{one:ward}}));
assert.deepEqual(use({...s,wards:{one:{...ward,until:100}}}).units,allowed.units);
for(const [place,origin] of [['room',p(2)],['hall',p(10)]]){
  const link={place,origin,feet:5,seals:['teleport'],spell:'mordenkainens-private-sanctum',start:0,until:200};
  assert.throws(()=>use({...s,effects:[link]}));
  assert.deepEqual(use({...s,effects:[{...link,suppressed:true}]}).units,allowed.units);
}
console.log(JSON.stringify({allowed:hash(allowed),held:3,resumed:3}));

