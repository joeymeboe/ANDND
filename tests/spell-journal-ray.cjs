'use strict';
// Keep the fixture owner's tests separate when running this check:
// node --test-name-pattern='ray recovery' tests/spell-journal-ray.cjs
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {spawnSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {load}=require('./spell-levels/2/scorching-ray.cjs');
const {library}=require('./spell-engine/pilot.cjs');
const {p}=require('./spell-world/scenes.cjs');
const ray=require('../campaign/spell-levels/2/scorching-ray.cjs');
const {open}=require('../campaign/session-journal40.cjs');
const {bind}=require('../campaign/spell-journal.cjs');
const play='3'.repeat(32),operation='4'.repeat(32);
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const rules=digest([library.edition,...['spell-levels/2/scorching-ray','spell-world/targets',
  'spell-engine/attacks','spell-engine/rolls','spell-decision','spell-replay','spell-journal']
  .map(file=>fs.readFileSync(require.resolve('../campaign/'+file+'.cjs'),'utf8'))]);
function setup(actor){
  const {initial,sceneFor,engine,command:stale}=load(actor);
  // The first quote predates a movement that keeps the same target and cover.
  initial.units.second.position=p(2,3);
  const quote=engine.quote(initial,stale.choice);
  assert.notEqual(quote.binding,stale.quote.binding);
  const command={...stale,quote};
  const options={initial,sceneFor,handlers:[ray],play,rules,library};
  // Hero hits, misses, then crits. Ally misses all three times.
  const tape=actor==='hero'?[[20,19],[6,3],[6,5],[20,1],[20,20],[6,2],[6,4],[6,1],[6,5]]:
    [[20,1],[20,1],[20,1]];
  const draw=(sides,index)=>{
    assert.equal(sides,tape[index][0]);
    return tape[index][1];
  };
  return {options,command,stale,draw,tape,engine};
}
// Only the disposable writer process exits here, after SQLite has committed
// and before the adapter receives the result. No graceful close or reply.
if(process.argv[2]==='--drop-ray-reply'){
  const {options,command,draw}=setup(process.argv[3]);
  const dir=process.cwd();
  assert.match(path.basename(dir),/^andnd-ray-retry-\w{6}$/);
  const store=open(dir);
  const publish=store.commit;
  store.commit=(...args)=>{
    assert.equal(publish(...args).revision,1);
    process.exit(71);
  };
  bind({...options,store}).submit(0,operation,command,draw);
  assert.fail('Reply unexpectedly returned');
}
for(const actor of ['hero','ally'])test('ray recovery · '+actor,t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-ray-retry-'));
  let store,draws=0;
  const noRoll=()=>{draws++;throw Error('Unexpected fresh draw')};
  const {options,command,stale,draw,tape,engine}=setup(actor);
  try{
    store=open(dir);
    const journal=bind({...options,store});
    const before=journal.start();
    assert.equal(before.revision,0);
    assert.throws(()=>journal.submit(0,operation,stale,noRoll),/confirmation changed/);
    assert.deepEqual(journal.resume(),before);
    assert.deepEqual(store.read(play).snapshot.operations,[]);
    store.close();
    store=null;
    const child=spawnSync(process.execPath,[__filename,'--drop-ray-reply',actor],
      {cwd:dir,encoding:'utf8',timeout:15000});
    assert.equal(child.status,71,String(child.error||child.stderr));
    store=open(dir);
    const cold=bind({...options,store});
    const saved=cold.resume();
    const reference=engine.commit(options.initial,command.choice,command.quote,null,draw);
    assert.deepEqual(saved,{revision:1,state:reference});
    const {state}=saved;
    assert.equal(state.units.first.hp,50);
    assert.equal(state.units.second.hp,actor==='hero'?30:50);
    assert.equal(state.casters[actor].pools['slot-2'].remaining,1);
    assert.equal(state.turn.actions,0);
    assert.deepEqual(state.last.events.map(e=>e.id),['second','first','second']);
    assert.deepEqual(state.last.events.map(e=>e.delta?.damage??0),actor==='hero'?[8,0,12]:[0,0,0]);
    const {snapshot}=store.read(play);
    assert.deepEqual(snapshot.operations,[operation]);
    assert.deepEqual(snapshot.record.events[0].rolls,tape.map(([sides,value])=>({sides,value})));
    assert.deepEqual(cold.submit(0,operation,structuredClone(command),noRoll),saved);
    assert.throws(()=>cold.submit(0,operation,stale,noRoll),/history/);
    assert.throws(()=>cold.submit(0,'5'.repeat(32),command,noRoll),/history/);
    assert.throws(()=>bind({...options,store,rules:digest('different rules')}).resume(),/history/);
    assert.throws(()=>bind({...options,store,handlers:[]}).resume());
    // Break a replay link on a detached read only. Do not alter SQLite.
    const broken=store.read(play);
    broken.snapshot.record.events[0].rolls[0].sides=6;
    assert.throws(()=>bind({...options,store:{read:()=>broken}}).resume(),/segment/);
    assert.equal(draws,0);
    assert.deepEqual(cold.resume(),saved);
    assert.deepEqual(store.read(play).snapshot,snapshot);
    t.diagnostic('rules '+rules+' recovered '+digest(saved));
  }finally{
    store?.close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
});
