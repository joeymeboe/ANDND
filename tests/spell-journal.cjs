// Public joined fixtures for the spell-segment writer. No campaign directory.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createHash}=require('node:crypto');
const {test}=require('node:test');
const {open}=require('../campaign/session-journal40.cjs');
const {bind}=require('../campaign/spell-journal.cjs');
const {pilot,scene,library}=require('./spell-engine/pilot.cjs');
const {example,edition}=require('./dm-spell-pilot.cjs');
const world=require('../campaign/spell-world/targets.cjs');
const yard=require('./spell-world/scenes.cjs');
const {create}=require('../campaign/spell-decision.cjs');
const play='d'.repeat(32),op='e'.repeat(32);
const rules=createHash('sha256').update(library.edition);
for(const n of ['spell-engine/pilot.cjs','../campaign/spell-decision.cjs','../campaign/spell-replay.cjs',
  '../campaign/spell-support.cjs','../campaign/spell-focus.cjs','../campaign/spell-journal.cjs']){
  rules.update(fs.readFileSync(path.join(__dirname,n)));
}
const pin=rules.digest('hex');
const noRoll=()=>assert.fail('Unexpected fresh draw');
function fixture(initial,execute,sceneFor=scene){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-journal-test-'));
  let store;
  function restart(extra={}){
    store?.close();
    store=open(dir);
    return bind({store,play,library,sceneFor,initial,rules:pin,...extra});
  }
  try{
    const writer=restart();
    assert.deepEqual(writer.start(),{revision:0,state:initial});
    execute(writer,restart,()=>store);
  }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
const confirm=(choice,quote)=>({kind:'confirm',choice,quote,replace:quote.replace});
for(const actor of ['hero','ally']){
  test(actor+' · read-only quote, single payment, cold replay and conflicting operations',()=>{
    const {state,other,command,quote}=pilot(actor);
    const before=structuredClone(state);
    fixture(state,(writer,restart,db)=>{
      assert.equal(quote.pool,'slot-1');
      assert.throws(()=>writer.submit(0,op,{...command,quote:{...quote,rank:2}},noRoll));
      assert.deepEqual(writer.resume().state,before);
      const good=writer.submit(0,op,command,noRoll);
      assert.equal(good.revision,1);
      assert.equal(good.state.turn.actions,0);
      assert.equal(good.state.casters[actor].pools['slot-1'].remaining,1);
      assert.deepEqual(good.state.effects.map(e=>e.target),[actor,other]);
      const again=restart();
      assert.deepEqual(again.submit(0,op,command,noRoll),good);
      assert.throws(()=>again.submit(0,op,{...command,replace:2},noRoll));
      assert.throws(()=>again.submit(0,'c'.repeat(32),command,noRoll));
      assert.equal(db().read(play).snapshot.operations.length,1);
      assert.throws(()=>restart({rules:'a'.repeat(64)}).resume(),/history/);
      assert.throws(()=>restart({initial:{...state,revision:9}}).resume(),/history/);
      assert.deepEqual(restart().resume(),good);
      assert.deepEqual(state,before);
    });
  });
  test(actor+' · interrupted SQLite writes, lost result, exact roll tape',()=>{
    const {state,choice,engine}=pilot(actor);
    state.units[actor].hp=3;
    const q={...choice,id:'cure-wounds',targets:[actor]},command=confirm(q,engine.quote(state,q));
    let draws=0;
    const draw=sides=>{assert.equal(sides,8);draws++;return 6};
    fixture(state,(writer,restart,db)=>{
      db().commit=()=>{throw Error('before write')};
      assert.throws(()=>writer.submit(0,op,command,draw),/before write/);
      const w=restart();
      assert.deepEqual(w.resume(),{revision:0,state});
      const impl=db().commit;
      db().commit=(...args)=>{impl(...args);throw Error('lost reply')};
      assert.throws(()=>w.submit(0,op,command,draw),/lost reply/);
      const cold=restart(),got=cold.resume();
      assert.equal(got.state.units[actor].hp,12);
      assert.equal(got.state.casters[actor].pools['slot-1'].remaining,1);
      assert.deepEqual(cold.submit(0,op,command,noRoll),got);
      assert.equal(draws,2); // one discarded before write, one committed, zero on recovery
      assert.deepEqual(db().read(play).snapshot.record.events[0].rolls,[{sides:8,value:6}]);
      const broken=structuredClone(db().read(play));
      broken.snapshot.record.events[0].rolls[0].value=1;
      assert.throws(()=>restart({store:{read:()=>broken}}).resume());
    });
  });
  test(actor+' · actual creator access, measured field and stable concentration',()=>{
    assert.equal(edition,library.edition);
    const area=world.field(yard.field()),engine=create(library,()=>area);
    for(const allowed of [false,true]){
      const {state}=pilot(actor);
      const {sheet,profile,requests:[,resistance]}=example(actor,allowed);
      state.context='field';
      const {id,type,quantity,owner}=sheet.inventory.find(i=>i.type==='mistletoe');
      // The host fixture explicitly stows the shield and holds the owned sprig.
      state.casters[actor]={...profile,components:{armorProficient:true,canSpeak:true,
        freeHands:0,focusTypes:['mistletoe'],items:[{id,type,owner,quantity,held:true}]}};
      fixture(state,(writer,restart)=>{
        if(!allowed){
          assert.throws(()=>engine.quote(state,resistance),/grant/);
          assert.deepEqual(restart().resume(),{revision:0,state});
          return;
        }
        const approved=engine.quote(state,resistance);
        const paid=writer.submit(0,op,confirm(resistance,approved),noRoll);
        assert.equal(paid.state.casters[actor].pools['slot-1'].remaining,2);
        assert.equal(paid.state.effects[0].spell,'resistance');
        assert.deepEqual(restart().resume(),paid);
      },()=>area);
    }
  });
}
test('same phone preview with and without concealed creature, moved target refused',()=>{
  const show=b=>world.preview(b,'hero',yard.area,[],yard.at);
  const view=show(yard.board());
  assert.deepEqual(view,show(yard.board({concealed:false})));
  assert.deepEqual(Object.keys(view).sort(),['cells','ids']);
  assert.equal(view.ids.length,2);assert.equal(view.cells.length,8);
  assert(!JSON.stringify(view).includes('unseen'));
  const b=world.bind(yard.board(),'hero',yard.split,yard.order);
  assert.throws(()=>world.verify(b,yard.board({moved:true}),'hero',yard.split,yard.order));
});
