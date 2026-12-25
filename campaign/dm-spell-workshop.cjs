'use strict';
// Trusted workspace. Objects here are not character inventory, usable magic
// items, passage grants or arbitrary actor templates. Only a reviewed placement
// creates an entry. The public request supplies a point and an opaque choice.
const {isDeepStrictEqual:equal}=require('node:util');
const {ceremony,check,valid}=require('./dm-spell-ceremony.cjs');
const {choice,sync}=require('./spell-rulings/host.cjs');
const {key,distance}=require('./spell-world/geometry.cjs');
const {empty,measured}=require('./spell-world/relocation.cjs');
const sizes=['tiny','small','medium','large'];
const positive=n=>Number.isSafeInteger(n)&&n>0;
function within(size,n){
  check(Array.isArray(size)&&size.length===3&&size.every(x=>positive(x)&&x<=n));
}
function workspace(s,q,o,scene,feet){
  const room=choice(s.workshops,o.place);
  check(room.authorized===true&&Number.isSafeInteger(room.revision)&&room.revision>=0&&
    room.revision<Number.MAX_SAFE_INTEGER&&o.workRevision===room.revision&&
    room.stamp===o.stamp&&room.owner===q.actor&&o.nonblocking===true&&o.permitted===true&&
    room.objects&&valid(o.job)&&Object.hasOwn(room.jobs,o.job));
  const plan=choice(room.jobs,o.job);
  const p=measured(s,o.place,q.point);
  check(plan.spell===q.id&&plan.approved===true&&plan.actor===q.actor&&
    plan.revision===room.revision&&key(p)===key(plan.position)&&
    distance(s.units[q.actor].position,p)<=feet&&scene.ray(s.units[q.actor].position,p).clear&&
    Object.values(s.units).every(u=>u.place!==o.place||(u.width??1)===1)&&empty(s,o.place,p));
  const present=Object.entries(room.objects).filter(([,v])=>key(v.position)===key(p));
  const data={place:o.place,position:p,revision:room.revision,job:o.job,plan};
  if(q.id==='creation'){
    check(!present.length&&valid(plan.result)&&!(plan.result in room.objects));
  }else{
    check(present.length===1&&present[0][0]===plan.input);
    const v=choice(room.objects,plan.input);
    check(v.kind==='object'&&v.id===plan.input&&v.unattended===true&&!v.occupant&&!v.owner&&
      !v.shadow&&!v.creature&&v.approved===true&&v.magic===false&&
      (feet>5||o.touch===true));
    data.before=v;
  }
  return data;
}
function product(s,c,d,object){
  const {place,position,revision,plan,job,before}=d,room=choice(s.workshops,place);
  check(room.revision===revision&&equal(plan,room.jobs[job])&&
    (!before||equal(before,room.objects[plan.input])));
  const id=plan.result||plan.input;
  check(valid(id)&&(!before?!(id in room.objects):id===before.id));
  room.objects[id]={id,position,kind:'object',unattended:true,approved:true,
    origin:{spell:c.id,caster:c.actor,instance:c.instance,rank:c.rank},...object};
  delete room.jobs[job];
  room.revision++;
}
function workshop(opts,review,finish){
  const {feet,touch,visible,...spec}=opts;
  return ceremony({...spec,range:touch?['point','touch',null]:['point','feet',feet],
    target:{kind:'point',range:feet,sight:!!visible},
    inspect(s,q,o,scene){
      const data=workspace(s,q,o,scene,feet);
      check(!data.before||!data.plan.result||data.plan.result===data.before.id);
      review(data,s,q,o,scene);
      return data;
    },apply:finish});
}
function expire(s,e){
  sync(s,e);
  const room=choice(s.workshops,e.place),v=choice(room.objects,e.object);
  check(!s.pending&&!s.interrupt&&e.reviewed===true&&room.authorized&&room.revision===e.workRevision&&
    v.origin?.spell==='creation'&&v.origin.caster===e.actor&&v.origin.instance===e.instance&&
    v.shadow===true&&v.until<=s.clock&&v.unattended&&e.clear===true);
  const out=structuredClone(s),w=out.workshops[e.place];
  delete w.objects[e.object];w.revision++;
  out.effects=out.effects.filter(t=>!(t.spell==='creation'&&t.instance===e.instance&&t.caster===e.actor));
  out.revision++;
  return out;
}
module.exports={workshop,check,product,valid,positive,sizes,within,expire};
