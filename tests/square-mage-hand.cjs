'use strict';
// Public Beacon Watch only. Telemetry, model calls and player saves are unused.
const assert=require('node:assert/strict');
const {Square:S,DMTactics:D}=require('../campaign/game-runtime.cjs');
const doc=require('../campaign/square.json');
const cast={kind:'mage-hand'};
const enter=(d=doc,cls='wizard')=>{
 let s=S.create(d,50,cls);
 assert.equal(S.canMageHand(S.map(d),s),false);
 assert.throws(()=>S.step(d,s,cast));
 s=S.step(d,s,{kind:'passage',id:'enter'});
 assert.throws(()=>S.step(d,s,cast));
 return S.step(d,s,{kind:'finish'});
};
const room=enter(),m=S.map(doc);
assert.equal(S.view(m,room).canMageHand,true);
assert.equal(S.canMageHand(m,room),true);
assert.throws(()=>S.step(doc,room,{...cast,item:'other'}));
assert.throws(()=>S.step(doc,room,{...cast,actorId:'ally'}));
assert.throws(()=>S.step(doc,room,{...cast,revision:room.revision-1}));
const next=S.step(doc,room,{...cast,revision:room.revision});
assert.equal(next.itemOwner,'hero');
assert.deepEqual(next.positions,room.positions);
assert.deepEqual(next.actors,room.actors);
assert.deepEqual(next.seed,room.seed);
assert.equal(next.walk,null);
assert.equal(next.battle,null);
assert.equal(next.book.counts[cast.kind],1);
assert.deepEqual(next.book.uses,[cast.kind]);
assert.equal(S.view(m,next).item,null);
assert.equal(S.canMageHand(m,next),false);
assert.throws(()=>S.step(doc,next,cast));
assert.throws(()=>S.step(doc,next,{kind:'take'}));
assert.deepEqual(S.validate(structuredClone(doc),structuredClone(next)),next);
assert.throws(()=>S.validate(doc,{...next,itemOwner:'ally'}));
const took=S.step(doc,room,{kind:'take'});
assert(took.walk?.take);
const direct=S.step(doc,took,{kind:'finish'});
assert.equal(direct.itemOwner,'hero');
assert.deepEqual(direct.book,room.book);
assert.throws(()=>S.step(doc,direct,cast));
console.log('PASS visible lens retrieved once, usage recorded without movement, dice or slot costs. Direct Take still walks. Replay and tamper checks passed.');
const fighter=enter(doc,'fighter');
assert.throws(()=>S.step(doc,fighter,cast));
const ally=S.step(doc,fighter,{kind:'select',actorId:'ally'});
assert.equal(S.step(doc,ally,cast).itemOwner,'ally');
assert.throws(()=>S.step(doc,S.step(doc,ally,{kind:'wait'}),cast));
const intro={...doc,startLevel:1};
assert.throws(()=>S.step(intro,enter(intro),cast));
const battle=S.step(doc,S.create(doc,501,'wizard'),{kind:'engage'});
assert.throws(()=>S.step(doc,battle,cast));
for(const edited of [{...doc,id:'unrelated'},{...doc,item:{...doc.item,id:'crank'}},
 {...doc,item:{...doc.item,name:'Heavy mirror'}},{...doc,revision:2}]){
 const before=enter(edited);
 assert.equal(S.view(S.map(edited),before).canMageHand,undefined);
 assert.throws(()=>S.step(edited,before,cast));
}
console.log('PASS wizard companion supported. Ineligible class, unprepared cantrip, waiting, battle, wrong scene, revision and non-lens objects refused.');
function place(distance,wall=false){
 const d=structuredClone(doc),f=d.floors.find(f=>f.id==='room');
 const n=distance+1;
 f.rows=['.'.repeat(n),'.'+(wall?'#':'.')+'.'.repeat(n-2),'.'.repeat(n)];
 f.links[0].from=[distance,1];f.links[0].via=[n,1];
 f.scale={x:[n,n*48,n*5],y:[3,144,15],tolerance:1};
 d.item.at=[0,1];
 return d;
}
const limit=place(6);
assert.equal(S.step(limit,enter(limit),cast).itemOwner,'hero');
for(const d of [place(7),place(4,true)]){
 const s=enter(d);
 assert.equal(S.canMageHand(S.map(d),s),false);
 assert.throws(()=>S.step(d,s,cast));
}
console.log('PASS 30 ft legal, 35 ft and obstructed sight refused.');
const ctx=s=>({actor:s.selected,revision:s.revision,play:'mage-hand-demo'});
const yard=S.create(doc,50,'wizard');
assert.doesNotMatch(JSON.stringify(D.view(doc,yard,ctx(yard))),/lens|Mage Hand/i);
assert.doesNotMatch(JSON.stringify(D.view(doc,fighter,ctx(fighter))),/Mage Hand/i);
assert.equal(D.propose(doc,yard,ctx(yard),{text:'Cast Mage Hand'}).kind,'clarify');
const offer=D.propose(doc,room,ctx(room),{text:'Cast Mage Hand'});
assert.equal(offer.kind,'proposal');
assert.equal(offer.cost,'Cantrip · No slot');
assert.deepEqual(D.resolve(doc,room,ctx(room),offer,false).board,room);
const castViaDM=D.resolve(doc,room,ctx(room),offer,true);
assert.deepEqual(castViaDM.board,next);
assert.equal(castViaDM.receipt.draws,0);
assert.equal(D.verify(doc,room,ctx(room),castViaDM.evidence,next),true);
assert.throws(()=>D.resolve(doc,next,ctx(next),offer,true));
console.log('PASS local DM and direct command agree. Hidden target withheld, cancellation, receipt replay and stale proposal checked.');
