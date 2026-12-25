// A repeat save must be part of the affected actor's end turn. No phone
// choice supplies the turn, target, save modifier, dice or outcome.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createHash}=require('node:crypto');
const {setup}=require('./spell-world/cast.cjs');
const {library}=require('./spell-engine/pilot.cjs');
const {derive}=require('../campaign/spell-access.cjs');
const learning=require('../campaign/dm-spell-learning.cjs');
const {pick}=require('./dm-spell-learning.cjs');
const {create}=require('../campaign/spell-session.cjs');
const {options}=require('../campaign/spell-options.cjs');
const {traits}=require('../campaign/spell-engine/conditions.cjs');
const {open}=require('../campaign/session-journal40.cjs');
const {bind}=require('../campaign/spell-journal.cjs');
const timing=require('../game/spell-timing.js');
const holds=[require('../campaign/spell-levels/2/hold-person.cjs'),require('../campaign/spell-levels/5/hold-monster.cjs')];
const play='9'.repeat(32),noRoll=()=>assert.fail('extra roll');
const hash=createHash('sha256').update(library.edition);
for(const f of [__filename,'../campaign/spell-session.cjs','../campaign/spell-engine/saves.cjs',
    '../campaign/spell-options.cjs','../campaign/spell-preview.cjs','../campaign/spell-levels/2/hold-person.cjs',
    '../campaign/spell-levels/5/hold-monster.cjs','../campaign/dm-spell-learning.cjs',
    '../campaign/dm-spell-lists.cjs','./dm-spell-learning.cjs'])
  hash.update(fs.readFileSync(require.resolve(f)));
const rules=hash.digest('hex');
function earned(actor,id){
  const host={actor,level:9,cls:'bard'};
  let history=[];
  while(history.length<host.level){
    const next=learning.options(library,host,history),step=pick(next);
    if(next.level===host.level){
      assert(next.any.includes(id));
      step.learn=[id];
      for(const override of [{level:10},{actor:'other'},{books:['xge']},{cls:'wizard'}])
        assert.throws(()=>learning.advance(library,host,history,{...step,...override}));
    }
    history=learning.advance(library,host,history,step);
  }
  const decode=()=>learning.replay(library,host,JSON.parse(JSON.stringify(history)),{cha:3});
  const receipt=decode();
  assert.equal(receipt.caster.actor,actor);
  assert.deepEqual(decode(),receipt);
  return receipt.caster;
}
function run(actor,mode,hold,bard=false){
  const monster=hold.id==='hold-monster',dc=monster?15:13,slot=monster?'slot-5':'slot-2';
  const {state:initial,geometry,other}=setup(mode,actor);
  initial.turnSerial=1;
  const p=bard?earned(actor,hold.id):derive(library,{actor,cls:monster?'wizard':'cleric',level:monster?9:3,mods:monster?{int:3}:{wis:3},learned:[hold.id],prepared:[hold.id]});
  initial.casters[actor]={...p,components:initial.casters[actor].components};
  if(monster){
    initial.units[other].type='beast';
    initial.casters[actor].components={canSpeak:true,armorProficient:true,freeHands:1,focusTypes:[],
      items:[{id:'kit',owner:actor,type:'components',quantity:1}]};
  }
  const balance=p.pools[slot].remaining;
  initial.units[other].saves={wis:2};geometry.permitted={[actor]:[hold.id],[other]:['fire-bolt']};
  const input={library,handlers:[hold],geometryFor:()=>geometry};
  const plans=s=>s.turn.active===actor?[{id:hold.id,target:'Other caster',targets:[other]}]:[];
  const config={...input,...options({...input,plans}),transitions:()=>[{key:'end',label:'End turn'}],
    endTurn:s=>s.turnSerial,transition:s=>{
      s.turn=timing.next(s.turn,s.turn.active===actor?other:actor);
      s.turnSerial++;s.revision++;return s;
    }};
  const session=create(config),dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-repeat-'));
  const rolls=[dc-3,dc-3,dc-2];
  let store;
  function restart(){
    store?.close();store=open(dir);
    return bind({store,play,library,session,initial,rules});
  }
  try{
    let writer=restart(),snapshot=writer.start();
    function offer(label){
      const m=session.menu(snapshot,play);
      return m.resolve(m.stamp,m.actions.find(a=>a.label.startsWith(label)).id);
    }
    function tap(label){
      const cmd=offer(label),rev=snapshot.revision,op=String(rev+1).padStart(32,'0');
      const saved=writer.submit(rev,op,cmd,d=>{assert.equal(d,20);return rolls.shift()});
      writer=restart();snapshot=writer.resume();assert.deepEqual(snapshot,saved);
      assert.deepEqual(writer.submit(rev,op,cmd,noRoll),saved);
      return saved.state;
    }
    tap(library.lookup(hold.id).name);const cast=tap('Confirm');
    assert.equal(cast.effects.find(e=>e.spell===hold.id).dc,dc);
    assert(!traits(cast,other).canAct);
    const held=tap('End turn');assert.equal(held.turn.active,other);
    assert.equal(rolls.length,2);
    const boundary=offer('End turn');
    assert.throws(()=>session.execute(held,{...boundary,turn:100},noRoll));
    assert.throws(()=>create({...config,endTurn:undefined}).execute(held,boundary,noRoll));
    // Expired or suppressed links never consume dice.
    for(const changed of [{suppressed:true},{until:held.clock}]){
      const skipped=structuredClone(held);
      Object.assign(skipped.effects.find(e=>e.target===other),changed);
      const next=session.execute(skipped,boundary,noRoll);
      assert.equal(next.turn.active,actor);
      assert(!next.lastRepeat);
    }
    const failed=tap('End turn');
    assert.equal(failed.lastRepeat.turn,2);
    assert(!traits(failed,other).canAct);
    assert.equal(failed.turn.active,actor);
    const again=tap('End turn');
    assert.throws(()=>create({...config,endTurn:()=>2}).execute(again,boundary,noRoll));
    const free=tap('End turn');
    assert.equal(free.lastRepeat.turn,4);
    assert(traits(free,other).canAct);
    assert.equal(free.effects.length,0);
    assert.equal(free.casters[actor].pools[slot].remaining,balance-1);
    assert.deepEqual(rolls,[]);
    assert.deepEqual(store.read(play).snapshot.record.events.map(e=>e.rolls.map(r=>r.value)),
      [[],[dc-3],[],[dc-3],[],[dc-2]]);
    console.log('PASS',actor,mode,bard?'earned Bard':'direct profile',hold.id,'one debit, DC',dc,'reopened each command');
  }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
for(const actor of ['hero','ally'])for(const mode of ['board','room']){
  for(const hold of holds)run(actor,mode,hold);
  run(actor,mode,holds[1],true);
}
