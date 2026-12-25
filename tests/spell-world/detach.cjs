'use strict';
const assert=require('node:assert/strict');
const {setup,cold}=require('./knowledge.cjs');
const {grid,rail,p}=require('./geometry.cjs');
const {run,resume,commitContact}=require('../../campaign/spell-world/path.cjs');
const {transfer}=require('../../campaign/spell-world/transition.cjs');
const {area}=require('../../campaign/spell-world/movement.cjs');
const guard=require('../../campaign/spell-levels/3/spirit-guardians.cjs');
const {advance}=require('../../campaign/spell-support.cjs');
const {resolve}=require('../../campaign/spell-focus.cjs');
const {damage}=require('../../campaign/spell-engine/attacks.cjs');
const g=grid([rail(9)]),rows=[];
const scene=s=>({revision:s.revision,cells:g.cells,known:()=>true,ray:()=>({clear:true,visible:true})});
const no=()=>assert.fail('draw after release');
for(const caster of ['hero','ally']){
  const {s,other}=setup(caster);
  const src={spell:guard.id,caster,target:caster,rank:3,instance:1,dc:14,concentration:true,
    alignment:'neutral',start:100,until:106};
  Object.assign(s,{effects:[src],areas:{stone:area([p(7,0)],{difficult:true})},turnNo:2});
  s.units.guardian.position=p(5,0);s.units[other].position=p(8,0);
  const bind=s=>guard.register(s,scene(s),'current',src,[caster,other]);
  assert.throws(()=>bind({...s,clock:99}));
  const origin=bind(s);
  const route={from:s.sceneStamp,to:'arrival',allowed:true,mode:'field',seconds:1,next:caster,
    cells:g.cells,anchors:Object.fromEntries(Object.entries(origin.units).map(([k,u])=>[k,u.position]))};
  const suspended=run(origin,g,{subject:'guardian',kind:'forced',revision:s.revision,
    feet:15,path:[p(4,0),p(3,0),p(2,0)]}).world;
  assert.throws(()=>transfer(suspended,route));
  assert.throws(()=>transfer({...s,interrupt:{kind:'reaction'}},route));
  for(const cause of ['release','damage','incapacitation','expiry']){
    let world=cold(suspended),draws=0;
    if(cause==='expiry')advance(world,6);
    else if(cause==='release')world=resolve(world,{actor:caster,instance:1,revision:world.revision,reason:'release'},no);
    else damage(world,{id:caster},{type:'force',sum:cause==='damage'?1:15},{},d=>{
      assert.equal(d,20);draws++;return 1;
    });
    assert.equal(draws,Number(cause==='damage'));
    assert.deepEqual(world.areas,s.areas);
    const synced=guard.syncAreas(cold(world),scene(world));
    assert.deepEqual(synced,world);
    const {world:ready,result}=commitContact(synced,synced.revision,guard.contact,no);
    assert.deepEqual(result,[]);assert.throws(()=>transfer(ready,route));
    const next=resume(cold(ready),ready.revision,g,()=>true);
    assert.deepEqual(next.events,[]);assert(!next.world.spellPath&&!next.world.pendingContacts);
    const target=next.world.units.guardian;
    assert.equal(target.hp,15);assert.equal(target.position.q,2);
    assert.throws(()=>resume(next.world,next.world.revision,g,()=>true));
    const denied=resume(cold(ready),ready.revision,g,()=>false);
    assert.equal(denied.world.units.guardian.position.q,3);assert(!denied.world.spellPath);
    assert.equal(transfer(next.world,route).sceneStamp,'arrival');
    rows.push({caster,cause,focusRolls:draws,contactRolls:0,stop:3,resume:2,hp:target.hp});
  }
}
console.log(JSON.stringify(rows));
