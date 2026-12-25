// Real source grants, simulated held wand. Never read a player inventory.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createHash}=require('node:crypto');
const {setup}=require('./spell-world/cast.cjs');
const {library}=require('./spell-engine/pilot.cjs');
const {create}=require('../campaign/spell-session.cjs');
const {derive}=require('../campaign/spell-access.cjs');
const inventory=require('../campaign/spell-inventory.cjs');
const {options}=require('../campaign/spell-options.cjs');
const {bind}=require('../campaign/spell-journal.cjs');
const {open}=require('../campaign/session-journal40.cjs');
const rights=require('../campaign/dm-spell-rights.cjs');
const {digest:revision}=require('../campaign/dm-spell-lists.cjs');
const play='6'.repeat(32),noRoll=()=>assert.fail('unexpected draw');
const hash=createHash('sha256').update(library.edition).update(revision);
for(const f of [__filename,'../campaign/spell-session.cjs','../campaign/spell-inventory.cjs','../campaign/spell-options.cjs',
   '../campaign/dm-spell-rights.cjs','../campaign/spell-access.cjs','../campaign/spell-decision.cjs'])
  hash.update(fs.readFileSync(require.resolve(f)));
const rules=hash.digest('hex');
function trial(actor,restricted){
  const {state:initial,geometry,other}=setup('field',actor);
  const id='detect-magic',mods={int:3},edition=library.edition;
  const wand={holder:actor,instance:'one',group:'dmg-item-281',held:true,remaining:3};
  const base=derive(library,{actor,cls:'wizard',level:1,mods,learned:[id],prepared:[id]});
  const profile=item=>rights.bind(library,base,{actor,edition,mods,revision,items:[item]});
  initial.spellItems=[wand];
  initial.casters[actor]={...profile(wand),components:{canSpeak:!restricted,armorProficient:true,freeHands:restricted?0:1,focusTypes:[],items:[]}};
  const before=structuredClone(initial);
  const opts=options({library,plans:()=>[{id,target:'Self',targets:[]}],features:{'item-one':'Wand of Magic Detection'}});
  const session=create({library,geometryFor:()=>geometry,inventory,...opts});
  const menu=(state,rev=0)=>session.menu({state,revision:rev},play);
  const first=menu(initial);
  const itemIndex=restricted?0:1;
  assert.equal(first.actions.length,itemIndex+1);
  if(!restricted)assert.match(first.actions[0].label,/Slot 1 · 2 left/);
  assert.match(first.actions[itemIndex].label,/Wand of Magic Detection · 1 charge · 3 left/);
  assert.doesNotMatch(JSON.stringify(first),/item-one|binding|instance/);
  const choose=(m,i)=>m.resolve(m.stamp,m.actions[i].id);
  const review=choose(first,itemIndex);
  assert.deepEqual(initial,before);
  if(!restricted){
    const slotReview=session.execute(initial,choose(first,0),noRoll);
    const paidSlot=session.execute(slotReview,choose(menu(slotReview,1),0),noRoll);
    assert.equal(paidSlot.casters[actor].pools['slot-1'].remaining,1);
    assert.equal(paidSlot.spellItems[0].remaining,3);
  }
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-wand-'));
  let store;
  function restart(){
    store?.close();store=open(dir);
    return bind({store,play,rules,initial,library,session});
  }
  try{
    const writer=restart();writer.start();
    const offered=writer.submit(0,'1'.repeat(32),review,noRoll);
    const m=menu(offered.state,1),confirm=choose(m,0);
    assert.deepEqual(session.execute(offered.state,choose(m,1),noRoll),initial);
    for(const patch of [{holder:other},{held:false},{remaining:1},{instance:'two'},{group:'dmg-item-282'}]){
      const bad=structuredClone(offered.state);
      Object.assign(bad.spellItems[0],patch);
      const prior=structuredClone(bad);
      assert.throws(()=>session.execute(bad,confirm,noRoll));assert.deepEqual(bad,prior);
    }
    const one={...wand,remaining:1};
    const last=structuredClone(initial);
    last.spellItems=[one];last.casters[actor]={...profile(one),components:initial.casters[actor].components};
    const finalReview=session.execute(last,choose(menu(last),itemIndex),noRoll);
    const empty=session.execute(finalReview,choose(menu(finalReview,1),0),noRoll);
    assert.equal(empty.spellItems[0].remaining,0);
    assert.equal(empty.casters[actor].pools['item-one'].remaining,0);
    assert.equal(empty.casters[actor].pools['slot-1'].remaining,2);
    assert.deepEqual(profile(empty.spellItems[0]).pools['item-one'],empty.casters[actor].pools['item-one']);
    const paid=writer.submit(1,'2'.repeat(32),confirm,noRoll);
    const cold=restart();
    assert.deepEqual(cold.resume(),paid);
    assert.deepEqual(cold.submit(1,'2'.repeat(32),confirm,noRoll),paid);
    const next=paid.state;
    assert.deepEqual(next.spellItems,[{...wand,remaining:2}]);
    assert.equal(next.casters[actor].pools['item-one'].remaining,2);
    assert.equal(next.casters[actor].pools['slot-1'].remaining,2);
    assert.equal(next.effects.filter(e=>e.spell===id&&e.caster===actor).length,1);
    assert.deepEqual(next.casters[other],initial.casters[other]);
    assert.deepEqual(initial,before);
    console.log('PASS',actor,restricted?'no speech or free hand':'ordinary','one wand charge, no slot, cold resume, conflict checks and duplicate payment refusal');
  }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
for(const actor of ['hero','ally'])for(const restricted of [true,false])trial(actor,restricted);
