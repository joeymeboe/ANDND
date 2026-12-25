'use strict';
const {assert,point,site,run,commit,add,cold}=require('./dm-spell-ceremony.cjs');
const contexts=['field','board','room'];
function setup(f){
  const {a,s,q,actor}=f;
  q.point=point(1);
  Object.assign(a,{touch:true,job:'work',workRevision:1,nonblocking:true,permitted:true});
  const p=f.plan={actor,spell:q.id,approved:true,revision:1,position:point(1)};
  const room=f.room={owner:actor,authorized:true,stamp:a.stamp,revision:1,jobs:{work:p},objects:{}};
  s.workshops={room};
  if(q.id!=='creation'){
    p.input='lot';
    f.input=room.objects.lot={id:'lot',kind:'object',position:point(1),unattended:true,
      approved:true,magic:false,size:'medium'};
  }
  return f;
}
function test(h,configure,verify,invalid,edges=()=>{}){
  const long=['creation','fabricate'].includes(h.id);
  const build=f=>{setup(f);configure(f);return f};
  run(h,build,(f,out)=>{
    const room=out.workshops.room;
    assert(!room.jobs.work);assert.equal(room.revision,2);
    const [v]=Object.values(room.objects);assert.equal(v.origin.spell,h.id);
    assert.equal(v.origin.caster,f.actor);assert.equal(v.origin.rank,f.q.rank);
    verify(f,out,v);
    if(f.q.rank===h.level&&f.s.context==='field'){
      const snap=cold(f.s),approval=f.engine.quote(f.s,f.q);
      const changed=cold(snap);
      changed.workshops.room.jobs.work.revision++;
      assert.throws(()=>f.engine.commit(changed,f.q,approval,null,()=>assert.fail()));
      assert.deepEqual(f.s,snap);
    }
  },()=>{
    if(long)for(const context of ['board','room']){
      const f=build(site(h,'hero',h.level,context));
      assert.throws(()=>f.engine.quote(f.s,f.q),/casting time/);
    }
    for(const bad of [f=>f.a.permitted=false,f=>f.room.owner=f.other,f=>f.a.workRevision=0,
      f=>f.q.point=point(2),f=>f.s.blocked=true,f=>f.s.units.guardian.position=point(1),
      f=>f.plan.approved=false,f=>f.s.localChoice.token='stale',...invalid]){
      const f=build(site(h));bad(f);
      const before=cold(f.s);
      assert.throws(()=>f.engine.quote(f.s,f.q));assert.deepEqual(f.s,before);
    }
    edges(()=>build(site(h)));
  },7,long?['field']:contexts);
}
module.exports={test,commit,add,assert,point,cold};
