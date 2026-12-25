// Compare the two world levels with the original entitlement census and the
// later evidence ledger. Never infer playable cases from a host fixture.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const L=require('../spell-levels.cjs'),lib=require('../spell-source-join.cjs');
const root=path.resolve(__dirname,'../../evidence/production/spells');
const digest=f=>createHash('sha256').update(fs.readFileSync(path.join(root,f))).digest('hex');
const json=f=>JSON.parse(fs.readFileSync(path.join(root,f),'utf8'));
const name='1.8/r5/worklist.json',ref='5.7/world-r17/referrals.json',earned='6.4/world-r22/earned.json';
assert.equal(digest(name),'c359e79b629ffb619f6e52c72ea78e0a222ad29021d363dcf398ef401391a452');
assert.equal(digest(ref),'f19dd1d204f8f6babfddeaa379518af727034cec36da57ad41fe95ae358f4f25');
const inventory=json(name),referrals=json(ref),funded=json(earned);
assert.equal(inventory.edition,lib.edition);
const seats=['hero','ally'];
assert.deepEqual(funded.map(x=>x.actor),seats);
const receipts={
  'spirit-guardians':['4.6/world-r23/detach.json','4.6/world-r23/stride.json'],
  'heroes-feast':['6.7/world-r20/paid.json'],
  'create-homunculus':['6.7/world-r20/paid.json'],
  disintegrate:['6.7/world-r24/reversion.json'],
  'lightning-bolt':['6.4/world-r27/carried.json'],
  'mass-suggestion':['5.4/world-r25/windows.json'],
  'true-seeing':['5.4/world-r25/windows.json'],
  tongues:['5.4/world-r25/windows.json'],
  fly:['5.4/world-r25/windows.json']
};
// These are prerequisites for the next specific checks. A family assignment
// is a request for an example or a consumer, never a rules grant.
const groups=[
  ['4.7','controlled bodies, ownership, orders and removal','animate-dead conjure-animals phantom-steed summon-fey summon-lesser-demons summon-shadowspawn summon-undead tiny-servant conjure-fey create-undead summon-fiend create-homunculus'],
  ['4.3','condition durations, modifiers and independent end events','aura-of-vitality beacon-of-hope bestow-curse catnap feign-death haste hypnotic-pattern intellect-fortress motivational-speech protection-from-energy slow water-breathing fizbans-platinum-shield flesh-to-stone ottos-irresistible-dance primordial-ward'],
  ['4.5','repeated actions, delayed releases and active-turn clocks','blinding-smite call-lightning crusaders-mantle elemental-weapon flame-arrows lightning-arrow melfs-minute-meteors spirit-shroud vampiric-touch eyebite investiture-of-flame investiture-of-ice investiture-of-stone investiture-of-wind otilukes-freezing-sphere sunbeam contingency'],
  ['4.6','measured path, cover, displacement, contact or legal landing','ashardalons-stride conjure-barrage fly hunger-of-hadar pulse-wave sleet-storm spirit-guardians stinking-cloud tidal-wave water-walk wall-of-sand wall-of-water wind-wall blade-barrier bones-of-the-earth gravity-fissure wall-of-ice wall-of-thorns lightning-bolt'],
  ['4.8','suppression, overlap and removing only eligible sources','dispel-magic remove-curse globe-of-invulnerability'],
  ['5.3','shared action and item state in each authorized scene','counterspell mass-healing-word revivify chain-lightning heal heroes-feast'],
  ['5.4','source-bound observations, speech, consent or resisted orders','antagonize clairvoyance enemies-abound fast-friends fear incite-greed major-image nondetection sending speak-with-dead speak-with-plants tongues find-the-path mass-suggestion mental-prison programmed-illusion true-seeing'],
  ['5.5','persistent change, resource ownership or geometry after return','create-food-and-water daylight erupting-earth fireball galders-tower glyph-of-warding leomunds-tiny-hut linked-glyphs magic-circle plant-growth disintegrate drawmijs-instant-summons druid-grove forbiddance guards-and-wards move-earth'],
  ['5.6','trusted destination, participants, return and interruption','blink gaseous-form meld-into-stone thunder-step arcane-gate scatter transport-via-plants wind-walk word-of-recall'],
  ['5.7','resolve residual choices or exceptional payment and refusal','life-transference circle-of-death harm magic-jar planar-ally soul-cage tashas-otherworldly-guise tensers-transformation']
];
const next=new Map();
for(const [dependency,need,names] of groups)for(const id of names.split(' ')){
  assert(!next.has(id),id);next.set(id,{dependency,need});
}
const variants=new Set();
const files={[name]:digest(name),[ref]:digest(ref),[earned]:digest(earned)};
function report(level){
  const owner='6.'+(level+1),initial=L.group(level);
  const rows=inventory.spells.filter(x=>x.owner===owner);
  assert.deepEqual(rows.map(x=>x.id),initial.map(x=>x.id));
  let baseline=0;
  const result=rows.map((r,i)=>{
    const id=r.id,d=lib.lookup(id),b=initial[i];
    assert(next.has(id),id);assert.equal(d.level,level);
    assert.deepEqual([d.source,d.page],[r.source,r.page]);
    const candidates=r.access.candidates.concat(r.access.held,r.access.conditional,r.access.aliases);
    assert.deepEqual(candidates.sort(),b.access.candidates.concat(b.access.held).sort(),id);
    const ranks=level===3?[3,4,5,6,7]:[6,7];
    assert.deepEqual(r.castRanks,ranks);
    const keys=[];
    for(const mode of d.tags.includes('ritual')?['slot','ritual']:['slot']){
      for(const [amount,unit] of d.casting)for(const scene of ['board','room','field']){
        const key=[id,mode,amount,unit,scene].join('/');keys.push(key);
        for(const rank of mode==='ritual'?[level]:ranks)for(const actor of seats){
          const variant=key+'/'+rank+'/'+actor;
          assert(!variants.has(variant));variants.add(variant);baseline++;
        }
      }
    }
    assert.deepEqual(keys.sort(),[...r.scenes].sort());
    const routes=[];
    for(const row of funded){
      for(const list of row.lists)if(list.ranks[id]){
        assert.deepEqual(list.ranks[id],ranks);routes.push([row.actor,list.cls]);
      }
      if(id==='contingency'){
        assert.deepEqual(row.bard.casts.map(x=>x.rank),ranks);
        assert(row.bard.casts.every(x=>x.hp===17));
      }
    }
    assert.deepEqual(routes,r.reconstructed);
    if(id==='contingency')for(const seat of seats)routes.push([seat,'bard-secrets']);
    const prior=r.entries.map(([f])=>f);
    for(const f of prior)assert.equal(digest(f),inventory.inputs['evidence/production/spells/'+f]);
    const evidence=[...new Set(prior.concat(receipts[id]??[]))];
    for(const f of evidence)files[f]=digest(f);
    const referral=referrals.records.find(x=>x.id===id);
    if(referral)assert.equal(referral.owner,owner);
    return {id,owner,source:[d.source,d.page],baseStatus:r.status,ranks,sceneKeys:keys,earned:routes,
      referral:referral?.review??null,isolated:evidence,blockingChecks:r.open,requires:next.get(id),
      outstandingMechanics:r.mechanics.filter(x=>/^(4\.[3-8]|5\.[3-8])$/.test(x)),qualified:false};
  });
  const count=test=>result.filter(test).length;
  return {level,owner,total:rows.length,scenes:rows.reduce((n,r)=>n+r.scenes.length,0),baseline,
    referrals:count(r=>r.referral),prior:count(r=>r.baseStatus==='partial'),isolated:count(r=>r.isolated.length),
    withoutResult:count(r=>!r.isolated.length),reconstructed:count(r=>r.earned.length),qualified:0,result};
}
const levels=[report(3),report(6)];
assert.equal(next.size,123);
assert.deepEqual(levels.map(l=>[l.total,l.scenes,l.baseline,l.isolated]),[[75,246,2316,13],[48,150,588,12]]);
const relevant=inventory.cases.filter(k=>next.has(k.split('/')[0]));
assert.deepEqual(relevant.sort(),[...variants].sort());
assert.equal(relevant.length,2904);
console.log(JSON.stringify({edition:lib.edition,files,qualified:0,levels},null,2));
