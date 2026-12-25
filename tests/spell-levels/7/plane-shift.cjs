'use strict';
const A=require('../../spell-world/authority.cjs');
const {assert,eq,cold,hash,none,reject,p}=require('../3/catnap.cjs');
const h=require('../../../campaign/spell-levels/7/plane-shift.cjs');
function room(actor,counter=false){
  const f=A.fixture(actor,h.id,7,{build:h.handler,counter}),{s,other,a}=f;
  for(const u of Object.values(s.units))Object.assign(u,{canLinkHands:true,ac:13,reachFeet:5,saves:{cha:0,wis:0}});
  Object.assign(s.casters[actor].components.items[0],{type:'forked-metal-rod',attunedPlane:'two'});
  s.places.hall.plane='two';
  s.planeRoutes={[actor]:{route:{kind:'general',plane:'two',place:'hall',approved:true,
    inOrNear:true,positions:[p(10,0),p(11,0)]}}};
  Object.assign(a,{authorized:true,contactFree:true,handsLinked:true,ring:[actor,other],rod:'material',destination:'route'});
  delete a.touch;delete a.subject;
  return f;
}
function general(actor){
  const f=room(actor),{s,q,other,a,engine}=f,rod=s.casters[actor].components.items[0];
  const route=s.planeRoutes[actor].route;
  rod.copper--;reject(f);rod.copper++;
  rod.attunedPlane='other';reject(f);rod.attunedPlane='two';
  rod.type='components';reject(f);rod.type='forked-metal-rod';
  a.rod='wrong';reject(f);a.rod='material';
  a.authorized=false;reject(f);a.authorized=true;
  a.handsLinked=false;reject(f);a.handsLinked=true;
  s.units[other].willing=false;reject(f);s.units[other].willing=true;
  s.units[other].canLinkHands=false;reject(f);s.units[other].canLinkHands=true;
  s.units[other].position=p(2,0);reject(f);s.units[other].position=p(1,0);
  s.blocked=1;reject(f);delete s.blocked;
  route.approved=false;reject(f);route.approved=true;
  route.positions[1]=p(10,0);reject(f);route.positions[1]=p(11,0);
  s.places.hall.authorized=false;reject(f);s.places.hall.authorized=true;
  s.places.hall.plane='one';reject(f);s.places.hall.plane='two';
  s.units.pack={kind:'object',occupies:false,place:'room',position:p(1,0),carriedBy:other};
  assert.throws(()=>engine.quote(s,{...q,rank:8}));
  const quote=engine.quote(s,q);
  assert(!JSON.stringify(quote).includes('hall'));
  const stale=cold(s);stale.planeRoutes[actor].route.positions[1]=p(12,0);
  assert.throws(()=>engine.commit(stale,q,quote,null,none));
  const {next:n,rec}=A.pay(f);
  assert(n.last.local.moved);eq(n.effects,[]);eq(n.turn.actions,0);
  eq(n.units[actor].position.q,10);eq(n.units[other].position.q,11);
  eq(n.units[actor].place,'hall');eq(n.units[other].place,'hall');
  eq(n.units.pack.position,n.units[other].position);eq(n.units.pack.place,'hall');
  eq(n.units.watcher,s.units.watcher);eq(n.casters[actor].components.items[0],rod);
  return {id:h.id,actor,rank:q.rank,action:s.turn.actions-n.turn.actions,
    debit:s.casters[actor].pools['slot-7'].remaining-n.casters[actor].pools['slot-7'].remaining,
    restored:hash(rec),retained:rod.copper};
}
function circle(actor){
  const f=room(actor),{s,q,a,other}=f;
  const members=[actor,other];
  const cells=[p(10,0),p(11,0),p(10,1),p(11,1)],site=s.places.hall;
  site.cells.push(...cells.slice(2));site.landingOrder.push(...cells.slice(2));
  const points=[p(2,0),p(3,1),p(3,2),p(2,2),p(1,2),p(0,2),p(0,1)];
  for(const [i,position] of points.entries()){
    if(position.r)s.places.room.cells.push(position);
    const k='guest-'+i;
    s.units[k]={...cold(s.units[other]),position};
    q.targets.push(k);members.push(k);
  }
  a.ring=members;
  s.circles={known:{approved:true,permanent:true,place:'hall',position:cells[0]}};
  s.planeRoutes[actor].route={kind:'circle',approved:true,sequence:'known',plane:'two',place:'hall',surveyed:true,cells};
  reject(f);s.circleKnowledge={[actor]:['known']};
  s.circles.known.permanent=false;reject(f);s.circles.known.permanent=true;
  site.landingComplete=false;reject(f);site.landingComplete=true;
  q.targets.push('watcher');a.ring.push('watcher');reject(f);q.targets.pop();a.ring.pop();
  s.units.resident={...cold(s.units[other]),place:'hall',position:p(10,0)};
  const {next,rec}=A.pay(f);
  eq(next.units.resident,s.units.resident);
  const results=members.map(k=>next.units[k].position);
  assert(members.every(k=>next.units[k].place==='hall'));
  eq(new Set(results.map(p=>[p.q,p.r].join('/'))).size,9);
  eq(results.map(p=>[p.q,p.r]),[[11,0],[10,1],[11,1],[9,0],[12,0],[8,0],[13,0],[7,0],[14,0]]);
  return hash(rec);
}
function hostile(actor){
  const f=room(actor),{s,q,a,other}=f,t=s.units[other];
  a.reachConfirmed=true;delete a.ring;delete a.handsLinked;
  const route=s.planeRoutes[actor].route={kind:'banish',approved:true,plane:'two',randomComplete:true,
    choices:[{place:'hall',position:p(8,0)},{place:'hall',position:p(16,0)}]};
  reject(f);t.willing=false;
  t.position=p(2,0);reject(f);t.position=p(1,0);
  route.randomComplete=false;reject(f);route.randomComplete=true;
  route.choices[1].position=p(8,0);reject(f);route.choices[1].position=p(16,0);
  assert.throws(()=>f.engine.quote(s,{...q,targets:[other,actor]}));
  const roll=(...results)=>(sides,i)=>{eq(sides,i<2?20:2);return results[i]};
  const miss=A.pay(f,roll(1)),save=A.pay(f,roll(20,20));
  assert(!miss.next.last.events[0].attack.passes&&!miss.next.last.events[0].save);
  assert(save.next.last.events[0].save.passes&&!save.next.last.local.moved);
  eq(miss.next.units,s.units);eq(save.next.units,s.units);
  const first=A.pay(f,roll(20,1,1)),second=A.pay(f,roll(20,1,2));
  eq(first.next.units[other].position,p(8,0));eq(second.next.units[other].position,p(16,0));
  eq(second.next.units[other].place,'hall');eq(second.next.units[actor],s.units[actor]);
  eq(second.next.effects,[]);eq(second.next.last.rolls.length,3);
  s.wards={seal:{spell:'gate-seal',place:'hall',corner:p(16,0),start:0,until:null}};
  const blocked=A.pay(f,roll(20,1,2));
  eq(blocked.next.units,s.units);eq(blocked.next.last.rolls.length,3);
  return {miss:hash(miss.rec),save:hash(save.rec),banish:[hash(first.rec),hash(second.rec)],blocked:hash(blocked.rec)};
}
function solo(actor){
  const f=room(actor),{s,q,a,other}=f;
  q.targets=[];delete a.handsLinked;delete a.ring;
  s.planeRoutes[actor].route.positions=[p(10,0)];
  const {next,rec}=A.pay(f);
  eq(next.units[actor].place,'hall');eq(next.units[other],s.units[other]);eq(next.last.rolls,[]);
  return hash(rec);
}
function blocked(actor){
  const f=room(actor),{s}=f;
  const results=[];
  for(const [place,corner] of [['room',p(0,0)],['hall',p(10,0)]]){
    s.wards={seal:{spell:'gate-seal',place,corner,start:0,until:101}};
    const refused=A.pay(f);
    eq(refused.next.units,s.units);assert(!refused.next.last.local.moved);
    s.wards.seal.until=100;
    assert(A.pay(f).next.last.local.moved);results.push(hash(refused.rec));
  }
  s.wards={ward:{spell:'forbiddance',place:'hall',floor:[p(10,0),p(11,0)],height:30,start:0,until:null}};
  assert(!A.pay(f).next.last.local.moved);
  delete s.wards;
  s.effects.push({spell:'mordenkainens-private-sanctum',origin:p(0,0),place:'room',seals:['planes'],
    feet:10,start:0,until:null});
  assert(!A.pay(f).next.last.local.moved);
  return results;
}
function counter(actor,kind){
  const f=room(actor,true),{s,engine,other}=f,{reader,rec,next}=A.pay(f);
  assert(next.interrupt);eq(next.units,s.units);
  const command=engine.offers(next).find(x=>x.kind===kind&&(kind==='pass'||x.approval.rank===7));
  const resumed=reader.append(cold(rec),{kind:'respond',command},none);
  const n=reader.restore(cold(resumed));eq(n,resumed.state);
  eq(n.casters[other].pools['slot-7'].remaining,s.casters[other].pools['slot-7'].remaining-Number(kind==='counter'));
  eq(n.casters[actor].components,s.casters[actor].components);
  if(kind==='counter'){eq(n.units,s.units);assert(n.last.countered)}
  else assert(n.last.local.moved);
  return hash(resumed);
}
function test(actor){
  return {...general(actor),solo:solo(actor),circle:circle(actor),...hostile(actor),wards:blocked(actor),
    counter:counter(actor,'counter'),pass:counter(actor,'pass')};
}
module.exports={test};
if(require.main===module)console.log(JSON.stringify(['hero','ally'].map(test),null,2));
