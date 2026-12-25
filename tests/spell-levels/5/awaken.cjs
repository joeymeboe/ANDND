'use strict';
const {site,run,awaken,commit,assert}=require('../../dm-spell-ceremony.cjs');
const h=require('../../../campaign/spell-levels/5/awaken.cjs');
const start=()=>awaken(site(h));
run(h,awaken,({actor,other},s)=>{
  const target='guardian',u=s.units[target],instance=s.last.local.instance;
  assert.equal(s.clock,28800);assert.equal(u.scores.int,10);assert(u.languages.includes('common'));
  assert(!s.casters[actor].components.items.some(i=>i.type==='agate'&&i.quantity));
  assert.equal(s.awakenings[target].phase,'charmed');
  const e={actor,stamp:s.sceneStamp,kind:'harm',harmful:true,companion:true,by:other,authorized:true,
    instance,target,revision:s.revision};
  assert.throws(()=>h.follow(s,{...e,companion:false}));
  const next=h.follow(s,e);assert(!next.effects.length);
  assert.throws(()=>h.follow(next,e));
  assert.equal(next.units[target].scores.int,10);
  const after=h.follow(next,{...e,revision:next.revision,kind:'attitude',friendly:false,treatmentReviewed:true});
  assert.equal(after.awakenings[target].phase,'independent');
  s.clock+=30*86400-1;assert.throws(()=>h.follow(s,{...e,kind:'expiry'}));
  s.clock++;assert.equal(h.follow(s,{...e,kind:'expiry'}).awakenings[target].phase,'undecided');
},()=>{
  const f=start(),u=f.s.units.guardian;
  u.type='plant';u.scores.int=null;assert.throws(()=>commit(f));
  f.a.plant={verified:true,for:'guardian',template:'test-plant',speed:20,humanSenses:true,articulation:true};
  assert.equal(commit(f).units.guardian.speed,20);
  for(const change of [f=>f.s.units.guardian.scores.int=4,f=>f.s.units.guardian.size='gargantuan',
    f=>f.s.units.guardian.type='humanoid',f=>f.s.blocked=true,f=>f.a.language='unknown',
    f=>f.s.casters[f.actor].components.items.at(-1).copper--]){
    const g=start();change(g);assert.throws(()=>commit(g));
  }
});
