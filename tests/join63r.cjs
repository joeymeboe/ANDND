'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {stage}=require('../campaign/import63r/index.cjs');
const {run}=require('../campaign/import63r/cli.cjs');
const {reconcile,reachable}=require('../campaign/reconciliation69/index.cjs');
const {model,replay}=require('../campaign/playtesting70/index.cjs');
const sample=require('./join63r-input.json');
const edit=fn=>{const input=structuredClone(sample);fn(input);return input};
const answer=r=>[{key:r.decisions.packets.find(p=>p.ids.includes('batch')).key,choice:'approve',reviewer:'disposable-control'}];
const first=stage(sample);
assert.equal(first.joint.inferences[0].choice,'rise');
assert.equal(first.joint.routes.filter(r=>r.support.kind==='stair').length,2);
assert.equal(first.holds.length,1);
assert(!first.pack);
assert.equal(first.decisions.packets[0].ids[0],'batch');
assert(!sample.plan.stairs[1].id);
const positive=stage(sample,{answers:answer(first)});
assert.equal(positive.status,'staged',JSON.stringify(positive.holds));
assert(!reachable(positive.geometry).some(a=>a[0]==='tower'));
assert.equal(reachable(positive.geometry,['zinc-key']).length,4);
const game=model(positive.pack),initial=game.reader.start({seed:11});
const [out,back]=positive.pack.links,[search]=positive.pack.gameplay.actions;
assert(!game.reader.view(initial).actions.some(a=>a.id===out.id));
assert.throws(()=>game.reader.act(initial,out.id));
assert.doesNotMatch(JSON.stringify(game.reader.view(initial)),/locker|yields|3 ammo|lamp flickers/i);
const journey=replay(game,{seed:11,ids:[search.id,'zinc-key',out.id,back.id,out.id,'goal']});
assert.deepEqual(journey.checkpoints.map(c=>c.area),['dock','dock','dock','tower','dock','tower','tower']);
assert.equal(journey.s.mode,'complete');
assert.equal(journey.s.actors[0].ammo,initial.actors[0].ammo+3);
assert.equal(positive.coverage.runs[0].unknown,0);
assert.deepEqual(positive.coverage.missing.actions,[]);
assert.equal(stage(sample,{ledger:positive.decisions.ledger}).decisions.counts.reused,1);
console.log('Verified crossing, save/replay, visibility, key and search',positive.coverage.actions);
function held(fn,reason){
  const input=edit(fn);
  const r=stage(input,{ledger:positive.decisions.ledger});
  assert(!r.pack&&!r.decisions.accepted.some(a=>a.id==='batch'));
  assert(r.holds.some(h=>reason.test(h.reason)),JSON.stringify(r.holds));
  return r;
}
held(i=>i.documents={s1:'a'.repeat(64)},/Stale text/);
held(i=>i.geometryPin='0'.repeat(64),/Stale map/);
held(i=>i.plan.stairs[0].derivedFrom=['text'],/Copied/);
held(i=>i.plan.stairs[0].direction='in',/incompatible|independent/);
held(i=>i.source=i.source.replace(' requires zinc-key',''),/Gate/);
held(i=>i.source=i.source.replace('Take zinc key.','Secret: Take zinc key.'),/prose|binding|Unbound|private|mechanic|unsupported|Unrecognized|review/i);
held(i=>i.sheet.points[5]=[0,0],/differs/);
held(i=>i.source=i.source.replace('Door to dock.',''),/independent/);
held(i=>i.source=i.source.replace('Door to dock.','Door to dock.\nDoor to dock.'),/independent/);
held(i=>i.options.protected[0].allowed=true,/collision/);
assert.throws(()=>stage(edit(i=>i.source+='\n'),{answers:answer(first)}),/stale/);
const multi=held(i=>{
  i.source='Room a: Gate\nDoor to Store.\nRoom b: Store\nRoom a: High Gate';
  i.sections={1:'dock',3:'dock',4:'tower'};
  i.places=[{key:'a',name:'Gate',floor:'dock',at:[0,0]},{key:'b',name:'Store',floor:'dock',at:[0,1]},
    {key:'a',name:'High Gate',floor:'tower',at:[0,0]}];
},/one area/);
assert.equal(new Set(multi.joint.areas.map(a=>a.place.id)).size,3);
assert.equal(multi.joint.routes[0].support.kind,'adjacent');
const tie=held(i=>{
  i.plan.floors.push({id:'hold',layer:3,height:2,rows:['..'],marks:{light:[0,0]}});
  i.plan.stairs.push({id:'down',at:['hold',0,0],direction:'both',feet:10});
  i.source+='\nDoor to hold.\nRoom hold: Cellar\nDoor to tower.';
},/Unresolved landing/);
assert.deepEqual(tie.joint.inferences[0].alternatives,['rise','down']);
assert.equal(tie.joint.inferences[0].choice,undefined);
const pin=tie.decisions.packets.find(p=>p.candidates.length===2);
assert(pin);
console.log('Stale versions, dependent evidence, directions, protected actions, adjacency, repeated keys, two alternatives');
// Two equally short unlabelled physical options remain for each transfer.
// Only the two independently witnessed directions discriminate between them.
const paired=edit(i=>{
  i.plan.floors.push(...['shed','gate'].map((id,j)=>({id,layer:j+3,height:j+2,rows:['..'],marks:{light:[0,0]}})));
  for(const [id,level,x] of [['walk','tower',1],['walk','shed',0],['down','shed',1],[null,'gate',0]])
    i.plan.stairs.push({id,at:[level,0,x],direction:'both',feet:10});
  i.source+='\nDoor to shed.\nRoom shed: Shed\nPlayer: The roof leaks.\nDoor to tower.\nDoor to gate.\nRoom gate: Gate\nPlayer: The sky clears.\nDoor to shed.';
});
assert(reconcile(paired.plan,paired.options).holds.some(h=>h.reason==='ambiguous stair'));
const connected=stage(paired);
assert.deepEqual(connected.joint.inferences.map(r=>r.physical.length),[2,2]);
assert.deepEqual(connected.joint.inferences.map(r=>r.choice),['rise','down']);
assert.deepEqual(connected.geometry.holds,[]);
assert.deepEqual(connected.holds,[{reason:'Batch approval required'}]);
const atlas={plan:{version:1,feet:5,entry:['dock',0,0],floors:[sample.plan.floors[0]]},
  holds:[],sheets:[{id:'dock',source:{sha256:'b'.repeat(64),page:1},holds:[],
    calibration:{grid:{x:0,y:0,dx:10,dy:10,cols:2,rows:1},feet:5,holds:[]},
    surface:{rows:['..'],walls:[],evidence:{coveragePct:[[100,100]],centerPct:[[100,100]],conflictPct:[[0,0]]}},
    passages:{doors:[]}}]};
