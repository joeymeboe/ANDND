'use strict';
// Public synthetic characters. The permission stub authorizes no real room.
const assert=require('node:assert/strict');
const {Characters:C}=require('../campaign/game-runtime.cjs'),K=C.creator2;
const E=require('../campaign/dm-house-events43.cjs');
const aid=require('../campaign/session-aid43.cjs');
const powers=require('../campaign/session-powers43.cjs').create(E);
const rest=require('../campaign/session-rest43.cjs').forTests(E,s=>s.members.hero.place==='fixture');
function choices(reader,s){
  const out=[];
  reader.options(s,(op,key,label,verb)=>out.push({op,key,label,verb}));
  return out;
}
function act(reader,s,id,target,kind){
  const c=choices(reader,s).find(o=>o.key.id===id&&o.key.target===target&&o.key.kind===kind);
  assert(c,id);
  const rows=[];
  reader.perform(s,c,rows);
  return rows;
}
function scene(partner=K.defaults('fighter')){
  const partyBuild=K.party(K.defaults('cleric'),{...partner,name:'Pip'});
  const s=E.start({inventory:{entry:'fixture'}},{partyBuild,play:'c'.repeat(32),seed:43});
  for(const level of [2,3]){
    const a=s.sheets.hero,{picks}=C.growth.options(a,level);
    if(level===3)picks['growth-spell-prepared'].splice(0,2,'aid','prayer-of-healing');
    s.sheets.hero=C.growth.apply(a,{level,picks});
  }
  s.sheets.hero=C.longRest(s.sheets.hero);
  s.members.hero.position=[1,0,0];s.members.ally.position=[1,1,0];
  s.members.hero.light={kind:'torch',until:3600};
  act(powers,s,'aid','both');
  return s;
}
const s=scene(),both=['hero','ally'];
const full=(s,k)=>assert.equal(aid.read(s,k).hp,aid.read(s,k).maxHp);
const has=(s,id)=>choices(powers,s).some(c=>c.key.id===id);
for(const k of both)full(s,k);
assert(!has(s,'cure-wounds')&&!has(s,'prayer-of-healing'));
aid.damage(s,'ally',2);
assert.equal(s.sheets.ally.hp,C.profile(s.sheets.ally).maxHp);
assert.equal(act(powers,s,'cure-wounds','ally').at(-1).data.healed,2);
full(s,'ally');
for(const k of both)aid.damage(s,k,3);
const q=structuredClone(s);
aid.write(q,'hero',4);
q.aid.sources.forEach(r=>r.until=q.clock+600);
assert(!has(q,'prayer-of-healing'));
const prayer=act(powers,s,'prayer-of-healing','both').at(-1);
assert.deepEqual(prayer.data.restored.map(r=>r.healed),[3,3]);
for(const k of both)full(s,k);
assert.equal(s.sheets.hero.slots[1],0);
const short=scene();
aid.damage(short,'hero',1);
act(rest,short,'begin',undefined,'short');
assert.equal(act(rest,short,'die',undefined,'short').at(-1).data.hp,1);
assert.equal(short.sheets.hero.hitDice,2);
full(short,'hero');
assert(!choices(rest,short).some(c=>c.key.id==='die'));
const long=scene();
long.members.ally.drain=2;
aid.damage(long,'ally',4);
act(rest,long,'begin',undefined,'long');
assert(!long.aid&&long.lastLong===28806);
for(const k of both)full(long,k);
const interrupted=scene();
aid.write(interrupted,'hero',5);
interrupted.aid.sources.forEach(r=>r.until=60);
assert.equal(act(rest,interrupted,'begin',undefined,'short').at(-1).cause,'rest.interrupted');
assert.equal(interrupted.clock,60);
assert.equal(interrupted.sheets.hero.hp,0);
assert(!interrupted.restChoices);
console.log('Aid field healing, prayer, Hit Die, drained long rest and expiry interruption passed.');
const wizard=K.defaults('wizard');
wizard.picks['class-cantrips'][0]='message';
const signal=scene(K.adjust(wizard));
signal.actor='ally';
const asks=()=>choices(powers,signal).some(o=>o.key.signal==='healing');
assert(!asks());
aid.damage(signal,'ally',1);
assert(asks());
const mau=scene(K.defaults('tarocchi'));
mau.actor='ally';
for(let level=2;level<=5;level++){
  const a=mau.sheets.ally,picks=C.growth.options(a,level,{'growth-subclass':['mau']}).picks;
  mau.sheets.ally=C.growth.apply(a,{level,picks});
}
const caster=mau.sheets.ally;
K.setFatigue(caster,3);
mau.members.ally.exhaustion=3;
mau.members.ally.drain=2;
aid.write(mau,'ally',C.profile(caster).maxHp-1);
for(const [id,match] of [['cards-ace-menu',{}],['cards-rank',{rank:9}],['cards-ace',{card:36}],['cure-wounds',{}],
  ['cards-force-menu',{}],['cards-rank',{rank:0}],['cards-force',{card:1}],
  ['cards-select',{card:1}],['light',{}]]){
  const c=choices(powers,mau).find(o=>o.key.id===id&&Object.entries(match).every(([k,v])=>o.key[k]===v));
  assert(c,id);
  if(id==='light'){
    const expiry=structuredClone(mau);
    expiry.members.ally.drain=Math.floor(C.profile(caster).maxHp/2);
    aid.write(expiry,'ally',10);
    assert(has(expiry,'light'));
    expiry.aid.sources.forEach(r=>r.until=expiry.clock+6);
    assert(!has(expiry,'light'));
  }
  powers.perform(mau,c,[]);
}
assert.equal(caster.cardFatigue,4);
full(mau,'ally');
assert.equal(aid.read(mau,'ally').hp,C.profile(caster).maxHp+3);
console.log('Aid healing signal and drained Mau fatigue passed.');
