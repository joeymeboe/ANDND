'use strict';
const assert=require('node:assert/strict');
const {stage}=require('../campaign/mystic/builder-stage.cjs');
const {care}=require('../campaign/mystic/builder-care.cjs');
const h=stage(),C=h.C,K=C.house43.creator;
const d=K.defaults('mystic');
const a=K.adjust({...d,picks:{...d.picks,'mystic-disciplines':['psionic-restoration']}});
const sheets=K.members(K.party(K.defaults('fighter'),a));
sheets.hero.hp-=6;
sheets.ally.resources.psi=3;
const offer={verified:true,actor:'ally',target:'hero',actionAvailable:true,inReach:true,clear:true,
  quiet:true,healingAllowed:true,id:'care',place:'study',clock:12,serial:3,cost:2,dice:[1,3],
  positions:{hero:{q:0,r:0,z:0},ally:{q:1,r:0,z:0}}};
const act=care(h,sheets,offer),cmd={actor:'ally',serial:3,id:'care'};
assert.deepEqual(act.quote(),{...cmd,target:'hero',paid:2,before:3,after:1});
assert.throws(()=>act.commit(sheets,{...cmd,after:3}));
assert.throws(()=>act.commit({...sheets,hero:{...sheets.hero,hp:1}},cmd));
assert.throws(()=>care(h,sheets,{...offer,inReach:false}));
const receipt=act.commit(sheets,cmd);
assert.equal(receipt.healed,4);assert.equal(receipt.sheets.ally.resources.psi,1);
assert.equal(sheets.ally.resources.psi,3);
assert.deepEqual(act.commit(receipt.sheets,cmd),receipt);
assert.throws(()=>care(h,receipt.sheets,offer));
assert.equal(C.shortRest(receipt.sheets.ally).resources.psi,1);
assert.equal(C.longRest(receipt.sheets.ally).resources.psi,4);
console.log('N17B · native ally healed fighter 4 · 3 to 1 psi · retry preserved, insufficient points and changed subject refused');
