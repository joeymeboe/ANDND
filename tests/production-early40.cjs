// Isolated 2014 fighter and wizard sheets. No private source, save or device.
// https://www.dndbeyond.com/sources/dnd/basic-rules-2014/classes
// https://www.dndbeyond.com/sources/dnd/basic-rules-2014/spells
// https://rpg.stackexchange.com/questions/145078/how-do-spell-lists-change-if-the-party-levels-up-without-taking-a-long-rest/145079
// https://www.reddit.com/r/dndnext/comments/bqsooo/
'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {Characters:C,DMRules:R}=require('../campaign/game-runtime.cjs');
const json=a=>JSON.parse(JSON.stringify(a));

test('creator choices transfer without Bell Lane gear, improved scores or locked spells',()=>{
  for(const cls of ['fighter','wizard'])for(const background of ['Traveler','Scholar']){
    const wiz=cls==='wizard',o=C.options(cls,background);
    for(const [index,scores] of o.scores.entries())for(const kit of Object.keys(o.kits)){
      const draft={...C.defaults(cls),name:'Iris',background,skills:o.skills.slice(-2),scores:{...scores},kit};
      const before=json(draft),actor=C.starting(draft,'ally'),sheet=C.profile(actor);
      assert.deepEqual(draft,before);
      assert.deepEqual([actor.name,actor.id,actor.cls,actor.background,actor.level,actor.opening.score],
        ['Iris','ally',cls,background,1,index]);
      assert.deepEqual(actor.scores,wiz?{str:9,dex:15,con:14,int:16,wis:13,cha:11}:
        {str:16,dex:14,con:15,int:9,wis:13,cha:11});
      assert.deepEqual(sheet.trained,[...C.backgrounds[background],...before.skills]);
      assert.equal(sheet.ac,wiz?12:kit==='great'?17:19);
      assert.deepEqual(actor.inventory.map(x=>x.type),wiz?['focus','book']:
        kit==='great'?['mail','great']:['mail','sword','shield']);
      assert(actor.inventory.every(x=>x.owner==='ally'&&x.id==='ally-'+x.type));
      assert.throws(()=>C.equip(actor,wiz?'cloak':kit==='great'?'guard':'great'));
      draft.skills.length=0;draft.scores.int=100;draft.prepared.length=0;
      assert.deepEqual(actor.skills,before.skills);
      assert.deepEqual(C.validate(json(actor)),actor);
      // Both early milestones remain legal in the shared desktop adapter.
      for(const step of [actor,C.advanceEarly(actor),C.advanceEarly(C.advanceEarly(actor))]){
        const visit=R.fromCharacter(C,json(step));
        assert.deepEqual([visit.level,visit.skills,visit.stealthDisadvantage],[step.level,sheet.trained,!wiz]);
      }
    }
  }
});

test('fighter gains Action Surge at 2 and Improved Critical at 3 without a free rest',()=>{
  const fighter=C.starting({...C.defaults('fighter'),kit:'great'});
  const wounded={...fighter,hp:4,wind:0,hitDice:0},before=json(wounded);
  const two=C.advanceEarly(wounded),three=C.advanceEarly({...two,surge:0});
  assert.deepEqual(wounded,before);
  assert.deepEqual([fighter,two,three].map(a=>{
    const p=C.profile(a);
    return [p.maxHp,a.hp,a.hitDice,a.wind,a.surge,p.proficiency,p.attack,p.crit];
  }),[[12,12,1,1,0,2,5,20],[20,12,1,0,1,2,5,20],[28,20,2,0,0,2,5,19]]);
  const rested=C.shortRest(three);
  assert.deepEqual([rested.wind,rested.surge,rested.hp],[1,1,20]);
  assert.deepEqual(three.inventory,fighter.inventory);
  assert.equal(C.longRest(three).hp,28);
  assert.throws(()=>C.advanceEarly(three));
  assert.throws(()=>C.levelUp(two));
});

