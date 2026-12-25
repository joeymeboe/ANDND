'use strict';
const assert=require('node:assert/strict');
const {Characters:C}=require('../campaign/game-runtime.cjs');
const K=C.creator2,E=require('../campaign/dm-house-events43.cjs');
const B=require('../campaign/dm-house-battle43.cjs');
const {present}=require('../campaign/session-spell-preview.cjs');
const probes=require('../campaign/engine-batch/overnight-routes.cjs').probes();
assert.deepEqual(probes.elfFireBolt,{board:true,room:true});
assert.deepEqual(probes.highElfLight,{innate:true,field:true});
assert.equal(probes.magicMissile.both.length,2);
assert.match(probes.magicMissile.higherOnly.join(''),/Slot 2/);
const foe={label:'Opponent',hp:60,dex:0,ac:10,attack:0,multi:1,damage:[1,4,0],resist:[],immune:[]};
function ready(draft,seat='hero'){
  const other={...K.defaults('fighter'),name:'Pip'};
  const partyBuild=seat==='hero'?K.party(draft,other):K.party(other,draft);
  const s=E.start({inventory:{entry:'road'}},{play:'b'.repeat(32),seed:248,partyBuild});
  s.actor=seat;
  if(draft.cls==='wizard'||s.sheets[seat].cls==='wizard')for(const level of [2,3]){
    const a=s.sheets[seat];
    s.sheets[seat]=C.growth.apply(a,{level,picks:C.growth.options(a,level).picks});
  }
  s.members[seat].position=[1,0,0];s.members[seat].light={kind:'torch',until:3600};
  const f=s.fight={party:[seat],place:'road',hp:[60]};
  B.create(s,f,foe);f.index=f.order.indexOf(seat);
  return s;
}
function choices(s,id){
  const raw=[];
  B.options(s,foe,(op,key,label)=>{if(key.action===id)raw.push({op,key,label})});
  return present(s,raw);
}
function refused(s,key){
  const old=structuredClone(s);
  assert.throws(()=>B.advance(s,s.fight,foe,key,[]));
  assert.deepEqual(s,old);
}
for(const seat of ['hero','ally']){
  const s=ready(K.defaults('wizard'),seat),a=s.sheets[seat];
  const [weak,strong]=choices(s,'missile');
  assert.deepEqual(weak.key,{action:'missile',key:0});
  assert.match(strong.label,/Slot 2 .*8–20 force/);
  const slots=a.slots.slice();
  a.slots[0]=0;
  refused(s,weak.key);refused(s,{...strong.key,slot:3});
  const dice=s.dice;
  B.advance(s,s.fight,foe,strong.key,[]);
  assert.equal(s.dice-dice,4);
  assert.equal(a.slots[0],0);assert.equal(a.slots[1],slots[1]-1);
  assert(s.fight.used&&s.fight.hp[0]>=40&&s.fight.hp[0]<=52);
  refused(s,strong.key);
  const guard=ready(K.defaults('wizard'),seat),f=guard.fight,actor=guard.sheets[seat];
  f.index=f.order.indexOf('enemies');
  f.reaction={i:0,k:seat,n:0,roll:{hit:true,crit:false,total:C.profile(actor).ac+1},attacks:1,hits:0,loss:0};
  const [prior]=choices(guard,'shield');
  assert.equal(prior.key.slot,undefined);
  actor.slots[0]=0;
  refused(guard,prior.key);
  const [higher]=choices(guard,'shield');
  assert.match(higher.label,/Slot 2 · \+5 AC/);
  const hp=actor.hp;
  B.advance(guard,f,foe,higher.key,[]);
  assert.equal(actor.hp,hp);
  assert.equal(actor.slots[0],0);
  assert.equal(actor.slots[1],slots[1]-1);
}
const elf=K.adjust({...K.defaults('fighter'),origin:'Elf'});
elf.picks['origin-cantrip']=['light'];
elf.picks['gear-mode']=['funds'];elf.picks['gear-buy-1']=['components'];
const s=ready(K.adjust(elf));s.fight=null;s.members.hero.light=null;
const item=s.sheets.hero.inventory.find(i=>i.type==='components');
s.members.hero.spentGrant=item.id;
assert(!E.lights(s,'hero').some(([kind])=>kind==='magic'));
delete s.members.hero.spentGrant;
E.ignite(s,'hero','magic');
assert.equal(s.members.hero.light.kind,'magic');
console.log('PASS eligible innate offers, spent pouch, rank-one compatibility, rank-two missile/Shield costs, both seats and stale rejection.');
