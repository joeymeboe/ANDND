// Rebuild the measured world, reader and SQLite store independently on
// either side of both lost replies. Use the public test encounters only.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {createHash}=require('node:crypto');
const {build}=require('./spell-world/encounter.cjs');
const {library}=require('./spell-engine/pilot.cjs');
const {changes}=require('../campaign/spell-world/encounter.cjs');
const {bind}=require('../campaign/spell-journal.cjs');
const {open}=require('../campaign/session-journal40.cjs');
const hash=createHash('sha256').update(library.edition);
for(const file of [__filename,'./spell-world/encounter.cjs','../campaign/spell-world/encounter.cjs',
  '../campaign/spell-session.cjs','../campaign/spell-journal.cjs','../campaign/spell-decision.cjs',
  '../campaign/spell-replay.cjs','../campaign/spell-levels/2/scorching-ray.cjs'])
  hash.update(fs.readFileSync(require.resolve(file)));
const rules=hash.digest('hex'),play='d'.repeat(32);
const never=()=>assert.fail('unexpected roll');
function trial(mode,actor,rank){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-spell-encounter-'));
  let store,writer,reader,current;
  function reopen(){
    store?.close();
    const world=build(mode,actor,rank);
    reader=world.reader;
    store=open(dir);
    writer=bind({store,play,library,initial:world.initial,session:reader,rules});
  }
  function step(verb,draw=never){
    const menu=reader.menu(current,play),revision=current.revision;
    assert.deepEqual(Object.keys(JSON.parse(JSON.stringify(menu))).sort(),['actions','stamp']);
    for(const action of menu.actions)assert.deepEqual(Object.keys(action).sort(),['id','label','verb']);
    assert.match(menu.actions[0].label,/Guardian and Shade/);
    assert.doesNotMatch(JSON.stringify(menu),/encounter|binding|sceneStamp|ticket|"guardian"|"shade"/);
    const id=menu.actions.find(a=>a.verb===verb).id;
    const command=menu.resolve(menu.stamp,id);
    const key=(revision+1).toString(16).padStart(32,'0');
    const saved=writer.submit(revision,key,command,draw);
    reopen();
    current=writer.resume();
    assert.deepEqual(current,saved);
    assert.deepEqual(writer.submit(revision,key,command,never),current);
    assert.throws(()=>writer.submit(revision,'f'.repeat(32),command,never));
    assert.throws(()=>reader.menu(current,play).resolve(menu.stamp,id));
  }
  try{
    reopen();current=writer.start();
    const before=changes(current.state),slots=before.slots.slice();
    step('ability');
    assert.deepEqual(changes(current.state),before);
    const dice=[[20,1],...Array.from({length:rank},()=>[[20,15],[6,3],[6,2]]).flat()];
    let cursor=0;
    step('confirm',sides=>{
      const [d,result]=dice[cursor++];
      assert.equal(sides,d);
      return result;
    });
    assert.equal(cursor,dice.length);
    const delta=changes(current.state);
    const hp=mode==='board'?[delta.hp.guardian,delta.hp.shade]:delta.hp;
    assert.deepEqual(hp,rank===2?[45,45]:[35,30]);
    slots[rank-1]--;
    assert.deepEqual(delta.slots,slots);
    assert.equal(delta.actor,actor);
    assert(mode==='board'?delta.action===false:delta.used===true);
    const {operations,record}=store.read(play).snapshot;
    assert.equal(operations.length,2);
    assert.deepEqual(record.events.map(e=>e.rolls.map(r=>[r.sides,r.value])),[[],dice]);
    return {actor,rank,hp,slots,draws:cursor};
  }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
for(const actor of ['hero','ally'])for(const rank of [2,7]){
  const board=trial('board',actor,rank);
  assert.deepEqual(trial('room',actor,rank),board);
  console.log(JSON.stringify(board));
}
