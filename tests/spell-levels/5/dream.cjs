'use strict';
const {run,checkDream,deny,assert,cast,event,authority,K,view,Links,point,low,high,absent,cold}=require('../../dm-spell-minds.cjs');
const h=require('../../../campaign/spell-levels/5/dream.cjs');
run(h,checkDream,build=>{
  for(const change of [f=>f.s.units.hero.familiar=[],f=>f.a.familiar=false,f=>f.a.contactApproved=false,
    f=>f.s.units.guardian.sleeps=false,f=>f.s.units.guardian.place='elsewhere',
    f=>f.s.units.ally.willing=false,f=>f.a.touch=false,f=>f.s.units.ally.position=point(2),
    f=>{f.a.monster=true;f.a.sample='unknown'}]){
    const f=build();
    f.q.targets=f.a.subjects=['ally'];f.a.touch=true;
    f.s.places.elsewhere={plane:'foreign',authorized:true};
    change(f);deny(()=>f.engine.quote(f.s,f.q));
  }
  const f=build();
  f.q.targets=f.a.subjects=['ally'];f.a.touch=true;
  f.s.units.guardian.asleep=false;
  const waiting=cast(f);
  assert(h.restrictions(waiting,'ally').waiting);
  const e=event(waiting,'asleep',{actor:'ally',sleep:'night'});
  deny(()=>h.trance(waiting,e));
  assert(!h.restrictions(h.trance(waiting,{...e,kind:'leave'}),'ally'));
  waiting.units.guardian.asleep=true;
  const entered=h.trance(waiting,e);
  const reply=event(entered,'say',{actor:'guardian',target:'ally',messenger:'ally',sleep:'night',key:'reply'});
  const next=h.exchange(entered,reply,authority(entered,reply,{language:'common',words:'Reply'}));
  assert.deepEqual(K.view(next,'ally').memories,['Reply']);
  const image=event(next,'shape',{actor:'ally',messenger:'ally',key:'scene',sleep:'night'});
  deny(()=>h.exchange(next,image,authority(next,image,{words:'Unapproved'})));
  const done=h.exchange(next,image,authority(next,image,{imageApproved:true,words:'Blue'}));
  assert.deepEqual(K.view(done,'guardian').memories,[]);
  const g=build();g.a.monster=true;g.a.sample='sample';
  g.s.casters.hero.components.items.push({id:'sample',type:'body-sample',owner:'hero',quantity:1,
    approved:true,subject:'guardian'});
  const s=cast(g);
  const t=event(s,'nightmare',{messenger:'hero',key:'dream',sleep:'night'});
  const message=authority(s,t,{words:'One two three four five six seven eight nine ten'});
  deny(()=>h.exchange(s,t,authority(s,t,{words:'One two three four five six seven eight nine ten eleven'}),view(s),low));
  deny(()=>h.exchange(s,{...t,words:'Injected'},message,view(s),low));
  const miss=h.exchange(s,t,message,view(s),high);
  assert(!h.blocksRest(miss,'guardian','night'));
  const hurt=h.exchange(s,t,message,view(s),(n,i)=>i===0?n:1);
  assert.deepEqual(hurt.lastMind.rolls.map(r=>r.value),[20,1]);
  assert(h.blocksRest(hurt,'guardian','night'));
  assert(!h.blocksRest(hurt,'guardian','other'));
  const again={...t,revision:hurt.revision};
  deny(()=>h.exchange(hurt,again,authority(hurt,again,{words:'Again'}),view(hurt),low));
  const expired=Links.advance(hurt,28800);
  assert(!h.restrictions(expired,'hero')&&h.blocksRest(expired,'guardian','night'));
  const wake=event(expired,'wake',{actor:'guardian',sleep:'night',messenger:'hero'});
  deny(()=>h.wake(expired,wake,view(expired),low));
  expired.units.guardian.asleep=false;
  const awake=h.wake(expired,wake,view(expired),high);
  assert.deepEqual(awake,h.wake(cold(expired),wake,view(expired),high));
  assert.equal(awake.units.guardian.hp,102);assert.equal(awake.lastMind.rolls.length,3);
  assert(awake.lastDream.denyBenefits);assert.equal(K.view(awake,'guardian').memories.length,1);
  deny(()=>h.wake(awake,{...wake,revision:awake.revision},view(awake),absent));
});
