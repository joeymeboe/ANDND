'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const K=require('../campaign/spell-known.cjs');
const A=require('../campaign/spell-access.cjs');
const lib=require('./spell-source-join.cjs');
const pathByClass={fighter:'eldritch-knight',rogue:'arcane-trickster'};
const schools={fighter:['evocation','abjuration'],rogue:['enchantment','illusion']};
const partial=[0,0,3,4,4,4,5,6,6,7,8,8,9,10,10,11,11,11,12,13];
const expected={
  bard:[4,5,6,7,8,9,10,11,12,14,15,15,16,18,19,19,20,22,22,22],
  sorcerer:[2,3,4,5,6,7,8,9,10,11,12,12,13,13,14,14,15,15,15,15],
  warlock:[2,3,4,5,6,7,8,9,10,10,11,11,12,12,13,13,14,14,15,15],
  ranger:[0,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11],
  fighter:partial,rogue:partial
};
const knownCantrips={bard:[2,3,4],sorcerer:[4,5,6],warlock:[2,3,4],ranger:[0,0,0],fighter:[2,2,3],rogue:[3,3,4]};
const mods={cha:4,wis:3,int:2};
const fresh=(cls,actor='hero',optional=false)=>K.start(lib,{cls,actor,subclass:pathByClass[cls],optional});
const advance=(h,step)=>K.advance(lib,h,step);
const read=h=>K.replay(lib,h);
const empty=level=>({level,cantrips:[],learn:[]});
const pathStart=cls=>advance(advance(fresh(cls),empty(1)),empty(2));
const receipt={edition:lib.edition,sets:{},levels:0,refused:0};
function reject(h,step){
  const before=structuredClone(h);
  assert.throws(()=>advance(h,step),/Known spells/);
  assert.deepEqual(h,before);
  receipt.refused++;
}
function propose(h,p){
  const learned=read(h).learned;
  const available=p.school.filter(id=>!learned.includes(id));
  const learn=available.slice(0,p.newCount-p.free);
  if(p.free)learn.push(p.any.find(id=>!p.school.includes(id)&&!learned.includes(id)));
  return {level:p.level,cantrips:p.cantripOptions.slice(0,p.cantripCount),learn};
}
for(const cls of Object.keys(expected))for(const actor of ['hero','ally']){
  let h=fresh(cls,actor);
  const source=schools[cls]?'wizard':cls;
  for(let level=1;level<=20;level++){
    const p=K.options(lib,h),step=propose(h,p);
    const ordinary=lib.entries.filter(x=>x.classes.includes(source)&&x.level&&x.level<=p.maxLearnedRank);
    const school=ordinary.filter(x=>!schools[cls]||schools[cls].includes(x.school));
    assert.deepEqual(p.any,ordinary.map(x=>x.id));
    assert.deepEqual(p.school,school.map(x=>x.id));
    const reserved=cls==='bard'?(level>=18?6:level>=14?4:level>=10?2:0):0;
    assert.equal(p.reserved,reserved);
    if(!read(h).learned.length&&step.learn.length){
      const [wrong]=lib.entries.filter(x=>x.classes.includes(source)&&x.level>p.maxLearnedRank);
      for(const id of [step.learn[1],wrong.id,'sapping-sting','unknown-id']){
        reject(h,{...step,learn:[id,...step.learn.slice(1)]});
      }
      reject(h,{...step,learn:step.learn.slice(1)});
      reject(h,{...step,actor:'ally'});
      if(actor==='hero')receipt.sets[cls]={first:p.level,cantrips:p.cantripOptions,automatic:p.auto,
        schools:p.school,all:p.any};
    }
    if(p.replace.length&&level===(schools[cls]?4:cls==='ranger'?3:2)){
      const from=p.replace[0].from;
      const to=p.replace[0].choices.find(id=>!step.learn.includes(id));
      const attempt={...step,swap:{from,to}};
      const swapped=advance(h,attempt);
      assert(!read(swapped).learned.includes(from)&&read(swapped).learned.includes(to));
      const paid=K.profile(lib,swapped,mods);
      assert(A.funding(paid,to).length>0&&!A.funding(paid,from).length);
      reject(h,{...step,swap:[{from,to},{from,to}]});
      reject(h,{...step,swap:{from,to:p.replace[1].from}});
      reject(h,{...step,swap:{from,to:'gift-of-alacrity'}});
      reject(h,{...step,swap:{from,to:'fireball'}});
      reject(h,{...step,swap:{from:'unknown',to}});
      reject(h,{...step,swap:{from,to:step.learn[0]}});
    }
    h=advance(h,step);
    const state=read(h);
    assert.equal(state.level,level);
    assert.equal(state.learned.length+state.reserved,expected[cls][level-1]);
    assert.equal(state.cantrips.length,schools[cls]&&level<3?0:knownCantrips[cls][level>=10?2:level>=4?1:0]);
    if(schools[cls])assert.deepEqual(state.slots.filter(s=>s.flexible).map(s=>s.unlockedAt),
      [3,8,14,20].filter(n=>n<=level));
    const profile=K.profile(lib,h,mods);
    assert.equal(profile.actor,actor);
    for(const id of [...state.learned,...state.cantrips])assert(A.funding(profile,id).length,id);
    if(level===13&&['bard','sorcerer'].includes(cls)){
      const prior={...h,levels:h.levels.slice(0,-1)};
      const id=lib.entries.find(x=>x.level===7&&x.classes.includes(cls)).id;
      const seventh=advance(prior,{...step,learn:[id]});
      assert.deepEqual(A.funding(K.profile(lib,seventh,mods),id).map(x=>x.rank),[7]);
      assert.deepEqual(A.funding(K.profile(lib,seventh,mods,{'slot-7':1}),id),[]);
    }
    receipt.levels++;
  }
  assert.deepEqual(read(JSON.parse(JSON.stringify(h))),read(h));
  const corrupt=structuredClone(h);
  corrupt.levels.find(x=>x.learn.length).learn[0]='malformed';
  assert.throws(()=>read(corrupt));
  assert.throws(()=>read({...h,edition:'wrong'}));
  assert.throws(()=>K.options(lib,h));
}
for(const cls of Object.keys(schools)){
  const h=pathStart(cls),p=K.options(lib,h);
  const cast=propose(h,p),[first,second,free]=cast.learn;
  reject(h,{...cast,learn:[first,'find-familiar','identify']});
  reject(h,{...cast,cantrips:['fire-bolt','fire-bolt']});
  const earned=advance(h,{...cast,learn:[free,first,second]});
  const fourth=propose(earned,K.options(lib,earned));
  reject(earned,{...fourth,swap:{from:first,to:'identify'}});
  reject(earned,{...fourth,learn:['identify']});
  const swapped=advance(earned,{...fourth,swap:{from:free,to:p.school[3]}});
  assert(K.options(lib,swapped).replace.find(x=>x.from===p.school[3]).choices.includes('identify'));
  const fifth=advance(swapped,{...empty(5),swap:{from:p.school[3],to:'identify'}});
  assert.equal(read(fifth).slots.find(x=>x.id==='identify').unlockedAt,3);
  const marked=advance(h,{...cast,learn:p.school.slice(0,3),freeId:first});
  assert(K.options(lib,marked).replace.find(x=>x.from===first).choices.includes('identify'));
  assert.equal(read(earned).cantrips.includes('mage-hand'),cls==='rogue');
}
const bard={level:1,cantrips:['light','mending'],learn:['detect-magic','sleep','cure-wounds','command']};
reject(fresh('bard'),bard);
const known=advance(fresh('bard','hero',true),bard);
assert.deepEqual(read(known).rituals,['detect-magic']);
assert.deepEqual(A.funding(K.profile(lib,known,mods),'detect-magic').map(x=>x.mode),['slot','ritual']);
assert.throws(()=>K.start(lib,{cls:'fighter',subclass:'champion',actor:'hero'}));
assert.throws(()=>fresh('wizard'));
const file=path.join(__dirname,'../evidence/production/spells/2.4/options.json');
if(process.argv[2]==='--record')fs.writeFileSync(file,JSON.stringify(receipt,null,2)+'\n');
assert.deepEqual(receipt,JSON.parse(fs.readFileSync(file)));
console.log('PASS',receipt.levels,'class levels,',receipt.refused,'rejected choices, six option sets and both seats.');
