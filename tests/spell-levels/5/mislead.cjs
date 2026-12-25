'use strict';
const {assert,point,setup,run,cold}=require('../../dm-spell-instant.cjs');
const h=require('../../../campaign/spell-levels/5/mislead.cjs');
const C=require('../../../campaign/spell-engine/conditions.cjs');
const timing=require('../../../game/spell-timing.js');
const {advance}=require('../../../campaign/spell-support.cjs');
function aim(f){
  const {s,q,actor}=f;q.targets=[];
  s.casters[actor].components.canSpeak=false;
  s.units[actor].speed=15;s.misleadOrigin={[actor]:'self'};return f;
}
run(h,aim,({actor,other},out)=>{
  const instance=out.last.local.instance;
  const cmd=s=>({actor,instance,revision:s.revision,stamp:s.sceneStamp});
  assert(C.list(out,actor).some(c=>c.kind==='invisible'));
  assert.deepEqual(h.active(out,actor,instance).double.position,point(0));
  const e={...cmd(out),kind:'switch'};
  const remote=h.control(out,e);
  assert(!remote.turn.bonus&&!h.senses(remote,actor,instance).personal);
  assert.throws(()=>h.control(remote,e));
  remote.turn=timing.next(timing.next(remote.turn,other),actor);
  remote.doubleOrders={[actor]:{wave:{revision:remote.revision,instance,stamp:remote.sceneStamp,
    place:'room',approved:true,behavior:'wave',path:[1,2,3,4,5,6].map(point)}}};
  const perform={...cmd(remote),kind:'perform',option:'wave'};
  const far=cold(remote);far.doubleOrders[actor].wave.path.push(point(7));
  assert.throws(()=>h.control(far,perform));
  const moved=h.control(remote,perform);
  assert.equal(moved.turn.actions,0);
  assert.deepEqual(h.senses(moved,actor,instance).position,point(6));
  assert.deepEqual(moved.units[actor].position,point(0));
  for(const kind of ['attack','cast']){
    const end=cold(moved);assert(h.reveal(end,{actor,instance,kind}));
    assert(!C.list(end,actor).some(c=>c.kind==='invisible'));assert(h.active(end,actor,instance));
  }
  const back=h.control(moved,{...cmd(moved),kind:'switch'});
  assert(h.senses(back,actor,instance).personal);
  advance(moved,3600);assert(h.senses(moved,actor,instance).personal&&!h.active(moved,actor,instance));
  assert.deepEqual(moved.casters,out.casters);
},()=>{
  const {s,q,engine,actor}=aim(setup(h));
  const copy=cold(s);delete copy.misleadOrigin;
  assert.throws(()=>engine.quote(copy,q));
  s.casters[actor].components.freeHands=0;assert.throws(()=>engine.quote(s,q));
});
