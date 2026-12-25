'use strict';
const {site,assert,point:p,cold,sha,commit}=require('../../dm-spell-ceremony.cjs');
const {advance}=require('../../../campaign/spell-engine/links.cjs');
const {traits}=require('../../../campaign/spell-engine/conditions.cjs');
const {damage}=require('../../../campaign/spell-engine/attacks.cjs');
const h=require('../../../campaign/spell-levels/7/dream-of-the-blue-veil.cjs');
const eq=assert.deepStrictEqual;
function fixture(k,method){
  const f=site(h,k,7),{s,q,a,other}=f;
  q.targets=[k,other];s.units[k].knownWorlds=['far'];s.units[other].position=p(4);
  s.units[other].temp=3;
  s.places.room.plane='material';s.places.room.world='near';
  s.places.field={...cold(s.places.room),world:'far'};
  const subject=method==='born'?other:'gem';
  s.veilOrigins={guide:{kind:method,approved:true,magic:method==='item',subject,world:'far',place:'field',position:p(20)}};
  s.casters[k].components.items.push({id:'gem',type:'veil-origin',quantity:1,owner:k});
  s.effects.push({spell:'bless',caster:other,target:other,concentration:true,rank:1,instance:7,start:0,until:700});
  Object.assign(a,{kind:'dream',method,subject,witness:k,safe:true,surveyed:true,origin:'guide',anchor:p(20),
    to:{place:'field',position:p(23)}});
  return f;
}
function receipt(s,k,kind){
  return {actor:k,kind,reviewed:true,stamp:s.sceneStamp,revision:s.revision,instance:s.last.local.instance};
}
function hit(s,k,target){
  const x=cold(s);
  damage(x,{id:target},{type:'force',sum:2},{magical:true},()=>assert.fail());
  x.revision++;
  const e={...receipt(s,k,'injury'),target,damageConfirmed:true};
  const changed=cold(x);changed.veilDreams['dream-'+e.instance].to.position=p(1);
  assert.throws(()=>h.injury(s,changed,e));
  const out=h.injury(s,x,e);eq(out,h.injury(cold(s),cold(x),e));
  assert.throws(()=>h.injury(s,{...s,revision:s.revision+1},e));return out;
}
function done(s,k,positions){
  const x=advance(s,21599),y=advance(x,1);
  const e={...receipt(x,k,'wake'),uninterrupted:true,safe:true,contactFree:true,positions};
  assert.throws(()=>h.complete(x,advance(x,2),e));assert.throws(()=>h.complete(x,y,{...e,safe:false}));
  const forged=cold(y);forged.casters[k].pools['slot-7'].remaining++;
  assert.throws(()=>h.complete(x,forged,e));
  const n=h.complete(x,y,e);eq(n,h.complete(cold(x),cold(y),cold(e)));
  assert.throws(()=>h.complete(n,y,e));eq(n.casters,s.casters);
  return n;
}
const rows=[];
for(const actor of ['hero','ally'])for(const method of ['born','item']){
  const f=fixture(actor,method),{s,other,q,engine}=f;
  const x=commit(f);eq(x.clock,600);eq(x.casters[actor].pools['slot-7'].remaining,0);
  eq(x.casters[actor].components,s.casters[actor].components);
  for(const k of [actor,other])assert(!traits(x,k).canAct&&!traits(x,k).canMove);
  assert(!x.effects.some(e=>e.spell==='bless'));
  const party=done(x,actor,[p(23),p(24)]);
  for(const k of [actor,other]){eq(party.units[k].place,'field');assert(traits(party,k).canAct)}
  const wounded=hit(x,actor,other);
  eq(wounded.units[other].temp,1);eq(wounded.units[other].hp,x.units[other].hp);
  assert(traits(wounded,other).canAct&&!traits(wounded,actor).canMove);
  const solo=done(wounded,actor,[p(23)]);
  eq(solo.units[other].place,'room');eq(solo.units[actor].place,'field');
  const end=hit(x,actor,actor);eq(end.veilDreams,{});assert(traits(end,other).canAct);
  assert(!advance(end,21600).lastJourney);
  for(const mutate of [n=>n.units[actor].knownWorlds=[],n=>n.units[other].position=p(5),n=>n.units[other].willing=false,
    n=>n.places.field.world='near',n=>n.places.field.plane='another',n=>n.veilOrigins.guide.approved=false,
    n=>n.units[other].conditionImmunities=['unconscious'],method==='born'?n=>n.veilOrigins.guide.subject='guardian':
      n=>n.casters[actor].components.items.pop()]){
    const bad=cold(s);mutate(bad);assert.throws(()=>engine.quote(bad,q));
  }
  rows.push({actor,method,party:sha(party),wounded:sha(solo),cancelled:sha(end)});
}
console.log(JSON.stringify(rows));

