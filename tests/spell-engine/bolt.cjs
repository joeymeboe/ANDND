// bolt-fire-r27. Host-only room, earned Wizard and measured cardinal line.
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {library}=require('./pilot.cjs');
const {caster,p}=require('../dm-spell-mage.cjs');
const {load}=require('../spell-world/pilot.cjs');
const bolt=require('../../campaign/spell-levels/3/lightning-bolt.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {segment}=require('../../campaign/spell-replay.cjs');
const {validate}=require('../../campaign/spell-engine/saves.cjs');
const cold=s=>JSON.parse(JSON.stringify(s));
function room(actor,rank){
  const {state:s,other,choice,geometry,scene}=load(actor,'room',false);
  s.casters[actor]=caster(actor,bolt.id);
  s.units[actor].position=p(0);
  s.units[other].position=p(2,1);
  Object.assign(s.units.guardian,{position:p(20),hp:120,maxHp:120,saves:{dex:2}});
  const object=(position,change)=>({kind:'object',position,flammable:true,wornBy:null,
    carriedBy:null,burning:false,...change});
  Object.assign(s.units,{
    paper:object(p(3)),pack:object(p(4),{carriedBy:other}),cloth:object(p(5),{wornBy:actor}),
    stone:object(p(6),{flammable:false}),ash:object(p(7),{burning:true}),
    ruins:object(p(8),{destroyed:true}),unknown:object(p(9)),wood:object(p(10)),
    flank:object(p(3,1)),past:object(p(21))
  });
  delete s.units.unknown.carriedBy;
  const cells=[...Array.from({length:22},(_,i)=>p(i)),p(2,1),p(3,1)];
  Object.assign(geometry,{cells,objects:[],observers:{[actor]:{ids:[actor,other,'guardian'],cells}},
    rays:cells.map(to=>({from:p(0),to,visible:true,clear:true,cover:to.q===20?2:0}))});
  const q={...choice,id:bolt.id,rank,targets:[],point:p(1)};
  return {s,q,other,scene,engine:create(library,scene,[bolt])};
}
function reject(engine,s,q,quote){
  const before=structuredClone(s);
  let count=0;
  assert.throws(()=>engine.commit(s,q,quote,null,()=>{count++;return 1}));
  assert.equal(count,0);
  assert.deepEqual(s,before);
}
for(const actor of ['hero','ally']){
  test(actor+' · one debit and two ordered ignitions on the measured line, including replay',()=>{
    for(const [rank,die,loss] of [[3,12,24],[7,13,18]]){
      const {s,q,engine,scene}=room(actor,rank),before=structuredClone(s);
      const frame=scene(s,actor),target=bolt.spec({rank}).target;
      const {result}=bolt.bind(frame,actor,target,[],q.point);
      assert.deepEqual(result.ids,['guardian']);
      assert.deepEqual(result.cover,[2]);
      assert.deepEqual(result.ignite,['paper','wood']);
      assert.deepEqual(bolt.preview(frame,actor,target,q.point),{ids:['guardian'],cells:result.cells});
      const quote=engine.quote(s,q);
      assert.deepEqual(engine.quote(s,q),quote);
      assert(!/paper|wood|ignite/.test(JSON.stringify(quote)));
      const journal=segment(library,scene,s,[bolt]);
      const tape=[...Array.from({length:rank+5},()=>({sides:6,value:3})),{sides:20,value:die}];
      let n=0;
      const saved=journal.append(journal.begin(),{kind:'confirm',choice:q,quote,replace:null},(sides,i)=>{
        assert.equal(i,n++);
        assert.equal(sides,tape[i].sides);
        return tape[i].value;
      });
      const out=saved.state,paid=structuredClone(s.casters),units=structuredClone(s.units);
      paid[actor].pools['slot-'+rank].remaining--;
      units.guardian.hp-=loss;
      units.guardian.temp=0;
      units.paper.burning=units.wood.burning=true;
      assert.equal(n,tape.length);
      assert.deepEqual(out.last.rolls,tape);
      assert.equal(out.last.events[0].save.total,die+4);
      assert.deepEqual(out.last.events.slice(1),[{id:'paper',ignited:true},{id:'wood',ignited:true}]);
      assert.deepEqual(out.units,units);
      assert.deepEqual(out.casters,paid);
      assert.equal(out.turn.actions,0);
      assert.deepEqual(journal.restore(cold(saved)),out);
      assert.deepEqual(s,before);
      reject(engine,out,q,quote);
    }
  });
  test(actor+' · custody, eligibility and line changes invalidate confirmation before dice or payment',()=>{
    const {s,q,engine,other}=room(actor,3),quote=engine.quote(s,q);
    for(const change of [x=>x.paper.carriedBy=other,x=>x.paper.wornBy=actor,x=>delete x.paper.wornBy,
      x=>x.paper.flammable=false,x=>x.paper.burning=true,x=>x.paper.destroyed=true,
      x=>x.pack.carriedBy=null,x=>x.paper.position=p(3,1),x=>x.guardian.position=p(19)]){
      const changed=cold(s);
      change(changed.units);
      reject(engine,changed,q,quote);
    }
    assert.throws(()=>engine.quote(s,{...q,point:p(2)}));
    assert.throws(()=>engine.quote(s,{...q,ignite:['pack']}));
  });
}
test('the save ignition list is restricted by spell ID and object identity',()=>{
  const {s,q}=room('hero',3),spec=bolt.spec(q);
  const guard=(id,ignite)=>validate(s,{...q,id},spec,{ids:[],cover:[],ignite});
  for(const id of ['fireball',bolt.id]){
    guard(id,['paper']);
    for(const bad of ['paper',['guardian'],['missing']])assert.throws(()=>guard(id,bad),/Invalid spell save/);
  }
  for(const id of ['chain-lightning','fire-bolt','ice-storm','unknown'])
    assert.throws(()=>guard(id,['paper']),/Invalid spell save/);
});
