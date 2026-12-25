'use strict';
// Check the two HP boundaries which isolated power tests cannot cover:
// the public sheet and mandatory recovery on crossing the eight-hour mark.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {yard}=require('./spell-house-return.cjs');
const {Characters:C}=require('../campaign/game-runtime.cjs'),H=C.house43,K=H.creator;
const E=require('../campaign/dm-house-events43.cjs'),B=require('../campaign/dm-house-battle43.cjs');
const {read}=require('../campaign/session-aid43.cjs');
const desktop=require('../campaign/session-desktop40.cjs');
const play='a'.repeat(32),draft=K.party(K.defaults('cleric'),{...K.defaults('fighter'),name:'Rook'});
const dm=yard(s=>{s.aid={sources:[{until:60,rank:2,caster:'hero',target:'hero'}],extra:{hero:5}}});
const base=C.profile(K.actor(K.defaults('cleric'),'hero')).maxHp;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-health-'));
let session;
try{
  session=desktop.open(dir,dm);
  const v=session.handle({op:'new',draft,play,width:320});
  assert.equal(v.sheet.hp,base+5);
  assert.equal(v.sheet.max,base+5);
  assert(v.sheet.effects.some(x=>x.startsWith('Aid · +5')));
  session.close();session=desktop.open(dir,dm);
  const resumed=session.handle({op:'resume',play,width:390});
  assert.deepEqual(resumed.sheet,v.sheet);
}finally{session?.close();fs.rmSync(dir,{recursive:true,force:true})}
const x=require('../campaign/dm-house-sources43.cjs').sources();
const risk=require('../campaign/dm-house-incidents43.cjs').bind(x,{},{});
for(const depleted of [false,true]){
  const s=structuredClone(dm.start({play,seed:1,partyBuild:draft}).play),rows=[];
  B.hurt(s,'hero',base+1,'force',rows);
  assert.equal(read(s,'hero').hp,4);
  if(depleted)s.members.hero.drain=base;
  assert.deepEqual(E.tick(s,60,rows),['hero']);
  assert.equal(s.sheets.hero.hp,0);
  risk.settleAid(s,rows);
  assert(!s.aid&&!s.aidRecovery);
  const lost=s.members.hero.status==='lost';
  if(depleted)assert(lost);
  if(lost)assert.equal(s.actor,'ally');else assert.equal(s.sheets.hero.hp,1);
  assert.equal(rows.filter(r=>r.cause==='loss').length,Number(lost));
  assert.equal(rows.filter(r=>r.cause==='recovery').length,Number(!depleted));
}
const hero=K.actor(K.defaults('cleric'),'hero');
const step=H.level(hero,2),a=C.growth.apply(hero,{level:2,picks:step.picks});
const picks=H.level(a,3).picks;
picks['growth-spell-prepared'][0]='aid';
const prior=H.level(a,3,picks,['aid','lesser-restoration']);
assert(!prior.picks['growth-spell-prepared'].includes('aid'));
assert.equal(prior.fields.find(f=>f.id==='growth-spell-prepared').disabled.aid,'Unavailable');
console.log('PASS ordinary sheet after restart, above-cap damage, expiry recovery, fatal drain and older reader choice filter.');
