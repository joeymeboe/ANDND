// Offline public maps and invented story only. Compare checkpoints at each
// transition with an independent restore of both the reader and projection.
'use strict';
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {Area:A,AreaPlay:P,AreaStore:V}=require('../campaign/game-runtime.cjs');
const {connect}=require('../campaign/production-world-post.cjs');
const doc=readFileSync(join(__dirname,'../evidence/production/06/Post-Road.andnd'),'utf8');
const area=A.read(doc);
let denied=0,steps=0;
const reject=f=>{assert.throws(f);denied++};
const m=connect(doc);
function play(id){
  let s=m.create(id.repeat(24),29);
  const v=()=>m.view(s);
  function match(prefix){
    const a=v().choices;
    const matches=a.filter(x=>x.startsWith(prefix));
    assert.equal(matches.length,1,'Ambiguous or missing choice '+prefix);
    return m.request(s,a.indexOf(matches[0]));
  }
  function send(prefix){
    const cmd=match(prefix),before=s;
    const result=P.step(area,s.reader,cmd.body);
    const prior=m.save(s);
    s=m.step(s,cmd);
    assert.deepEqual(s.reader,result);
    assert.equal(s.reader.elapsed,s.world.time);
    assert.equal(s.reader.at.hero,s.reader.at.ally);
    assert.equal(s.reader.at.hero,s.world.place);
    assert.equal(s,m.step(s,cmd));
    assert.deepEqual(m.save(before),prior);
    const saved=m.save(s),independent=connect(doc);
    const restored=independent.restore(saved.text,saved.head);
    assert.deepEqual(restored,s);
    assert.deepEqual(independent.view(restored),v());
    assert.equal(independent.step(restored,cmd),restored);
    reject(()=>m.restore(saved.text,prior.head));
    reject(()=>m.step(s,{...cmd,choice:100}));
    reject(()=>m.step(s,{...cmd,body:{...cmd.body,head:cmd.body.head+1}}));
    reject(()=>m.step(s,{...cmd,head:prior.head,actor:'ally'}));
    assert.equal(v().journey.length,s.reader.history.length);
    assert(!JSON.stringify(v()).includes('substitute courier'));
    assert(!v().choices.some(t=>/Travel for|Hand in|Report back|late slip/.test(t)));
    steps++;
    return cmd;
  }
  async function backup(){
    const slot={area,play:s.reader,board:null,draft:''};
    V.inspect(slot,true);
    const restored=await V.restore(await V.backup(slot),undefined,[area]);
    assert.deepEqual(restored,slot);
    const saved=m.save(s);
    assert.deepEqual(m.restore(A.canonical({...JSON.parse(saved.text),reader:restored.play}),saved.head),s);
  }
  return {send,v,match,backup,get s(){return s}};
}
function at(x,n,where){
  assert.equal(x.s.reader.elapsed,n);
  assert.equal(x.s.world.place,where);
  assert.equal(x.s.reader.at.hero,where);
}
function finished(x,n,ending){
  at(x,n,'north.start');
  assert.equal(x.s.world.ending,ending);assert.equal(x.s.world.results.length,1);
  assert.deepEqual(x.s.world.results[0].audience,['hero','ally']);
  assert(x.v().ending);
  assert.deepEqual(x.v().choices,[]);
  assert.deepEqual(x.s.reader.scheduled.map(e=>e.id),['bell','merchant','change']);
  assert.equal(x.s.world.events.length,3);
  reject(()=>m.request(x.s,0));
}
(async()=>{
  reject(()=>connect(doc.replace('The Post Road','The Altered Road')));
  const x=play('a');
  const first=x.send('Travel together');
  x.send('Take pass');
  x.send('Stairs up');
  assert(!x.v().choices.some(l=>l.includes('lift')));
  x.send('Stairs down');x.send('Check');
  reject(()=>m.step(x.s,first));
  x.send('Stairs up');x.send('Board the lift');
  assert(x.s.reader.pending);assert.deepEqual(x.v().bag,['Pass']);
  await x.backup();x.send('Cancel');assert.deepEqual(x.v().bag,['Pass']);
  x.send('Board');x.send('Board');
  at(x,45,'south.porch');assert.deepEqual(x.v().bag,[]);
  assert.equal(x.s.world.quests.delivery.state,'completed');
  assert(!x.v().choices.some(l=>l.includes('lift')));
  x.send('Go inside');x.send('Cross back');x.send('Cross back');
  at(x,60,'south.start');assert.equal(x.s.reader.trip.left,105);
  assert.deepEqual(x.s.world.events.map(e=>e.status),['skipped','skipped']);
  assert.equal(x.s.world.supply.post,1);assert(!x.s.world.knowledge.receiver.warning);
  await x.backup();x.send('Continue');finished(x,165,'returned');await x.backup();
  const y=play('b');
  y.send('Travel');y.send('Check');y.send('Cross the bridge');y.send('Cross the bridge');
  at(y,60,'north.start');
  assert.equal(y.s.world.quests.delivery.state,'active');
  assert.equal(y.s.world.supply.post,0);
  assert.deepEqual(y.s.world.events.map(e=>[e.id,e.at,e.status]),[['send',60,'applied'],['log',60,'applied']]);
  assert(y.s.world.flags.notified);assert.equal(y.s.world.knowledge.receiver.warning.via,'report');
  assert(!y.s.world.knowledge.hero.warning&&!y.s.world.knowledge.ally.warning);
  await y.backup();y.send('Continue');at(y,120,'south.start');
  assert.equal(y.s.world.quests.delivery.state,'failed');assert.equal(y.s.world.ending,null);
  y.send('Cross back');y.send('Cross back');finished(y,240,'missed');await y.backup();
  const z=play('c');
  z.send('Travel');z.send('Check');z.send('Cross the bridge');z.send('Cross the bridge');z.send('Turn back');
  at(z,120,'north.start');assert(!z.s.world.ending);assert(!z.s.world.flags.delivered);
  assert.equal(z.s.world.quests.delivery.state,'active');
  z.send('Cross the bridge');z.send('Cross the bridge');z.send('Cross back');z.send('Cross back');
  finished(z,360,'missed');assert.equal(z.s.world.supply.post,0);
  const saved=m.save(z.s);
  for(const tamper of [s=>s.basis='other',s=>s.reader.elapsed++,s=>s.reader.scheduled.pop(),
      s=>s.reader.at.ally='south.start',s=>s.reader.history[2].action.id='link.2',
      s=>s.reader.owners['north.ticket']=null,s=>s.world=z.s.world]){
    const bad=JSON.parse(saved.text);tamper(bad);reject(()=>m.restore(A.canonical(bad),saved.head));
  }
  reject(()=>m.restore(saved.text,x.s.head));
  reject(()=>m.view(structuredClone(x.s)));
  console.log('PASS public Post Road + original courier quest. Same authoritative reader, four rooms, two regions, two directions on foot, one-way fare once.');
  console.log('PASS 45 s arrival avoided dispatch. Home at 165 s. Departure cancelled before payment. Safe return required.');
  console.log('PASS equal-time dispatch and report at 60 s, supply spent once, both travelers excluded from remote claim. Shift change at 120 s precedes hand-in. Home at 240 s.');
  console.log('PASS interruption and return at 120 s preserved active goal. Second trip ended at 360 s. Three histories, two endings.');
  console.log('PASS',steps,'paired transitions, restored prefixes, duplicate acknowledgements, 5 backup round trips,',denied,'refusals.');
  console.log('LIMIT one pinned public area with an invented mission. Grouped travel, fixed leader, replay-only desktop projection. No campaign, provider or device.');
})().catch(e=>{console.error(e);process.exitCode=1});
