'use strict';
const {site,run,summons,commit,assert,add,roster,point}=require('./dm-spell-ceremony.cjs');
const F=require('../campaign/spell-focus.cjs');
module.exports=function test(h){
  const nature=h.id==='conjure-woodland-beings';
  const start=(rank=4)=>summons(site(h,'hero',rank));
  run(h,summons,({actor,q},s)=>{
    assert.equal(s.clock,nature?0:60);
    const [g]=s.conjurations,k='visitor-0';
    assert.equal(g.initiative,13);assert.equal(g.members.length,q.rank===6?4:2);
    assert.equal(s.last.rolls.length,1);
    const e={actor,revision:s.revision,instance:g.instance,authorized:true,stamp:s.sceneStamp,
      spell:h.id,targets:[k],heard:true,verbal:true,order:'guard'};
    const out=h.command(s,e);
    assert.equal(out.units[k].order,'guard');assert.equal(out.units['visitor-1'].order,'defend');
    out.units[k].hp=0;
    const less=h.finishGroup(out,{...e,revision:out.revision,cause:'zero',target:k});
    assert(!less.units[k]&&less.units['visitor-1']&&less.effects.length);
    F.release(less,actor);
    const end=h.finishGroup(less,{...e,revision:less.revision,cause:'focus',breakVerified:true});
    assert(!end.units['visitor-1']);assert(!end.conjurations.length);
  },()=>{
    for(const group of [1,2,4,8]){
      const f=start(6);f.a.group=group;
      f.a.roster=roster(group*2,nature?'fey':'elemental',2/group);
      for(const [i,u] of f.a.roster.entries()){
        u.position={q:i%8+1,r:Math.floor(i/8)+1,z:0};
        f.s.places.room.cells.push(u.position);
      }
      f.q.point=f.a.roster[0].position;
      const out=commit(f);assert.equal(out.conjurations[0].members.length,group*2);
      f.a.roster[0].cr+=0.25;assert.throws(()=>commit(f));
    }
    assert.throws(()=>commit(start(7)));
    for(const change of [f=>f.a.roster[1].position=point(7),f=>f.a.roster[1].position=point(1),
      f=>f.a.roster[1].position=point(25),f=>f.a.placement=false,f=>f.a.roster[1].type='humanoid',
      f=>f.a.roster.pop(),f=>f.s.blocked=true]){
      const f=start();change(f);assert.throws(()=>commit(f));
    }
    if(nature){
      const f=start();
      f.s.casters[f.actor].components.items=[];
      add(f,'holly-berries',0);assert.throws(()=>commit(f));
      f.s.casters[f.actor].components.items[0].quantity=2;
      assert.equal(commit(f).casters[f.actor].components.items[0].quantity,2);
    }
  },6,nature?['field','board','room']:['field']);
};
