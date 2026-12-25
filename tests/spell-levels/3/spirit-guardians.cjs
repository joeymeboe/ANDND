'use strict';
const assert=require('node:assert/strict');
const {setup,cold}=require('../../spell-world/knowledge.cjs');
const {grid,rail,p}=require('../../spell-world/geometry.cjs');
const {one}=require('../../spell-levels.cjs');
const spell=require('../../../campaign/spell-levels/3/spirit-guardians.cjs');
const {step,area}=require('../../../campaign/spell-world/movement.cjs');
const {run,resume,commitContact}=require('../../../campaign/spell-world/path.cjs');
const cells=grid([rail(9),[p(3,0,1),p(3,0,2),p(3,0,3),p(3,0,4)]]);
cells.connect(p(3,0),p(3,0,1));
const results=[];
for(const caster of ['hero','ally'])for(const rank of one(spell.id).scope.castRanks){
  const {s,other}=setup(caster);
  const source={caster,rank,spell:spell.id,instance:1,dc:14,concentration:true,until:700,
    alignment:caster==='hero'?'good':'evil'};
  const scene=state=>({revision:state.revision,cells:cells.cells,known:(_,id)=>id!=='guardian',
    ray:()=>({clear:true,visible:true})});
  Object.assign(s,{effects:[{...source}],turnNo:1,areas:{},sceneStamp:'rail'});
  Object.assign(s.units.guardian,{hp:100,maxHp:100,position:p(5,0),remaining:30});
  s.units[other].position=p(8,0);
  const bind=exempt=>spell.register(s,scene(s),'spirits',source,exempt);
  assert.throws(()=>bind(['guardian']));
  const start=bind([caster,other]);
  const force=(world,path)=>run(world,cells,{kind:'forced',subject:'guardian',revision:world.revision,path,feet:path.length*5});
  const hit=(world,roll)=>{
    const tape=Array(rank).fill(3).concat(roll);
    const {world:out,result}=commitContact(cold(world),world.revision,spell.contact,n=>{
      assert.equal(n,tape.length===1?20:8);return tape.shift();
    });
    assert.equal(tape.length,0);assert.equal(result.length,1);
    assert.equal(result[0].part.type,caster==='hero'?'radiant':'necrotic');
    assert.throws(()=>commitContact(out,out.revision,spell.contact,()=>4));
    return out;
  };
  const pending=force(start,[p(4,0),p(3,0),p(2,0)]).world;
  assert.equal(pending.units.guardian.position.q,3);
  assert.equal(pending.units.guardian.hp,100);
  assert.equal(spell.speed(pending,'guardian',30),15);assert.equal(spell.speed(pending,caster,30),30);
  assert.throws(()=>resume(pending,pending.revision,cells,()=>true));
  const paid=hit(pending,13);
  assert.equal(paid.units.guardian.hp,100-3*rank);
  const blocked=cold(paid);blocked.areas.wall=area([p(2,0)],{barrier:true});
  const stopped=resume(blocked,blocked.revision,cells,()=>true);
  assert.equal(stopped.events[0].reason,'stopped');assert.equal(stopped.world.units.guardian.position.q,3);
  const next=resume(cold(paid),paid.revision,cells,()=>true).world;
  assert.equal(next.units.guardian.position.q,2);
  const back=force(next,[p(3,0),p(4,0),p(3,0)]);
  assert.deepEqual(back.events,[]);
  const atTurn=step(back.world,cells,{kind:'start',turnNo:2,subject:'guardian',revision:back.world.revision});
  atTurn.world.pendingContacts=atTurn.events;
  assert.equal(atTurn.events[0].reason,'start');
  const saved=hit(atTurn.world,14);
  assert.equal(saved.units.guardian.hp,100-3*rank-Math.floor(3*rank/2));
  const vertical=force(saved,[p(3,0,1),p(3,0,2),p(3,0,3),p(3,0,4),p(3,0,3)]);
  assert.equal(vertical.events.length,1);assert.equal(vertical.events[0].reason,'enter');
  const gone={...vertical.world,clock:700};
  const ended=spell.refresh(gone,scene(gone),'spirits');
  const wasted=commitContact(ended,ended.revision,spell.contact,()=>assert.fail('expired roll'));
  assert.deepEqual(wasted.result,[]);assert.equal(spell.speed(ended,'guardian',30),30);
  const moving=cold(start);moving.units[caster].position=p(2,0);
  const moved=spell.refresh(moving,scene(moving),'spirits');
  assert.equal(spell.speed(moved,'guardian',30),15);assert.equal(moved.units.guardian.hp,100);
  moved.effects[0].suppressed=true;
  const suppressed=spell.refresh(moved,scene(moved),'spirits');
  assert.equal(spell.speed(suppressed,'guardian',30),30);
  const lethal=cold(pending);lethal.units.guardian.hp=1;
  const fallen=hit(lethal,13);
  assert.equal(resume(fallen,fallen.revision,cells,()=>true).world.units.guardian.position.q,3);
  results.push({caster,rank,enteredAt:3,resumedAt:2,stoppedAt:3,damage:rank*3,saveDamage:Math.floor(rank*3/2),
    verticalContacts:1,reentrySameTurn:0,expiryRolls:0});
}
console.log(JSON.stringify(results));
