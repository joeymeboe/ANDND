'use strict';
// Disposable observers on the measured survey. No saves or room names.
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const G=require('../campaign/room-geometry43.cjs');
const {levels}=require('../campaign/connected-floors.cjs');
const g=G.load(G.full);
const order=['35.dungeonB','35.dungeonA','35.one','35.two','35.three','35.attic'];
const frame=id=>g.floors[g.places[id].floor].frame;
const rank=id=>order.indexOf(frame(id));
const play='1'.repeat(32),actor='hero';
const center=(at,b)=>[b[2]-at[2]+.5,at[1]-b[1]+.5,0];
const add=(a,b)=>a.map((n,i)=>n+b[i]);
let pairs=0,hatches=0;
for(const [token,e] of Object.entries(g.endpoints)){
  const {origin:a,destination:b,at,landing}=e;
  if(e.status!=='measured'||at[0]===landing[0]||rank(a)>rank(b))continue;
  assert(rank(a)>=0&&rank(b)>rank(a));
  // Start the remembered coordinate system at a different square when possible.
  const base=id=>g.places[id].cells.find(c=>!c.solid).at;
  const cells=[...new Map([base(a),base(b),at,landing].map(p=>[String(p),p])).values()];
  const o={play,actor,visited:[a,b],known:[token,e.reverse],cells,
    trail:{visits:{[a]:'Here',[b]:'There'}},place:a,floor:g.places[a].floor,position:at,exits:[]};
  function check(view,other,arrival){
    const result=levels(view,g);
    assert.equal(result.levels.length,1);
    assert.equal(result.joins.length,1);
    const [f]=result.levels,[edge]=result.joins;
    const key=createHash('sha256').update(JSON.stringify([play,actor,g.places[other].floor,base(other)])).digest('hex').slice(0,24);
    assert.equal(f.key,key);
    assert.equal(f.v,1);
    assert.equal(f.offset[2],2.5*(rank(other)-rank(view.place)));
    const here=center(view.position,base(view.place)),there=center(arrival,base(other));
    assert(f.cells.some(([x,y])=>x===there[0]-.5&&y===there[1]-.5));
    assert.deepEqual([edge.kind,edge.from,edge.to],view.place===a?
      [e.mode,here,add(there,f.offset)]:[e.mode,add(there,f.offset),here]);
    return f.offset;
  }
  const delta=check(o,b,landing);
  const back=check({...o,place:b,floor:g.places[b].floor,position:landing},a,at);
  assert.deepEqual(add(delta,back),[0,0,0]);
  const start=center(at,base(a)),end=add(center(landing,base(b)),delta);
  if(e.mode==='hatch'){
    assert.deepEqual(end.slice(0,2),start.slice(0,2));hatches++;
  }else if(rank(a)>=order.indexOf('35.one')){
    // The house floors use the same plan grid. A stair can have a horizontal run.
    assert.deepEqual(end.slice(0,2),center(landing,base(a)).slice(0,2));
  }
  assert(!levels({...o,known:[token]},g).joins?.length);
  assert.deepEqual(levels({...o,trail:{visits:{[a]:'Here'}}},g),{});
  assert.deepEqual(levels({...o,cells:cells.filter(p=>p[0]===at[0])},g),{});
  pairs++;
}
assert.deepEqual([pairs,hatches],[6,1]);
console.log(JSON.stringify({pairs,hatches,directions:pairs*2,missingWitnesses:true}));
