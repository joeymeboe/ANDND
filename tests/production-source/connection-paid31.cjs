// Compare the authorized public #20 travel checkpoints with the DM writer.
// No browser rerun. Reader history alone determines all projected effects.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {Area:A,AreaPlay:P}=require('../../campaign/game-runtime.cjs');
const {connect,connectPaid}=require('../../campaign/production-world-post.cjs');
const {area:base}=require('../room-layout.cjs');
const {digest,...doc}=structuredClone(base);
doc.journey.events=[{...doc.journey.events[0],at:15}];
const raw=A.pack(doc),area=A.read(raw);
const ref=JSON.parse(fs.readFileSync(path.join(__dirname,'../../evidence/production/20/paid31.json')));
const m=connectPaid(raw),old=connect(A.canonical(base)),hash=v=>A.hash(A.canonical(v));
a.equal(area.digest,ref.area);
a.equal(ref.html,'c3ad5df45f9e1fab49a9447ea386aef56cbb936bddb000cb19bea59feba592fe');
a.equal(ref.transitions.length,10);
const expected=['upper landing','before payment','paid pause','opposite bank','return'];
const seen=new Set();
let denials=0,steps=0,stops=0;
const reject=fn=>{a.throws(fn);denials++};
reject(()=>connect(raw));
reject(()=>connectPaid(A.canonical(base)));
for(const change of [v=>v.revision++,v=>v.journey.events[0].at++,
  v=>v.routes.find(r=>r.id==='link.2').to='south.start',
  v=>v.rooms.find(r=>r.place==='south.porch').level++,
  v=>v.routes.find(r=>r.id==='link.2').back='New exit']){
  const copy=structuredClone(doc);change(copy);reject(()=>connectPaid(A.pack(copy)));
}
function start(lead){
  let s=m.create((lead==='hero'?'a':'b').repeat(24),1832);
  const choices=()=>m.view(s).choices.map((_,i)=>m.request(s,i));
  const supports=(verb,id)=>choices().some(x=>x.body.action.verb===verb&&x.body.action.id===id);
  function send(verb,id){
    const matches=choices().filter(x=>x.body.action.verb===verb&&x.body.action.id===id);
    a.equal(matches.length,1);
    const cmd=matches[0],before=m.save(s);
    const direct=P.step(area,s.reader,cmd.body);
    s=m.step(s,cmd);steps++;
    a.deepEqual(s.reader,direct);
    a.equal(s.reader.actor,lead);a.equal(s.world.actor,lead);
    a.equal(s.reader.at.hero,s.world.place);a.equal(s.reader.at.ally,s.world.place);
    a.equal(s.world.quests.delivery.owner,lead);
    a.equal(s.reader.elapsed,s.world.time);
    a.equal(m.step(s,cmd),s);
    a(!JSON.stringify(m.view(s)).includes('substitute courier'));
    a(!supports('switch'));
    const saved=m.save(s),fresh=connectPaid(raw);
    const restored=fresh.restore(saved.text,saved.head);
    a.deepEqual(restored,s);a.equal(fresh.step(restored,cmd),restored);
    reject(()=>m.restore(saved.text,before.head));
    reject(()=>old.restore(saved.text,saved.head));
    reject(()=>m.step(s,{...cmd,head:hash(cmd)}));
    reject(()=>m.restore(A.canonical({...JSON.parse(saved.text),world:s.world}),saved.head));
    a.deepEqual(m.save(s),saved);
  }
  if(lead==='ally')send('switch');
  function compare(n){
    const q=ref.transitions.filter(r=>r.actor===lead&&r.name===expected[n]);a.equal(q.length,1);
    const [r]=q,saved=m.save(s);
    a.equal(r.hash,hash(s.reader));
    a.equal(r.level,area.rooms.find(x=>x.place===s.world.place).level);
    a.equal(r.place,s.world.place);
    a.equal(r.elapsed,s.world.time);
    a.equal(r.generation,r.revision+1);
    a.equal(r.owner,s.reader.owners['north.ticket']);a.equal(r.revision,s.reader.revision);
    a.deepEqual(r.positions,s.reader.positions);
    a.notDeepEqual(r.positions.hero,r.positions.ally);
    for(const alter of [q=>q.reader.actor=lead==='ally'?'hero':'ally',
        q=>q.reader.positions.hero.q++,q=>q.reader.elapsed++,q=>q.reader.at[lead]='missing',
        q=>q.reader.owners['north.ticket']=r.owner?'other':lead]){
      const q=JSON.parse(saved.text);alter(q);reject(()=>m.restore(A.canonical(q),saved.head));
    }
    seen.add(r.hash);
  }
  return {get s(){return s},send,supports,compare};
}
for(const who of ['hero','ally']){
  const p=start(who);
  p.send('take','north.ticket');p.send('inspect','north.watch');p.send('group');
  p.send('go','north.climb');p.compare(0);
  p.send('go','link.2');p.compare(1);
  p.send('confirm');p.compare(2);stops++;
  a.equal(p.s.reader.trip.left,30);
  a.equal(p.s.world.quests.delivery.state,'active');
  a.equal(p.s.reader.owners['north.ticket'],null);
  p.send('resume','link.2');p.compare(3);
  a.equal(p.s.world.quests.delivery.state,'completed');
  a(!p.supports('go','link.2'));
  p.send('go','south.path');p.send('go','link.1');p.send('confirm');p.compare(4);
  a.equal(p.s.world.ending,'returned');a.equal(p.s.world.results.length,1);
  a.equal(p.s.world.supply.post,1);a(!p.s.world.knowledge.receiver.warning);
  a.equal(p.s.reader.scheduled.length,1);
  const q=start(who);
  q.send('take','north.ticket');q.send('group');q.send('go','north.climb');
  a(!q.supports('go','link.2')); // No known return.
  q.send('go','north.climb');q.send('inspect','north.watch');q.send('go','north.climb');
  q.send('go','link.2');q.send('cancel');
  a.equal(q.s.reader.owners['north.ticket'],who);a.equal(q.s.world.time,0);
  q.send('go','north.climb');q.send('go','link.1');q.send('confirm');
  a.equal(q.s.reader.trip.left,105);
  q.send('resume','link.1');
  a.equal(q.s.world.quests.delivery.state,'failed');a.equal(q.s.world.time,120);
  a.equal(q.s.world.supply.post,0);a(q.s.world.knowledge.receiver.warning);
  q.send('go','link.1');q.send('confirm');
  a.equal(q.s.world.time,240);a.equal(q.s.world.ending,'missed');
  a.equal(q.s.world.results.length,1);a.equal(q.s.reader.owners['north.ticket'],who);
}
a.equal(seen.size,10);
console.log('PASS',seen.size,'browser checkpoints across two previously verified leaders. One-way paid crossing, interrupted once per leader, then gated return.',stops,'early stops.');
console.log('PASS',steps,'writer transitions and fresh restores. Early delivery, cancelled fare, late arrival and single reminder. Both contract owners match. Refusals',denials);
console.log('Public two-region fixture only. No campaign travel grant, device operations, browser rerun or provider use.');
