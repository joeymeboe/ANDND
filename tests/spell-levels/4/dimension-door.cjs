'use strict';
const assert=require('node:assert/strict');
const D=require('../../../campaign/spell-levels/4/dimension-door.cjs');
const {setup,arrive,p}=require('../../spell-world/space.cjs');
const {cold,seats}=require('../../dm-spell-upper.cjs');
let cases=0;
for(const actor of seats)for(const rank of [4,5,6,7]){
  const s=setup(),other=actor==='hero'?'ally':'hero';
  for(const id of seats)Object.assign(s.units[id],{willing:true,canCarry:true,size:2,hp:30,maxHp:30});
  Object.assign(s,{casters:{},effects:[],clock:0});
  s.units[other].resist=['force'];
  const original=cold(s);
  const req=n=>({actor,rank,id:D.id,place:'room',revision:1,method:'direction',
    arrivals:arrive(n).map((v,i)=>({...v,id:i?other:actor}))});
  const no=()=>assert.fail('unexpected die');
  const r=D.resolve(s,req(4),no);
  assert(r.arrived);assert.deepEqual(r.state.units[actor].position,p(4,0));
  assert.deepEqual(r.state.units[other].position,p(5,0));
  assert.deepEqual(r.state.units[actor].items,s.units[actor].items);
  const alone=req(4);alone.arrivals.pop();
  assert.deepEqual(D.resolve(s,alone,no).state.units[other],s.units[other]);
  const open=cold(s);delete open.units.secret;
  assert.deepEqual(D.select(s,req(5)),D.select(open,req(5)));
  assert(D.resolve(open,req(5),no).arrived);
  let rolls=0;
  const fail=D.resolve(cold(s),req(5),sides=>{assert.equal(sides,6);rolls++;return 3});
  assert(!fail.arrived);assert.equal(rolls,4);
  for(const id of seats){
    assert.deepEqual(fail.state.units[id].position,s.units[id].position);
    assert.equal(fail.state.units[id].hp,id===actor?18:24);
  }
  assert.deepEqual(fail,D.resolve(cold(s),req(5),()=>3));
  assert.throws(()=>D.resolve(fail.state,req(5),no));
  assert.throws(()=>D.resolve(s,{...req(4),place:'closed'},no));
  for(const change of [{size:3},{canCarry:false},{willing:false},{place:'closed'},{position:p(6,1)}]){
    const bad=cold(s);Object.assign(bad.units[other],change);
    assert.throws(()=>D.resolve(bad,req(4),no));
  }
  const far=req(4);far.arrivals[0].position=p(102,0);far.arrivals.pop();
  const large=cold(s);large.places.room.cells.push(p(102,0));
  assert.throws(()=>D.resolve(large,far,no));
  assert.deepEqual(s,original);
  cases++;
}
console.log('Dimension Door',cases,'both seats, success, solo, concealed failure, 4d6, stale, range, consent');
