'use strict';
const assert=require('node:assert/strict');
const {fixture,denied,follow,release,commit,each,p,cold}=require('./arcane-gate.cjs');
const {scene}=require('../../spell-world/authority.cjs');
const {advance}=require('../../../campaign/spell-support.cjs');
const {key,graph}=require('../../../campaign/spell-world/geometry.cjs');
const h=require('../../../campaign/spell-levels/6/move-earth.cjs');
function clock(s,seconds){const n=cold(s);advance(n,seconds);return n}
function proof(s,actor,nextStamp){
  const {patch}=s.effects.at(-1).surface.plan,edges={};
  const moved=p=>patch.some(x=>key(x.from)===key(p));
  for(const {from,to} of s.places.room.links){
    if(moved(from)===moved(to))continue;
    const shift=patch[0].to.z-patch[0].from.z;
    edges[key(from)+'>'+key(to)]=Math.abs(shift)>1?null:{walk:true,spread:true,feet:10};
  }
  return follow(s,actor,{stable:true,uninterrupted:true,safe:true,edges,nextStamp});
}
function run(actor,rank){
  const a={origin:p(2,0),width:10,depth:5,clearance:true,stable:true,changes:[5,5]};
  const f=fixture(h,actor,rank,a),{s}=f;
  const g=s.places.room;
  Object.assign(g,{terrainMeasured:true,soil:Object.fromEntries(g.cells.map(x=>[key(x),'clay'])),
    landmarks:[{kind:'plant',position:p(2,0)},{kind:'rock',position:p(3,0)}]});
  s.units.watcher.position=p(2,0);
  a.width=45;denied(f);a.width=10;
  a.changes[1]=10;denied(f);a.changes[1]=5;
  g.soil['3,0,0']='stone';denied(f);g.soil['3,0,0']='sand';
  a.stable=false;denied(f);a.stable=true;
  const {next:n,report}=commit(f);
  const check=t=>{assert.deepEqual(t.units.watcher.position,p(2,0));assert.deepEqual(t.places.room,g)};
  check(n);
  const e=proof(n,actor,'new-floor'),at=clock(n,600),late=clock(n,601),early=clock(n,599);
  for(const t of [late,early,release(early,actor)])assert.throws(()=>h.settle(n,t,e));
  check(clock(release(early,actor),1));
  for(const change of [{stable:false},{safe:false},{uninterrupted:false},{edges:{}},{nextStamp:'room'}])
    assert.throws(()=>h.settle(n,at,{...e,...change}));
  const up=h.settle(cold(n),cold(at),e);
  assert.deepEqual(up,h.settle(n,at,e));assert.throws(()=>h.settle(up,at,e));
  assert.equal(up.clock,700);assert.deepEqual(up.units.watcher.position,p(2,0,1));
  assert.equal(up.units.watcher.hp,100);assert.equal(up.places.room.soil['3,0,1'],'sand');
  assert.deepEqual(up.places.room.landmarks.map(x=>x.position.z),[1,1]);
  assert.equal(graph(up.places.room).edge(p(1,0),p(2,0,1)).feet,10);
  assert.deepEqual(release(up,actor).places.room,up.places.room);
  let live=up;
  for(let i=1;i<=11;i++){
    const origin=live.units.watcher.position,delta=origin.z?-5:5;
    const offer={actor,place:'room',spell:h.id,rank,reviewed:true,stamp:live.sceneStamp,
      revision:live.revision,...a,origin,changes:[delta,delta]};
    const command=follow(live,actor);
    const edit=h.choose(live,command,scene(live,actor),offer);
    assert.throws(()=>h.choose(edit,command,scene(edit,actor),offer));
    live=h.settle(edit,clock(edit,600),proof(edit,actor,'floor-'+i));
  }
  assert.equal(live.clock,7300);assert(!live.effects.length);
  assert.deepEqual(live.units.watcher.position,p(2,0));
  assert.deepEqual(live.casters,n.casters);
  assert.throws(()=>h.choose(live,follow(live,actor),scene(live,actor),a));
  return {...report,initialSeconds:600,intervals:12,elapsed:7200,finalElevation:0,restoredHP:100};
}
if(require.main===module)each(run);
