'use strict';
const {site,add,commit,view}=require('../../dm-spell-ceremony.cjs');
const {assert,p,cold,turn,clock,action,deny,report,no,pass,fail}=require('../../dm-spell-wall.cjs');
const h=require('../../../campaign/spell-levels/5/hallow.cjs');
const f=site(h,'hero',5),{s,a,q,actor,other}=f;
s.turnNo=1;q.point=p(1);
Object.assign(a,{touch:true,surveyed:true,clearVolume:true,origin:q.point,radius:10,exclude:['fey'],
  extra:{mode:'energy-protection',scope:'all',damage:'fire'}});
for(const u of Object.values(s.units)){u.saves.cha=0;u.type='humanoid'}
s.units.guardian.type='fiend';
s.units[other].position=p(4);
s.units[other].conditions=[{kind:'charmed',id:'c-1',caster:'guardian'},
  {kind:'frightened',id:'f-2',caster:actor}];
deny(f,()=>{});
add(f,'herbs-oils-incense',100000);
deny(f,a=>a.touch=false);
deny(f,a=>a.radius=65);
deny(f,a=>a.extra.damage='piercing');
deny(f,a=>a.extra.mode='custom');
const out=commit(f,no),row=out.effects.find(t=>t.spell===h.id);
assert.equal(out.clock,86400);
assert(!out.casters[actor].components.items.some(t=>t.type==='herbs-oils-incense'&&t.quantity));
assert.equal(out.casters[actor].pools['slot-5'].remaining,s.casters[actor].pools['slot-5'].remaining-1);
assert(!row.concentration&&row.until===null);
assert(h.blocksEntry(out,'guardian','room',p(3)));
assert(h.prevents(out,actor,'guardian','charmed'));
const fae=cold(out);fae.units.guardian.type='fey';
assert(!h.blocksEntry(fae,'guardian','room',p(3)));
const flags=state=>h.traits(state,other);
function cross(state,q,attempt,draw){
  const n=cold(state);n.revision++;n.units[other].position=p(q);
  const e=action(state,'move',{instance:row.instance,actor:other,attempt});
  return h.boundary(state,n,e,view(n),draw);
}
const enter=cross(out,3,true,fail);
assert.deepEqual(enter.units[other].conditions.map(c=>c.id),['f-2']);
assert.deepEqual(flags(enter),{resist:['fire']});
const next=turn(enter,other);
const immune=h.boundary(enter,next,action(enter,'turn-start',{instance:row.instance,actor:other,
  turn:next.turnNo,attempt:true}),view(next),pass);
assert.deepEqual(flags(immune),{});
const left=cross(immune,4,false,no);
assert(!left.effects.find(t=>t.spell===h.id).ignore.length);
const back=cross(left,3,false,no);
assert.throws(()=>cross(cross(back,4,false,no),3,true,no));
assert.deepEqual(flags(clock(back,86400)),{resist:['fire']});
// Inspect the other host rider paths without replaying the same 24-hour
// ceremony. These are measured projections only, not additional paid casts.
function projected(extra){
  const t=cold(s);t.localChoice.extra=extra;
  const {data}=h.bind(t,q,view(t),null,{id:h.id,rank:q.rank,pool:'slot-5'},{pool:'slot-5'}).result;
  const n=cold(enter);n.effects.find(t=>t.spell===h.id).extra=data.extra;
  return n;
}
const personal=(mode,m={})=>projected({mode,scope:'all',...m});
assert(flags(personal('courage')).cannotBeFrightened);
assert(flags(personal('fear',{scope:'type',type:'humanoid'})).frightened);
assert.deepEqual(flags(personal('energy-vulnerability',{damage:'cold'})),{vulnerable:['cold']});
assert(flags(personal('extradimensional-interference')).blocks.includes('teleport'));
const tongues=personal('tongues',{scope:'followers',leader:'test'});
tongues.units[other].follows=['test'];
assert(h.understands(tongues,other,actor)&&!h.understands(tongues,other,'guardian'));
const field=mode=>h.field(projected({mode}),'room',p(2));
assert.equal(field('darkness').blocksLightBelow,5);
assert.equal(field('daylight').blocksDarknessBelow,5);
assert.equal(field('silence').soundIn,false);
assert(field('everlasting-rest').blocksRaisingInterred);
const overlap=site(h,'ally',7);
overlap.s.effects=[cold(row)];overlap.s.effects[0].start=0;
overlap.q.point=p(1);
Object.assign(overlap.a,{touch:true,surveyed:true,clearVolume:true,origin:p(1),radius:5,exclude:[],extra:null});
add(overlap,'herbs-oils-incense',100000);
const ok=overlap.engine.quote(overlap.s,overlap.q);
const pending=overlap.engine.commit(overlap.s,overlap.q,ok,null,no);
const paid=overlap.engine.progress(pending,pending.revision,86400,false,no);
assert(paid.last.events[0].overlap&&paid.effects.length===1);
assert.equal(paid.casters.ally.pools['slot-7'].remaining,overlap.s.casters.ally.pools['slot-7'].remaining-1);
report(f,out,{hours:24,permanent:true,paidOverlap:{actor:'ally',rank:7},entry:true,riderProjections:9});
