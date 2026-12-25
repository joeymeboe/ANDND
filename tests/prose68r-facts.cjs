'use strict';
const assert=require('node:assert/strict');
const {interpret}=require('../campaign/interpretation68/index.cjs');
const input=`Room A: Wheelhouse. Two rats attack if the valve is turned.
The copper key under the grate opens the east gate.
It leads to room B.
If a sailor fails a DC 15 Dexterity saving throw, she takes 2d6 + 3 fire damage.
Three worn chairs, a writing desk, several goblins and two longswords lie here.
There are four brinewights nearby.
A chest stands by a table.
Room B: Slip
A blue gate and a red gate flank the ramp.
The gate leads to room A.
A niche holds 25 gp or a potion, but never both.
Do not take the silver key.
Goal: Leave the dock.`;
function citations(r){
  const spans=new Map(r.spans.map(s=>[s.id,s]));
  for(const f of r.facts){
    assert(f.refs.length&&f.ranges.length);
    for(const {ref,start,end} of f.ranges){
      const s=spans.get(ref);
      assert(s&&f.refs.includes(ref)&&start>=0&&end>start&&end<=s.text.length);
    }
    assert.equal(f.ranges.map(x=>spans.get(x.ref).text.slice(x.start,x.end)).join(' '),f.text);
    for(const id of f.links)assert(r.facts.some(x=>x.id===id)||r.candidates.some(x=>x.id===id));
  }
}
const r=interpret(input);
assert(Array.isArray(r.facts),'expose evidence independently from gameplay');
const find=(kind,test=()=>true)=>{const f=r.facts.find(x=>x.kind===kind&&test(x));assert(f,kind+' '+test);return f};
const entity=n=>find('entity',f=>f.name===n);
assert.equal(entity('wharf rat').count,2);
assert.equal(entity('chair').count,3);
assert.equal(entity('writing desk').count,1);
assert.equal(entity('goblin').count,null);
assert.equal(entity('longsword').count,2);
assert.equal(entity('brinewights').count,4);
assert.equal(entity('brinewights').status,'unresolved-only');
for(const n of ['chest','table'])assert(entity(n).choices.length>1);
assert.equal(find('check').stat,'dex');
assert.equal(find('check').dc,15);
assert.equal(find('dice').bonus,3);
assert.equal(find('quantity',f=>f.unit==='gp').value,25);
const fight=find('encounter');
assert(fight.links.includes(entity('wharf rat').id));
assert(fight.links.includes(find('condition',f=>/valve/.test(f.text)).id));
const unlock=find('relation',f=>f.verb==='open');
assert(unlock.links.includes(entity('key').id)&&unlock.links.includes(entity('gate').id));
assert(find('reference',f=>f.to==='b').links.includes(r.candidates.find(c=>c.key==='b').id));
assert(find('reference',f=>f.text==='The gate').status==='held');
assert(find('clause',f=>f.text.includes('25 gp')).alternative);
assert(find('clause',f=>f.text.includes('silver')).negative);
assert(!r.loadable&&!r.candidates.some(c=>c.kind==='action'));
assert(r.placement.facts.length===r.facts.length);
citations(r);
const wrap=interpret('Room A: Steps\nIf the lock breaks, two\nwharf rats attack.\n');
assert(wrap.facts.some(f=>f.kind==='entity'&&f.count===2&&f.refs.length===2));
citations(wrap);
console.log('68r facts',r.facts.length,'references checked',wrap.facts.length);
const outside=interpret(`Room A: Sluice
An iron key lies beneath a stone.
The key opens the grate in room B.
Room B: Intake
Only someone carrying the iron key from room A can raise this grate.
1d4 skeletal guardians attack unless offered 50 gold pieces.
Searching the desk reveals three red gems worth 10 gp each and a silver dagger.
Eight spear-wielding hobgoblins (AC 15, HP 7 each) block the bridge.
On a successful DC 13 Wisdom (Perception) check, a character notices the tripwire.
If anyone crosses it, all creatures within 10 feet must make a DC 12 Dex save or suffer 2d8 cold damage.`);
citations(outside);
const key=outside.facts.find(f=>f.name==='key'&&f.kind==='entity');
assert(outside.facts.some(f=>f.kind==='reference'&&f.area==='b'&&f.links.includes(key.id)));
assert(outside.facts.some(f=>f.countDice&&f.name==='guardian'));
assert(outside.facts.some(f=>f.type==='creature'&&f.count===8&&f.name==='hobgoblin'));
assert(outside.facts.some(f=>f.unit==='gold pieces'&&f.value===50));
assert(outside.facts.some(f=>f.skill==='perception'&&f.dc===13));
assert(outside.facts.some(f=>f.test==='save'&&f.dc===12));
assert(outside.facts.some(f=>f.name==='gem'&&f.count===3));
assert(!outside.loadable);
console.log('68r unfamiliar wording',outside.facts.length,'claims');
const uncertain=interpret('Room A: Ledge\nTwo or three rats watch a hidden trap.\nA DC 16 Arcana check reveals a mark.\nThe chest hides a key.\nA failed save deals 1d6 + 2 acid damage.');
citations(uncertain);
assert(uncertain.facts.some(f=>f.name==='wharf rat'&&f.count===null&&f.countOptions.join(',')==='2,3'&&f.status==='held'));
assert(uncertain.facts.some(f=>f.kind==='state'&&f.state==='hidden'&&f.target));
assert(uncertain.facts.some(f=>f.kind==='check'&&f.skill==='arcana'&&f.dc===16&&f.stat===null));
assert(uncertain.facts.some(f=>f.kind==='damage'&&f.type==='acid'&&f.links.length===1));
assert(!uncertain.facts.some(f=>f.kind==='quantity'&&f.value===2));
console.log('68r quantities and states',uncertain.facts.length,'claims');
