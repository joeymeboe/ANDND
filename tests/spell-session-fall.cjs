// Synthetic, measured release boundary. A closed reaction window is an input
// from the scheduler. A pending drop is never a phone action or floor picker.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createHash}=require('node:crypto');
const {setup}=require('./spell-world/cast.cjs');
const {library}=require('./spell-engine/pilot.cjs');
const {create}=require('../campaign/spell-session.cjs');
const {bind}=require('../campaign/spell-journal.cjs');
const {resolve}=require('../campaign/spell-focus.cjs');
const {stage,settle}=require('../campaign/spell-world/falling.cjs');
const {open}=require('../campaign/session-journal40.cjs');
const play='c'.repeat(32),noRoll=()=>assert.fail('draw while suspended');
const hash=createHash('sha256').update(library.edition);
for(const file of [__filename,'../campaign/spell-session.cjs','../campaign/spell-journal.cjs',
    '../campaign/spell-world/falling.cjs','../campaign/spell-levels/3/fly.cjs','../campaign/spell-focus.cjs'])
  hash.update(fs.readFileSync(require.resolve(file)));
const rules=hash.digest('hex');
function trial(actor,mode,protectedFall,hidden){
  const {state:initial,geometry}=setup(mode,actor);
  if(hidden){
    initial.units.bystander={...initial.units.guardian,hidden:true,position:{q:3,r:2,z:0}};
  }
  initial.units[actor].position.z=4;
  initial.effects=[{spell:'fly',caster:actor,target:actor,start:0,until:600,instance:1,concentration:true}];
  if(protectedFall)initial.effects.push({spell:'feather-fall',target:actor,until:60});
  const floor=(_,from)=>({...from,z:0});
  const policy=closed=>create({library,geometryFor:()=>geometry,candidates:()=>[],
    transitions:s=>s.effects.some(e=>e.spell==='fly')?[{label:'End Fly',key:'drop'}]:[{label:'Continue',key:'continue'}],
    transition:s=>resolve(s,{revision:s.revision,actor,instance:1,reason:'release'},noRoll),
    landing:{stage,settle,floor,closed:()=>closed}});
  const session=policy(true),dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-fall-'));
  let db;
  function restart(){
    db?.close();db=open(dir);
    return bind({store:db,play,rules,library,session,initial});
  }
  try{
    const writer=restart(),first=session.menu(writer.start(),play),button=first.actions[0];
    const release=first.resolve(first.stamp,button.id);
    const staged=writer.submit(0,'1'.repeat(32),release,noRoll);
    const next=session.menu(staged,play);
    assert.deepEqual(next.actions,[]);
    assert.throws(()=>next.resolve(first.stamp,button.id));
    const command={kind:'land',revision:staged.state.revision};
    assert.throws(()=>policy(false).execute(staged.state,command,noRoll));
    for(const forged of [release,{...command,closed:true},{...command,revision:1},{kind:'elapsed',seconds:6}])
      assert.throws(()=>writer.submit(1,'2'.repeat(32),forged,noRoll));
    const resumed=restart();
    assert.deepEqual(resumed.resume(),staged);
    const draws=[];
    const end=resumed.submit(1,'2'.repeat(32),command,sides=>{assert.equal(sides,6);draws.push(sides);return draws.length+2});
    const after=restart();
    assert.deepEqual(after.submit(1,'2'.repeat(32),command,noRoll),end);
    assert.equal(end.state.units[actor].hp,protectedFall?15:8);
    assert.equal(end.state.units[actor].position.z,0);
    assert.equal(end.state.pendingFall,undefined);
    assert.equal(end.state.units[actor].conditions.some(c=>c.kind==='prone'),!protectedFall);
    assert.equal(draws.length,protectedFall?0:2);
    const m=session.menu(end,play);
    assert.equal(m.actions[0].label,'Continue');
    return JSON.stringify([first,next,m]);
  }finally{db?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
for(const actor of ['hero','ally'])for(const mode of ['room','board'])for(const protectedFall of [false,true]){
  assert.equal(trial(actor,mode,protectedFall,true),trial(actor,mode,protectedFall,false));
}
console.log('PASS 16 fall sessions, hidden twins, suspended choices, host-only settlement, no repeated impact');