test('wizard learns two spells each level and changes preparations at the next long rest',()=>{
  const d=C.defaults('wizard');
  d.prepared=d.prepared.map(id=>id==='invisibility'?'scorching-ray':id);
  const one=C.starting(d),wounded={...one,hp:3,hitDice:0,recovery:0,slots:[0,0,0]};
  const two=C.advanceEarly(wounded),three=C.advanceEarly(json(two));
  assert.deepEqual([one,two,three].map(a=>{
    const p=C.profile(a);
    return [p.maxHp,a.hp,a.hitDice,a.recovery,p.maxSlots,a.slots,p.proficiency,p.dc,p.maxPrepared,a.learned.length];
  }),[[8,8,1,1,[2,0,0],[2,0,0],2,13,4,6],[14,9,1,0,[3,0,0],[1,0,0],2,13,5,8],
    [20,15,2,0,[4,2,0],[2,2,0],2,13,6,10]]);
  assert.deepEqual(three.learned.slice(-2),['scorching-ray','misty-step']);
  assert.deepEqual(three.prepared,one.prepared);
  assert.deepEqual(C.profile(three).prepared,['fire-bolt','light','ray-of-frost','magic-missile','shield','feather-fall']);
  assert.throws(()=>C.shortRest(three,{recover:[1,0,0]}));
  const rested=C.longRest(three);
  assert.deepEqual(rested.prepared,[...one.prepared,'scorching-ray','misty-step']);
  assert.deepEqual([rested.slots,rested.recovery,rested.hp],[[4,2,0],1,20]);
  assert.equal(C.longRest(two).prepared.length,5);
  assert.deepEqual(C.longRest(three,three.learned.slice(0,6)).prepared,three.learned.slice(0,6));
  assert.throws(()=>C.longRest(three,[...one.prepared,'invisibility','misty-step']));
  assert.throws(()=>C.longRest(three,one.prepared));
  assert.deepEqual(C.shortRest({...rested,slots:[4,1,0]},{recover:[0,1,0]}).slots,[4,2,0]);
  const omit=C.defaults('wizard');
  omit.prepared=omit.prepared.map(id=>id==='shield'?'scorching-ray':id);
  const noShield=C.starting(omit);
  assert(!C.profile(noShield).prepared.includes('shield'));
  assert(!C.profile(C.longRest(C.advanceEarly(noShield))).prepared.includes('shield'));
});

test('presets remain separate and malformed snapshots cannot unlock additional powers',()=>{
  for(const cls of ['wizard','fighter']){
    const original=C.intro(cls),before=json(original),third=C.advanceEarly(C.advanceEarly(original));
    assert.deepEqual(original,before);
    assert.deepEqual(third.scores,original.scores);
    assert.deepEqual(third.inventory,original.inventory);
    assert.throws(()=>C.validate({...original,background:'Scholar'}));
    assert.throws(()=>C.advanceEarly({...original,hp:0}));
    assert.throws(()=>C.advanceEarly({...original,dead:true}));
    assert.throws(()=>C.advanceEarly(C.create(C.defaults(cls))));
    assert.throws(()=>C.starting({...C.defaults(cls),custom:{}}));
    assert.throws(()=>C.starting({...C.defaults(cls),level:6}));
  }
  const w=C.starting(C.defaults('wizard')),two=C.advanceEarly(w);
  for(const patch of [{opening:{score:0,spells:['fly','shield']}},{opening:{score:1,spells:['misty-step','misty-step']}},
    {scores:C.defaults('wizard').scores},{slots:[3,1,0]},{surge:1},{learned:[...two.learned,'fly']},
    {prepared:[...w.prepared,'misty-step']},{level:4},{kit:'cloak'}]){
    assert.throws(()=>C.validate({...two,...patch}));
  }
  assert.throws(()=>C.starting(C.defaults('pugilist')));
});
