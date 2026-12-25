'use strict';
const h=require('../../../campaign/spell-levels/5/planar-binding.cjs');
const {site,sha}=require('../../dm-spell-ceremony.cjs');
const {event,assert,cold,point,add,invalid,no}=require('../../dm-spell-called.cjs');
const outputs=[];
for(const actor of ['hero','ally'])for(let rank=5;rank<=7;rank++){
  const f=site(h,actor,rank),{s,q,a,engine}=f;
  q.targets=['guardian'];Object.assign(a,{target:'guardian',independent:true,defensesReviewed:true,started:0});
  const u=s.units.guardian;
  a.identity='subject';
  Object.assign(u,{identity:a.identity,type:['celestial','elemental','fiend'][rank-5],saves:{cha:2}});
  add(f,'jewel',100000);
  const quote=engine.quote(s,q),begun=engine.commit(s,q,quote,null,no);
  assert.equal(begun.pending.remaining,3600);assert.deepEqual(begun.casters,s.casters);
  const mid=engine.progress(begun,begun.revision,3599,false,no);
  const finish=(s,die)=>engine.progress(s,s.revision,1,false,()=>die);
  assert.throws(()=>finish(mid,1));
  const abort=engine.progress(mid,mid.revision,0,true,no);
  assert.deepEqual(abort.casters,s.casters);
  mid.bindingTrace={start:0,end:3600,verified:true,continuousRange:true,actor,
    target:'guardian',identity:a.identity,stamp:s.sceneStamp,revision:mid.revision};
  for(const die of [1,20]){
    const out=finish(mid,die);
    assert.deepEqual(out,finish(cold(mid),die));
    assert.equal(out.last.events[0].save.passes,die===20);assert.equal(out.clock,3600);
    const p=out.casters[actor],key='slot-'+rank;
    assert.equal(p.pools[key].remaining,s.casters[actor].pools[key].remaining-1);
    assert.equal(p.components.items.find(i=>i.type==='jewel')?.quantity??0,0);
    assert.deepEqual(out.casters[f.other],s.casters[f.other]);
    outputs.push({actor,rank,context:'field',save:die===20,seconds:3600,digest:sha(out)});
    if(die===1){
      const g=out.calls[0];assert.equal(g.until-out.clock,[1,10,30][rank-5]*86400);
      const order=event(out,g,{order:'guard',orderApproved:true,understood:true,hostile:true,targets:['guardian']});
      const ordered=h.command(out,order);
      assert.equal(ordered.calls[0].instruction.literal,true);
      const done=h.complete(ordered,event(ordered,g,{order:'guard',samePlane:false,taskComplete:true}));
      assert.deepEqual(done.calls[0].returnTo,g.returnPoint);
      assert.throws(()=>h.finishGroup(out,event(out,g,{cause:'expiry'})));
      out.clock=g.until;
      const expired=h.finishGroup(out,event(out,g,{cause:'expiry'}));
      assert.deepEqual(expired.units,s.units);assert.equal(expired.calls.length,0);
    }else assert(!out.calls&&out.effects.length===0);
  }
  if(actor==='hero'&&rank===5){
    invalid(f,s=>s.units.guardian.type='humanoid',s=>s.units.guardian.summon=true,
      s=>s.casters[actor].components.items.at(-1).copper--,s=>s.units.guardian.position=point(13));
    for(const change of [v=>v.bindingTrace.continuousRange=false,v=>v.bindingTrace.end--,
      v=>v.bindingTrace.revision--,v=>v.units.guardian.identity='new-subject',
      v=>v.units.guardian.position=point(13),v=>v.units.guardian.dead=true]){
      const bad=cold(mid);change(bad);assert.throws(()=>finish(bad,1));
    }
  }
}
console.log(JSON.stringify({id:h.id,outputs}));
