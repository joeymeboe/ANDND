'use strict';
// Compare just the compact instant powers to the independent source reader.
// A synthetic grant isolates the price and effect from choice eligibility.
const assert=require('node:assert/strict');
const rules=require('../campaign/mystic10/powers-rules.cjs');
const pools=require('../campaign/mystic10/n109-pools.cjs');
const powers=require('../campaign/character-build/mystic/powers.cjs');

const selected=['energy-beam','mind-thrust','soothing-presence','psionic-blast','corrosive-touch',
  'mend-wounds','frozen-sanctuary','exp-exaltation','exp-restore-memory'];
const tiers=powers.tiers.filter(t=>selected.includes(t.mode??t.power));
assert.equal(tiers.length,selected.length);
const empty={talents:[],disciplines:[]};
let matches=0,denials=0;
for(const level of [1,2,3,4,5]){
  const limit=powers.limits[level-1],max=[4,6,14,17,27][level-1];
  assert.equal(pools.price(level,max,limit).after,max-limit);
  assert.throws(()=>pools.price(level,max,limit+1));
  assert.throws(()=>pools.price(level,max+1,0));
  assert.throws(()=>pools.price(level,limit-1,limit));
  for(const int of level<4?[16]:[16,17,18])for(const tier of tiers){
    const {power:id,mode}=tier;
    const learning=mode?{...empty,disciplines:[id]}:{...empty,talents:[id]};
    const dc=8+(level===5?3:2)+Math.floor((int-10)/2);
    const sheet={level,profile:{scores:{int}},learning,limit,dc};
    for(const cost of [-1,0,1,2,3,4,5,6]){
      const use=()=>rules.power(sheet,id,mode,cost);
      if(!tier.levels[level-1].includes(cost)){
        assert.throws(use);
        // A forged limit cannot unlock a higher-cost row at this level.
        if(cost>limit)assert.throws(()=>rules.power({...sheet,limit:5},id,mode,cost));
        denials++;
        continue;
      }
      const {timing,info,reasons}=powers.preview(sheet,{id,mode,cost});
      const {name,target,effect}=info;
      assert.deepEqual(reasons,[]);
      assert.deepEqual(use(),{timing,info:{name,...(info.dc===undefined?{}:{dc:info.dc}),target,effect}});
      assert.throws(()=>rules.power({...sheet,learning:empty},id,mode,cost));
      matches++;
    }
  }
}
assert.deepEqual([matches,denials],[199,449]);
console.log('Mystic compact prices and effects matched 199 source previews. Refused 449 invalid tiers and 199 unlearned uses.');
