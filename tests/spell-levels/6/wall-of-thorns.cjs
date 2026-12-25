'use strict';
const assert=require('node:assert/strict');
const {fixture,denied,follow,release,commit,each,p,cold,none}=require('./arcane-gate.cjs');
const S=require('../../../campaign/spell-world/surfaces.cjs');
const h=require('../../../campaign/spell-levels/6/wall-of-thorns.cjs');
const line=[p(1,0),p(2,0),p(3,0)],base={clear:true,visible:true,cover:0};
function run(actor,rank){
  const a={shape:'line',start:p(2,0),axis:'r',feet:25,clearance:true,solid:true};
  const f=fixture(h,actor,rank,a),{s,other}=f;
  a.solid=false;denied(f);a.solid=true;
  a.feet=65;denied(f);a.feet=25;
  s.units.watcher.position=p(2,2);s.units.watcher.hidden=true;
  s.units.friend={...cold(s.units.watcher),position:p(2,3),hidden:false};
  s.units.object={kind:'object',position:p(2,4),place:'room'};
  const count=rank===6?7:8,damage=count*3;
  const {next:n,report}=commit(f,(d,i)=>d===20?(i===count?1:20):3);
  assert.deepEqual(n.last.events.map(x=>x.id),['watcher','friend']);
  assert.equal(n.last.events[0].part.type,'piercing');
  assert.equal(n.last.rolls.length,count+2);assert.equal(n.units.watcher.hp,100-damage);
  assert.equal(n.units.friend.hp,100-Math.floor(damage/2));
  assert.deepEqual(S.sight(n,'room',line,base),{...base,visible:false});
  n.turn.active=other;
  const elsewhere={place:'hall',cells:[p(2,0),p(100,0)],barrier:true,difficult:true,
    onEntry:true,entered:{},exempt:[]};
  n.areas.remote=cold(elsewhere);
  const walk=t=>follow(t,other,{kind:'walk',to:p(2,0)});
  n.units[other].remaining=19;assert.throws(()=>S.step(n,walk(n),none));
  n.units[other].remaining=20;
  const first=S.step(cold(n),walk(n),d=>d===20?1:3);
  assert.deepEqual(first.world.areas.remote,elsewhere);
  assert.equal(first.world.units[other].remaining,0);
  assert.equal(first.events[0].part.type,'slashing');assert.equal(first.world.units[other].hp,100-damage);
  const end=t=>follow(t,other,{kind:'end'});
  const after=h.boundary(first.world,end(first.world),d=>d===20?20:3);
  assert.equal(after.world.units[other].hp,100-damage-Math.floor(damage/2));
  assert.throws(()=>h.boundary(after.world,end(after.world),none));
  assert.deepEqual(S.sight(release(n,actor),'room',line,base),base);
  const ring={shape:'ring',center:p(6,2),diameter:20,height:15,solid:true,clearance:true,gridApproved:true};
  const circle=fixture(h,actor,rank,ring);
  ring.diameter=30;denied(circle);ring.diameter=20;
  circle.s.units.watcher.position=p(5,1);
  const r=commit(circle);assert(!r.next.last.events);
  assert.equal(r.next.effects.at(-1).surface.height,15);
  return {...report,ring:r.report.journal,initial:[damage,Math.floor(damage/2)],entry:damage,
    end:Math.floor(damage/2),walk:20,visible:false};
}
if(require.main===module)each(run);
