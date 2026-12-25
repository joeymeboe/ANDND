'use strict';
// Public synthetic decisions only. The backup tool is copied unchanged next
// to a temporary private directory so even its fixed root is disposable.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {fingerprint}=require('../campaign/rules-expansion/record.cjs');
const {bind}=require('../campaign/session-effects43.cjs');
const {open}=require('../campaign/session-journal40.cjs');
const scope={play:'a'.repeat(32),edition:fingerprint('test-house'),rules:fingerprint('test-rules')};
const other='b'.repeat(32);
const shared={kind:'repeat',cause:'practice',target:'table',audience:['hero','ally'],line:'You tried again.'};
const personal={kind:'once',cause:'clue',target:'hero',audience:['hero'],line:'You saw the mark.'};
const hidden={kind:'once',cause:'timer',target:'table',audience:[],line:null,data:{state:'private'}};
const reward=(kind,target,level=2)=>({
  kind,target,level,cause:'sample-'+level,audience:[target],line:kind+' level '+level,
  ...(kind==='claim'?{data:{pick:'private'}}:{})
});
const history=[
  [personal,shared],
  [reward('earn','hero'),reward('earn','ally')],
  [], // A preview or cancel. Neither actor spends the pending award.
  [reward('claim','hero'),shared],
  [reward('decline','ally'),shared],
  [hidden],
  [reward('earn','hero',3)],
  [reward('claim','hero',3)]
];
const steps=history.map((_,i)=>({revision:i+1,head:fingerprint(['test decision',i+1])}));
function reader(identity=scope){
  return bind(identity,({revision,head})=>{
    assert.equal(head,steps[revision-1].head);
    return history[revision-1];
  });
}
const op=n=>n.toString(16).padStart(32,'0');
const packet=effects=>({play:scope.play,adapter:scope.edition,effects,
  state:{next:effects.revision+1,level:effects.actors.hero.level}});
function cold(record){
  const {revision,snapshot}=record;
  const effects=reader().restore(snapshot.effects,steps.slice(0,revision));
  assert.deepEqual(packet(effects),snapshot);
  return effects;
}
if(process.argv[2]==='--crash'){
  const store=open(process.argv[3]),{revision,snapshot}=store.read(scope.play);
  assert.equal(revision,3);
  const e=reader(),ledger=e.restore(snapshot.effects,steps.slice(0,revision));
  const next=packet(e.append(ledger,steps[revision]));
  if(process.argv[4]==='after')store.commit(scope.play,revision,op(revision+1),next);
  process.exit(0); // Simulated loss immediately before writing or before the reply.
}

function replay(){
  const e=reader(),fresh=e.create(),checkpoints=[fresh];
  for(const step of steps)checkpoints.push(e.append(checkpoints.at(-1),step));
  for(const [n,ledger] of checkpoints.entries()){
    assert.deepEqual(ledger,reader().rebuild(steps.slice(0,n)));
    assert.deepEqual(reader().restore(JSON.parse(JSON.stringify(ledger)),steps.slice(0,n)),ledger);
  }
  const [,,earned,cancelled,claimed,declined,unseen,,final]=checkpoints;
  assert.deepEqual(e.project(fresh,'ally'),{level:1,pending:[],journal:[]});
  assert.deepEqual(e.project(cancelled,'hero'),e.project(earned,'hero'));
  assert.deepEqual(e.project(earned,'hero').pending,[2]);
  assert.deepEqual(e.project(claimed,'hero').pending,[]);
  assert.equal(e.project(claimed,'hero').level,2);
  assert.deepEqual(e.project(claimed,'ally'),{
    level:1,pending:[2],journal:[shared.line,'earn level 2',shared.line]
  });
  assert.equal(e.project(declined,'ally').level,1);
  assert.deepEqual(e.project(declined,'ally').pending,[]);
  assert.deepEqual(e.project(unseen,'hero'),e.project(declined,'hero'));
  assert.deepEqual(e.project(final,'ally'),e.project(declined,'ally'));
  assert.equal(e.project(final,'hero').level,3);
  assert.equal(e.project(final,'hero').journal.filter(line=>line==='claim level 2').length,1);
  assert.ok(!JSON.stringify(e.project(final,'hero')).includes('private'));
  assert.equal(new Set(final.events.map(x=>x.id)).size,final.events.length);
  assert.equal(final.events.filter(x=>x.kind==='repeat').length,3);
  for(const identity of [{play:other},{edition:fingerprint('v2')},{rules:fingerprint('rules2')}]){
    const f=reader({...scope,...identity});
    assert.throws(()=>f.restore(final,steps));
    assert.throws(()=>f.project(final,'ally'));
    const ids=new Set(f.rebuild(steps).events.map(x=>x.id));
    assert.ok(final.events.every(x=>!ids.has(x.id)));
  }
  assert.throws(()=>{final.events[0].audience.push('ally')});
  assert.throws(()=>{final.events.at(-1).data.pick='forged'});
  assert.throws(()=>e.project(final,'unknown'));
  assert.throws(()=>e.project(structuredClone(final),'hero'));
  assert.throws(()=>e.append(claimed,steps[3]));
  assert.throws(()=>e.append(fresh,{...steps[0],claim:'spoofed'}));
  assert.throws(()=>e.append(structuredClone(fresh),steps[0]));
  assert.throws(()=>e.restore(final,steps.slice(1)));
  assert.throws(()=>e.restore(final,steps.slice(0,-1)));
  assert.throws(()=>e.restore(final,steps.map((s,i)=>i===2?{...s,head:fingerprint('changed')}:s)));
  for(const mutate of [
    x=>x.format++,x=>x.revision++,x=>x.chain=fingerprint('fake'),x=>x.events.reverse(),
    x=>x.events[0].audience.push('ally'),x=>x.events[0].cause='different',
    x=>x.events.at(-1).data.pick='other',x=>x.actors.ally.level=3,x=>x.events.pop()
  ]){
    const altered=structuredClone(final);
    mutate(altered);
    assert.throws(()=>e.restore(altered,steps));
  }
  const earn=reward('earn','hero'),claim=reward('claim','hero');
  for(const rows of [
    [claim],[earn,earn],[earn,claim,claim],[earn,reward('claim','ally')],
    [earn,reward('claim','hero',3)],[earn,{...claim,cause:'wrong'}],
    [earn,reward('decline','hero'),claim],[reward('earn','ally',3)],
    [personal,personal],[personal,{...personal,kind:'repeat'}],
    [{...personal,audience:['hero','hero']}],[{...shared,audience:['stranger']}],
    [{...earn,audience:['ally']}],[{...hidden,line:'private'}],[{...personal,level:3}],
    [{...shared,kind:'unknown'}],[{...shared,operation:op(5)}]
  ]){
    assert.throws(()=>bind(scope,({revision})=>[rows[revision-1]]).rebuild(steps.slice(0,rows.length)));
  }
  assert.throws(()=>bind(scope,()=>[shared,shared]).rebuild(steps.slice(0,1)));
  assert.throws(()=>bind(scope,()=>[]).rebuild([steps[0],{...steps[0],revision:2}]));
  assert.throws(()=>bind(scope,()=>[]).restore(final,steps));
  // A change in a decision without effects must still break the history.
  const empty=bind(scope,()=>[]),different=[...steps];
  different[2]={...steps[2],head:fingerprint('different preview')};
  assert.throws(()=>empty.restore(empty.rebuild(steps),different));
  console.log('PASS deterministic replay, two actors, private effects, three distinct repetitions, earnings, claims, decline and forged-record refusals.');
}

