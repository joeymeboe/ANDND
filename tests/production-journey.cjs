'use strict';
// Compare uninterrupted and cold journeys in the current public engine.
// The frozen browser payload has a separate runner and separate evidence.
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const fs=require('node:fs'),path=require('node:path');
const {Area,AreaPlay:P,AreaStore:V}=require('../campaign/game-runtime.cjs');
const {floodgate,journey,memory}=require('../campaign/autoplay-linked.cjs');
const hash=x=>createHash('sha256').update(x).digest('hex');
const root=path.resolve(__dirname,'..');
function inputs(){
  const files=['campaign/game-runtime.cjs','campaign/autoplay-linked.cjs','campaign/autoplay.cjs',
    'campaign/lockhouse-map.json','campaign/lockhouse-story.json','tests/production-journey.cjs',
    ...['area','area-store','area-play','area-dm','dm-rules','dm-narrator','player-content',
      'dm-tactics','dm-link','characters','spell-data',
      'spell-practice','square','square-map','tactics','tactics-map'].map(x=>'game/'+x+'.js')];
  return hash(JSON.stringify(files.map(f=>[f,hash(fs.readFileSync(path.join(root,f)))])));
}
async function run(){
  const build=inputs(),area=floodgate();
  console.log('Engine input SHA-256',build);
  console.log('Public fixture digest',area.digest);
  const snapshots=new Map();
  const options={area,ending:'spillway',retreat:true,detour:true,companion:true};
  const expected=journey(7,{...options,observe(slot){
    const board=slot.board;
    if(board?.walk&&!snapshots.has('walk'))snapshots.set('walk',slot);
    if(board?.battle?.aim&&!snapshots.has('aim'))snapshots.set('aim',slot);
    if(slot.play.pending?.action.verb==='finish')snapshots.set('ending',slot);
  }});
  const cold=journey(7,{...options,cold:true});
  assert.deepEqual(expected.slot,cold.slot);
  assert.deepEqual(expected.actions,cold.actions);
  assert.equal(cold.actions.length,cold.restarts.length);
  assert.equal(cold.board.itemOwner,'ally');
  assert.equal(cold.board.arrivals,6);
  assert.deepEqual(cold.board.effects.map(e=>e.outcome),['withdrawal','victory','victory']);
  assert.equal(cold.slot.play.history.filter(e=>e.action.verb==='victory').length,1);
  assert.equal(cold.slot.play.ending,'spillway');
  console.log('PASS alternate route with withdrawal, companion carrier, six crossings, two victories and',
    cold.actions.length,'identical transitions across cold restarts');

  assert.deepEqual([...snapshots.keys()].sort(),['aim','ending','walk']);
  const pass=V.code()+V.code();
  for(const [type,slot] of snapshots){
    const raw=await V.backup(slot,pass);
    const restored=await V.restore(raw,pass,[area]);
    assert.deepEqual(restored,slot);
    if(type==='ending'){
      await assert.rejects(V.restore(raw,pass,[]));
      const altered=structuredClone(restored);
      altered.play.pending.label='Other';
      assert.throws(()=>V.inspect(altered,true));
      const disk=memory(),v=V.open(disk);
      v.commit(V.add(v.data,restored));
      const cmd=P.request(area,v.current.play,{verb:'confirm'});
      v.send(cmd);
      const head=v.revision,done=v.current;
      assert.equal(done.play.ending,'spillway');
      const rows=[disk.read(0),disk.read(1)];
      const newest=rows.findIndex(row=>JSON.parse(row).generation===head);
      assert(newest>=0);
      assert(disk.write(newest,rows,rows[newest].slice(0,-1)));
      const recovered=V.open(disk);
      assert(recovered.recovered);
      assert.deepEqual(recovered.current,slot);
      recovered.send(cmd);recovered.send(cmd);
      assert.deepEqual(V.open(disk).current,done);
    }
  }
  console.log('PASS movement, targeting and pending ending encrypted restores, mismatched content and forged choice refused, torn confirmation recovered once');
  const failure=journey(7,{area,wait:true});
  assert.equal(failure.board.outcome,'defeat');
  assert.equal(failure.slot.play.ending,null);
  assert.equal(failure.slot.play.cleared,false);
  const before=Area.canonical(failure.slot);
  assert.throws(()=>failure.send({kind:'engage'}));
  failure.reload();
  assert.equal(Area.canonical(failure.slot),before);
  console.log('PASS defeat survived cold reload, no false completion or duplicate encounter');
  assert.equal(inputs(),build,'Public engine changed during the run');
}
run().catch(e=>{console.error(e);process.exitCode=1});
