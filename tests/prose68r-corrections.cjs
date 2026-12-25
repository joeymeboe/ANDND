'use strict';
const assert=require('node:assert/strict');
const {interpret}=require('../campaign/interpretation68/index.cjs');
const input=`Room A: Vault. Three wounded
hobgoblins lurk in the alcove, but never approach.
Two chests
Five skeletons (AC 12, HP 4) stand guard.
A round table seats six people.
A ten gallon barrel stands beside a six person bench.
Two or three statues. Four to six trolls.
A sentry might call three wolves.
Two daggers lie under a cloth, and a failed check triggers a curse.
Door arch: Loft or Sea
Door arch: Sea or Loft
If the mirror shatters, the roof
collapses.
If the mirror shatters, the roof collapses.
If the mirror shatters, the well freezes.
Room B: Canal
Door arch: Sea or Loft`;
const r=interpret(input),entities=r.candidates.filter(c=>c.kind==='entity');
const slice=ranges=>ranges.map(x=>r.spans.find(s=>s.id===x.ref).text.slice(x.start,x.end)).join(' ');
for(const [name,count] of [['hobgoblin',3],['chest',2],['skeleton',5],['dagger',2]]){
  const c=entities.find(x=>x.name===name);
  assert(c&&c.evidenceOnly&&c.count===count&&c.area==='a',name);
  assert(r.placement.labels.includes(c));
  assert.equal(slice(c.nameRanges),name+'s');
  assert.equal(slice(c.ranges),r.facts.find(f=>f.id===c.clause).text);
  assert.deepEqual(c.ranges.map(x=>x.ref),c.refs);
  assert.equal(r.facts.find(f=>f.id===c.fact).candidate,c.id);
}
assert.equal(entities.find(c=>c.name==='hobgoblin').refs.length,2);
assert(!entities.some(c=>['statue','troll','wolf','barrel','trestle bench'].includes(c.name)));
assert(!r.facts.some(f=>f.kind==='quantity'&&f.unit==='round'));
assert(!r.facts.some(f=>['barrel','trestle bench'].includes(f.name)&&f.count>0));
assert(!r.loadable&&!r.candidates.some(c=>c.kind==='action'));
const doors=r.questions.filter(q=>q.reason.includes('door arch'));
assert.deepEqual(doors.map(q=>q.refs.length),[2,1]);
const outcomes=r.questions.filter(q=>q.reason==='Bind conditional outcome');
assert.deepEqual(outcomes.map(q=>[q.refs.length,q.claims.length]),[[3,2],[1,1]]);
assert(r.questions.some(q=>q.reason.includes('stat block')));
console.log('Cited counts, capacities, partial effects, stat review and scoped decisions passed.');
const risky=interpret('Room C: A DC 12 check reveals the tunnel?');
assert(risky.questions.some(q=>q.refs.includes(risky.spans[0].id))&&!risky.pack);