async function journal(){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-effects43-'));
  const campaign=path.join(root,'campaign'),folder=path.join(root,'private','host');
  let store,copy;
  try{
    fs.mkdirSync(campaign);
    fs.mkdirSync(path.dirname(folder),{mode:0o700});
    for(const name of ['session-backup40.cjs','session-journal40.cjs'])
      fs.copyFileSync(path.join(__dirname,'../campaign',name),path.join(campaign,name));
    const backup=require(path.join(campaign,'session-backup40.cjs'));
    const e=reader(),old={play:other,adapter:fingerprint('prior fixture'),state:{next:8}};
    store=open(folder);
    store.create(other,old);
    let ledger=e.create();
    store.create(scope.play,packet(ledger));
    for(const step of steps.slice(0,3)){
      ledger=e.append(ledger,step);
      store.commit(scope.play,step.revision-1,op(step.revision),packet(ledger));
    }
    store.close();
    for(const when of ['before','after']){
      const child=spawnSync(process.execPath,[__filename,'--crash',folder,when],{stdio:'pipe'});
      assert.equal(child.status,0,child.stderr.toString());
      store=open(folder);
      if(when==='after')ledger=e.append(ledger,steps[3]);
      assert.deepEqual(cold(store.read(scope.play)),ledger);
      if(when==='before')store.close();
    }
    assert.deepEqual(cold(store.commit(scope.play,3,op(4),packet(ledger))),ledger);
    assert.throws(()=>store.commit(scope.play,3,op(5),packet(ledger)));
    const next=e.append(ledger,steps[4]);
    assert.throws(()=>store.commit(scope.play,4,op(4),packet(next)));
    assert.deepEqual(cold(store.read(scope.play)),ledger);
    for(const step of steps.slice(4)){
      ledger=e.append(ledger,step);
      store.commit(scope.play,step.revision-1,op(step.revision),packet(ledger));
    }
    assert.throws(()=>store.commit(scope.play,3,op(4),packet(ledger)));
    const receipt=await backup.backup('private/host','effects');
    assert.deepEqual(await backup.restore('effects','private/restored'),receipt);
    copy=open(path.join(root,'private','restored'));
    for(const db of [store,copy]){
      assert.deepEqual(cold(db.read(scope.play)),e.rebuild(steps));
      assert.deepEqual(db.read(other),{revision:0,snapshot:old});
    }
    console.log('PASS SQLite snapshot and receipt, two process interruptions, lost reply, stale writes, operation reuse, separate older fixture and independent backup restore.');
  }finally{
    copy?.close();store?.close();
    fs.rmSync(root,{recursive:true,force:true});
  }
}
replay();
journal().catch(err=>{console.error(err);process.exitCode=1});
