'use strict';
// N17.4. A second seat joins an incremental encounter. Never read a save.
const assert=require('node:assert/strict');
const M=require('../campaign/character-build/mystic/index.cjs');
const R=require('../campaign/mystic/index.cjs');
const config={roster:{},units:{},offers:{}};
for(const [actor,q] of [['hero',0],['ally',1]]){
  const f=M.sample('avatar',actor);
  f.picks.disciplines=['exp-nomadic-guile'];
  const sheet=M.bindings['mystic.preview']({row:{},...f}).grants[0];
  config.roster[actor]={...f.context,history:sheet.history};
  const maxHp=sheet.profile.maxHp;
  config.units[actor]={hp:maxHp,maxHp,position:{q,r:0,z:0},place:'room'};
}
let host=R.open(config),state=host.start();
function add(actor,offer,decision){
  const revision=state.revision;
  const next=host.extend(state,{[offer]:{actor,verified:true,revision,...decision}});
  host=next.host;
  const cmd={actor,offer,revision,request:offer};
  state=decision.event?host.observe(next.state,cmd):host.send(next.state,cmd);
}
add('ally','turn',{kind:'start',event:true,clock:0,serial:1});
add('ally','guile',{kind:'power',id:'exp-nomadic-guile',mode:'focus',cost:0,allowed:true});
assert.equal(R.modifiers(state,'check','ally','sleight-of-hand').advantage,1);
add('ally','face',{kind:'power',id:'exp-nomadic-guile',mode:'exp-a-new-face',cost:1,allowed:true});
assert.equal(state.seats.ally.psi,3);assert.equal(state.seats.hero.psi,4);
assert.throws(()=>host.extend(state,{face:{verified:true,revision:3}}));
assert.throws(()=>host.extend(state,{other:{verified:true,revision:2}}));
add('ally','finish',{kind:'end',event:true});
const {text,head}=host.checkpoint(state);
assert.deepEqual(host.restore(text,head),state);
console.log('N17.4 · 4 incremental decisions · ally 3/4 · hero 4/4 · replay and two edit refusals');
