'use strict';
const assert=require('node:assert/strict');
const A=require('../campaign/spell-access.cjs');
const C=require('../campaign/game-runtime.cjs').Characters;
const lib=require('./spell-source-join.cjs');
let checked=0;
for(const cls of ['wizard','bard','cleric','druid','barbarian','fighter','warlock','rogue','sorcerer','paladin','ranger','monk']){
  for(const seat of ['hero','ally']){
    const sheet=C.creator2.review(C.creator2.defaults(cls),seat).actor;
    const original=structuredClone(sheet);
    const p=A.fromSheet(lib,C,sheet);
    assert.deepEqual(p,JSON.parse(JSON.stringify(p)));
    assert.equal(p.actor,seat);
    for(const id of [...sheet.prepared,...sheet.cantrips])assert(A.funding(p,id).length);
    if(cls==='wizard'){
      assert.deepEqual(A.funding(p,'identify').map(g=>g.mode),['ritual']);
      assert.deepEqual(A.funding(p,'detect-magic').map(g=>g.mode),['slot','ritual']);
    }
    if(cls==='barbarian')assert.equal(p.grants.length,0);
    assert.deepEqual(sheet,original);
    checked++;
  }
}
const w={level:13,cls:'wizard',actor:'hero',mods:{int:5},learned:['magic-missile','identify','teleport'],
  prepared:['magic-missile','teleport'],rituals:['identify']};
const hero=A.derive(lib,w);
const ally=A.derive(lib,{...w,actor:'ally',mods:{int:3}});
assert.equal(hero.dc,18);assert.equal(ally.dc,16);
assert.deepEqual(A.funding(hero,'magic-missile').map(g=>g.rank),[1,2,3,4,5,6,7]);
assert.deepEqual(A.funding(hero,'teleport').map(g=>g.rank),[7]);
const teleport=A.funding(hero,'teleport')[0];
const after=A.spend(hero,{...teleport,pool:'slot-1'});
assert.equal(after.pools['slot-7'].remaining,0);
assert.equal(after.pools['slot-1'].remaining,4);
assert.equal(ally.pools['slot-7'].remaining,1);
assert.throws(()=>A.spend(after,teleport));
assert.throws(()=>A.derive(lib,{...w,level:12}));
assert.throws(()=>A.derive(lib,{...w,rituals:['teleport']}));
assert.throws(()=>A.derive(lib,{...w,prepared:['disintegrate']}));
assert.equal(A.funding(hero,'fireball').length,0);
const cleric=A.derive(lib,{cls:'cleric',level:1,mods:{wis:2,cha:4},actor:'ally',learned:['cure-wounds'],prepared:['cure-wounds'],
  features:[{id:'gift',spell:'cure-wounds',ability:'cha',rank:1,max:1,reset:'long'}]});
const [ordinary,gift]=A.funding(cleric,'cure-wounds');
assert.equal(ordinary.stat,'wis');assert.equal(gift.stat,'cha');
assert.deepEqual(A.funding(A.spend(cleric,gift),'cure-wounds'),[ordinary]);
const pact=A.derive(lib,{cls:'warlock',actor:'ally',level:13,mods:{cha:4},learned:['hex'],arcanum:{7:'forcecage'}});
assert.deepEqual(A.funding(pact,'hex').map(g=>g.rank),[5]);
assert.deepEqual(A.funding(pact,'forcecage').map(g=>g.pool),['arcanum-7']);
console.log('PASS',checked,'released default sheets, book ritual, independent actors, abilities, high-rank slots and separate grant sources');
const bard=A.derive(lib,{cls:'bard',actor:'hero',level:1,mods:{cha:2},learned:['cure-wounds']});
const other=roundTrip(bard);
function roundTrip(value){return JSON.parse(JSON.stringify(value))}
assert.deepEqual(other,bard);
assert.deepEqual(roundTrip(cleric),cleric);
assert.equal(A.funding(bard,'cure-wounds')[0].attack,4);
const reduced=A.spend(bard,A.funding(bard,'cure-wounds')[0]);
assert.equal(reduced.pools['slot-1'].remaining,1);
assert.equal(cleric.pools['slot-1'].remaining,2);
if(process.argv[2]==='--profiles'){
  const summarize=({actor,cls,ability,pools,grants,dc,proficiency})=>({actor,cls,ability,pools,grants,dc,proficiency});
  const baseline=A.derive(lib,{cls:'fighter',actor:'hero',level:1,mods:{}});
  console.log(JSON.stringify([cleric,reduced,baseline].map(summarize),null,2));
}
