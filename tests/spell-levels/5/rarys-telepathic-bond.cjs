'use strict';
const {run,checkBond,deny,assert,cast,event,authority,K,point,cold}=require('../../dm-spell-minds.cjs');
const h=require('../../../campaign/spell-levels/5/rarys-telepathic-bond.cjs');
run(h,checkBond,build=>{
  for(const change of [f=>f.s.units.guardian.willing=false,f=>f.s.units.guardian.position=point(7),
    f=>delete f.s.units.guardian.scores.int,f=>f.q.targets[0]='guardian',
    f=>f.s.casters[f.actor].components.items.pop()]){
    const f=build('hero',5,'field','ritual');change(f);deny(()=>f.engine.quote(f.s,f.q));
  }
  const g=build();
  g.s.units.ally.scores.int=3;
  for(let i=0;i<5;i++){
    const id='unit-'+i;g.s.units[id]={...cold(g.s.units.guardian),position:i===4?{q:0,r:1,z:0}:point(3+i)};
    g.q.targets.push(id);
  }
  g.s.places.room.cells.push({q:0,r:1,z:0});
  g.a.subjects=g.q.targets.slice();assert.equal(cast(g).effects.length,8);
  g.s.units.ninth={...cold(g.s.units.guardian),position:point(2)};
  g.q.targets.push('ninth');g.a.subjects=g.q.targets.slice();
  deny(()=>g.engine.quote(g.s,g.q));
  const s=cast(build()),t=event(s,'send',{key:'echo',aware:true});
  const lookup=authority(s,t,{words:'Approved'});
  for(const edit of [{target:'ally'},{actor:'ally'},{words:'Not approved'},{key:'unknown'},
    {aware:false},{instance:22},{revision:s.revision+1}])deny(()=>h.send(s,{...t,...edit},lookup));
  deny(()=>h.send(s,t,authority(s,t,{permitted:false,words:'No'})));
  s.places.far={plane:'different',authorized:true};
  s.units.guardian.place='far';deny(()=>h.send(s,t,lookup));
  s.places.far.plane='test';
  const far=h.send(s,t,lookup);assert.deepEqual(K.view(far,'guardian').memories,['Approved']);
  const replay=event(far,'send',{key:'echo',aware:true});
  deny(()=>h.send(far,replay,authority(far,replay,{words:'Repeated'})));
  const back=event(far,'send',{actor:'guardian',target:'hero',key:'back',aware:true});
  assert.deepEqual(K.view(h.send(far,back,authority(far,back,{words:'Reply'})),'hero').memories,['Reply']);
});
