'use strict';
const assert=require('node:assert/strict');
const {each,scene,geometry,p,cold}=require('../4/aura-of-life.cjs');
const shell=require('../../../campaign/spell-levels/5/antilife-shell.cjs');
function run(s){
  const u=s.units.ally;
  u.position=p(3);
  function move(state,id,to,kind='walk'){
    const command={revision:state.revision,kind,subject:id,feet:5,path:[p(to)]};
    return shell.leg(state,geometry,scene,command);
  }
  assert.throws(()=>move(s,'ally',2));
  const forced=move(s,'ally',2,'forced');
  assert.deepEqual(forced.world.units.ally.position,p(3));
  assert.deepEqual(forced.events,[{subject:'ally',reason:'stopped',at:p(3)}]);
  assert.equal(forced.world.units.ally.remaining,30);
  assert.equal(move(s,'ally',4).world.units.ally.remaining,25);
  assert(!shell.permits(s,scene(s),'ally',[p(2),p(1)],'touch'));
  for(const kind of ['spell','ranged','reach'])assert(shell.permits(s,scene(s),'ally',[p(1)],kind));
  const before=cold(s);
  const end=move(s,'hero',1);
  assert.deepEqual(s,before);
  assert.deepEqual(end.events,[{subject:'hero',reason:'shell-ended',instance:2}]);
  assert.deepEqual(end.world.effects,[]);
  assert.deepEqual(end.world.units.ally.position,p(3));
  assert.deepEqual(end,move(cold(s),'hero',1));
  assert.deepEqual(move(end.world,'ally',2).world.units.ally.position,p(2));
  const away=move(s,'hero',-1);
  assert.equal(shell.sources(away.world).length,1);
  assert.deepEqual(move(away.world,'ally',2).world.units.ally.position,p(2));
  for(const type of ['undead','construct']){
    const exempt=cold(s);exempt.units.ally.type=type;
    assert.deepEqual(move(exempt,'ally',2).world.units.ally.position,p(2));
    assert.equal(shell.sources(move(exempt,'hero',1).world).length,1);
  }
  u.place='elsewhere';
  assert.deepEqual(move(s,'ally',2).world.units.ally.position,p(2));
  assert.equal(shell.sources(move(s,'hero',1).world).length,1);
  delete u.place;
  u.team='enemy';assert.throws(()=>move(s,'ally',2));
  u.type='unknown';assert.throws(()=>move(s,'ally',2));
  u.type='humanoid';
  s.effects[0].suppressed=true;
  assert.deepEqual(move(s,'ally',2).world.units.ally.position,p(2));
  s.effects[0].suppressed=false;
  const invalid=cold(s);invalid.units.hero.remaining=0;
  assert.throws(()=>move(invalid,'hero',1));
  assert.equal(shell.sources(invalid).length,1);
}
console.log('PASS Antilife Shell',each(shell,3600,run),'paid casts, measured movement, forced stop, exemptions and source termination.');
