'use strict';
const {build,reject,event,order,assert,no,sha,cold,add,point}=require('./create-magen.cjs');
const h=require('../../../campaign/spell-levels/7/simulacrum.cjs');
const f=build(h,'hero'),{s,q,a,actor,r,other,engine}=f;
Object.assign(r,{source:'reviewed-sheet',from:'maker',species:'fixture',unequipped:true,
  type:'humanoid',level:s.casters.hero.level});
Object.assign(s.units.hero,{species:r.species,hp:r.hp,maxHp:r.hp,unarmoredAC:r.ac,
  speed:r.speed,initiativeMod:r.initiative,items:['example-pack']});
s.units[other].origin='friend';
q.targets=[actor];
Object.assign(a,{subject:actor,sourceOrigin:'maker',digest:sha(r),appearanceVerified:true,
  blank:'sculpture',friends:[other],replacing:[1],cleanupApproved:true});
s.replicaBook.blanks={sculpture:{verified:true,owner:actor,ready:true,place:'room',
  position:point(1),material:'ice',lifeSized:true,sampleInside:true,sampleFrom:'maker'}};
s.replicaBook.laboratories={site:{place:'room',verified:true,alchemical:true,
  supplies:{first:{type:'rare-herbs-minerals',owner:actor,verified:true,copper:20000}}}};
s.replicaBook.records.push({member:'prior',spell:h.id,instance:1,start:0,until:null,caster:actor,
  casterOrigin:'maker',origin:'old-identity',profile:'prior-sheet',pin:'old-pin'});
s.units.prior={place:'room',position:point(4),kind:'creature',origin:'old-identity',type:'construct',
  profile:'prior-sheet',pin:'old-pin',owner:actor,replica:1,items:[],hp:5,maxHp:5};
add(f,'ruby-powder',150000);
reject(f,a=>a.replacing=[]);
reject(f,(_,s)=>s.replicaBook.blanks.sculpture.sampleFrom='friend');
reject(f,a=>a.member='prior');
reject(f,(_,s)=>s.units.hero.type='construct');
const pending=engine.commit(s,q,engine.quote(s,q),null,no);
assert.equal(pending.pending.remaining,43200);
const last=engine.progress(pending,pending.revision,43199,false,no);
const cancel=engine.progress(last,last.revision,0,true,no);
assert(cancel.units.prior&&!cancel.units[a.member]);
assert.deepEqual(cancel.casters,s.casters);
last.replicaInterval={verified:true,stamp:last.sceneStamp,revision:last.revision,token:a.token,
  sourceOrigin:'maker',casterOrigin:'maker',place:a.place,from:0,through:43200,maxFeet:5};
const far=cold(last);far.replicaInterval.maxFeet=10;
assert.throws(()=>engine.progress(far,far.revision,1,false,no));
const paid=engine.progress(cold(last),last.revision,1,false,no);
assert.equal(paid.casters.hero.pools['slot-7'].remaining,0);
assert.equal(paid.casters.hero.components.items.at(-1).quantity,0);
assert(!paid.units.prior);
const row=paid.replicaBook.records.at(-1),u=paid.units[a.member];
assert.equal(u.type,'construct');assert.equal(u.maxHp,15);assert.deepEqual(u.items,[]);
assert.equal(row.slots['slot-7'].remaining,0);assert(!row.canLearn&&!row.canRecoverSlots);
const command=order(paid,actor,h.id),bad=cold(paid);
bad.units[a.member].origin='other-identity';
assert.throws(()=>h.command(bad,command));
assert.throws(()=>h.command(paid,{...command,heard:false}));
const active=h.command(paid,command);
const payment={...event(active,actor,h.id),kind:'spent-slot',receipt:'one',paidBy:a.newOrigin,
  useVerified:true,pool:'slot-1',rank:1};
const used=h.debit(active,payment);
assert.equal(used.replicaBook.records.at(-1).slots['slot-1'].remaining,row.slots['slot-1'].remaining-1);
assert.deepEqual(used.casters,paid.casters);
assert.throws(()=>h.debit(used,{...payment,revision:used.revision}));
const wounded=cold(used);wounded.units[a.member].hp-=3;
const repair={...event(wounded,actor,h.id),kind:'repair',hp:2,authorized:true,present:true,lab:'site',batch:'first'};
assert.throws(()=>h.repair(wounded,{...repair,hp:3}));
const healed=h.repair(wounded,repair);
assert.equal(healed.units[a.member].hp,14);
assert.equal(healed.replicaBook.laboratories.site.supplies.first.copper,0);
const zero=cold(healed);zero.units[a.member].hp=0;
const ended=h.end(zero,{...event(zero,actor,h.id),kind:'retire',cleanupApproved:true,cause:'zero'});
assert(!ended.units[a.member]&&ended.units[actor]);
console.log(JSON.stringify({id:h.id,rows:[{actor,rank:q.rank,seconds:paid.clock,context:s.context,
  previousReplaced:true,copiedMax:15,copiedSlot7:0,repairCost:20000,paid:sha(paid),retired:sha(ended)}]},null,2));