const observed={atlas,source:'Room dock: Dock\nPlayer: The pier sways.\nGoal: Wait.',sheet:{id:'rain',title:'Rain',points:{3:[0,0]}}};
const fresh=stage(observed);
assert.equal(fresh.geometry.walkable.length,2);
assert.deepEqual(fresh.holds,[{reason:'Batch approval required'}]);
assert(stage({...observed,atlasDocuments:{dock:'s1'}}).holds.some(h=>h.reason.includes('versions')));
assert(stage({...observed,atlas:{...atlas,holds:['unmeasured']}}).holds.some(h=>h.reason==='Atlas hold'));
console.log('Two otherwise ambiguous stair pairs, atlas adapter and mismatched atlas version');
const lock=edit(f=>{
  f.source=f.source.replace('Door to tower requires zinc-key.','Goal: Light the beacon.\nDoor to tower requires zinc-key.')
    .replace('\nDoor to dock.\nGoal: Light the beacon.','');
  f.plan.stairs[0].direction='out';f.plan.stairs[1].direction='in';
  f.sheet.points[5]=[0,0];delete f.sheet.points[9];
});
const dir=fs.mkdtempSync(path.resolve('private','join63r-'));
const file=n=>path.join(dir,n);
const write=(n,x)=>fs.writeFileSync(file(n),JSON.stringify(x),{mode:0o600});
try{
  for(const [name,input] of Object.entries({good:sample,lock})){
    write(name+'.json',input);
    const call=(step,...approval)=>run(stage,[file(name+'.json'),file(name+step),file('history'),...approval]);
    const proposal=call('proposed');
    assert.equal(proposal.history.open.counts.held,1);
    write(name+'-answer.json',answer(proposal));
    const fresh=call('approved',file(name+'-answer.json'));
    assert.equal(fresh.history.checks.counts.verified,1,JSON.stringify(fresh.history));
    const repeat=call('repeat');
    assert.equal(repeat.history.checks.counts.verified,2);
    assert.equal(repeat.history.checks.counts.reused,1);
    assert.equal(repeat.decisions.counts.reused,1);
    assert.equal(repeat.decisions.counts.fresh,0);
    assert.deepEqual(fresh.coverage,repeat.coverage);
    assert.equal(!!repeat.pack,name==='good');
    if(name==='good'){
      const again=call('carry');
      assert.equal(again.history.checks.counts.carried,1);
      assert.equal(again.history.checks.counts.decisions,0);
    }
    if(name==='lock'){
      assert(!fs.existsSync(file('lockrepeat/pack.json')));
      assert.equal(repeat.history.open.counts.held,1);
      assert.equal(repeat.coverage.regressions[0].code,'stranded');
      assert.equal(fresh.history.checks.issues[0].replayed,1);
    }
    console.log(name,repeat.status,repeat.coverage.actions,repeat.coverage.regressions.map(r=>r.code),
      repeat.history.checks.counts);
  }
}finally{fs.rmSync(dir,{recursive:true,force:true})}
