'use strict';
// Disposable measured places only. Both casters use real earned grants,
// component selection, clock, interruption and private replay.
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const {field,pay,event,turn,cold,denied,p}=require('../3/magic-circle.cjs');
const {hash}=require('../../../campaign/spell-world/surfaces.cjs');
const {grid,rail}=require('../../spell-world/geometry.cjs');
const {advance}=require('../../../campaign/spell-engine/links.cjs');
const Path=require('../../../campaign/spell-world/path.cjs');
const Stride=require('../../../campaign/spell-world/stride.cjs');
const {wall}=require('../../../campaign/spell-world/space.cjs');
const Gate=require('../../../campaign/spell-levels/4/gate-seal.cjs');
const h=require('../../../campaign/spell-levels/7/mordenkainens-magnificent-mansion.cjs');
const gate=(q,...starts)=>({reviewed:true,clear:true,width:5,height:10,
  position:p(q,0),approaches:starts.map(i=>p(i,0))});
function layout(n=2){
  const {cells,links}=grid([rail(2*n)]);
  cells.push(p(0,0,1));
  return {authorized:true,complete:true,cubes:rail(n),cells,links,foyer:gate(0,1),
    style:'pine',staff:'mist',attire:'silver',goods:[{id:'cup',created:true,at:p(1,0)}]};
}
function setup(k){
  const a={surveyed:true,portalsComplete:true,designated:true,casterInstance:1,guests:[],
    entrance:gate(2,1,3),layout:layout()};
  const f=field(h,k,7,a,{width:62,height:1,seconds:60}),{s,other}=f;
  s.units[k].instance=1;s.units[other].instance=2;s.units.watcher.instance=3;
  a.guests=[{id:other,instance:2}];
  const room=s.places.room;
  room.landingComplete=true;room.landingOrder=room.cells.slice();
  room.cells.push(p(2,0,1),p(60,0,1),p(61,0,1));
  return f;
}
function admission(f){
  const {a,s,q,engine,other}=f,k=q.actor;
  const stock=s.casters[k].components.items;
  eq(stock.map(x=>[x.type,x.copper,x.quantity,x.owner]),[
    ['ivory-portal',500,1,k],['polished-marble',500,1,k],['silver-spoon',500,1,k]]);
  for(const item of stock){
    item.copper--;denied(f);item.copper++;
    item.owner=other;denied(f);item.owner=k;
  }
  for(const change of [{rank:6},{rank:8},{point:p(2,0)},{mode:'ritual'},{decision:'missing'}])
    assert.throws(()=>engine.quote(s,{...q,...change}));
  const orig=a.entrance;
  a.entrance=gate(60,59);a.layout=layout(50);
  const quote=engine.quote(s,q);
  assert(!/guest|attire|pine|cup|watcher|mist|layout|foyer|test-item/.test(JSON.stringify(quote)));
  a.layout=layout(51);denied(f);a.layout=layout();
  a.layout.cubes.pop();denied(f);a.layout=layout();
  a.entrance=gate(61,60);denied(f);a.entrance=orig;
  for(const [obj,prop,bad] of [[a.entrance,'height',15],[a.entrance,'width',10],
    [a.entrance,'approaches',[p(4,0)]],[a.layout.foyer,'clear',false],[a.layout,'complete',false],
    [a.layout,'authorized',false],[a,'guests',[...a.guests,...a.guests]],[a,'designated',false],
    [a,'portalsComplete',false],[a,'casterInstance',2],[s.units[other],'instance',4],
    [s.places.room,'landingComplete',false],[s.places.room,'authorized',false]]){
    const prior=obj[prop];obj[prop]=bad;denied(f);obj[prop]=prior;
  }
  s.blocked=2;denied(f);delete s.blocked;
  s.portals={other:{open:true,place:'room',cells:[p(2,0,1)]}};denied(f);delete s.portals;
  a.layout.cells.pop();denied(f);a.layout=layout();
  const paid=pay(f),{n}=paid;
  eq(n.casters[k].components,s.casters[k].components);eq(n.units,s.units);
  eq(n.places,s.places);eq(n.last.local.instance,4);
  eq(row(n).start,n.clock);eq(row(n).until,n.clock+86400);assert(row(n).open);
  return paid;
}
const row=s=>s.wards['ward-4'];
function actions(k){
  const ev=(s,actor,extra={})=>event(s,actor,{caster:k,instance:4,...extra});
  const look=(s,actor,visible=true)=>h.view(s,ev(s,actor,{visible}));
  const toggle=(s,open,actor=k)=>h.toggle(s,ev(s,actor,{open,permitted:true}));
  const move=(s,actor,kind='enter',opts={})=>ev(s,actor,{kind,permitted:true,
    fits:true,landing:p(1,0),landingReviewed:true,...opts});
  const cross=(s,actor,kind,opts)=>h.cross(s,move(s,actor,kind,opts));
  const end=(s,order,kind='expire',more={})=>h.end(s,ev(s,k,{kind,safe:true,order,...more}));
  return {ev,look,toggle,move,cross,end};
}
function journey(n,k,other){
  const {ev,look,toggle,move,cross,end}=actions(k),snapshot=cold(n);
  eq(look(n,'watcher'),{shimmer:true,width:5,height:10});eq(look(n,other,false),null);
  assert.throws(()=>toggle(n,false,other));assert.throws(()=>toggle(n,true));
  const at=cold(n);at.units[k].position=p(8,0);assert(!row(toggle(at,false)).open);
  at.units[k].position=p(9,0);assert.throws(()=>toggle(at,false));
  const closed=toggle(n,false);
  eq(look(closed,k),null);assert.throws(()=>cross(turn(closed,other),other));
  const ready=turn(toggle(closed,true),other),cmd=move(ready,other);
  assert.throws(()=>cross(n,k));assert.throws(()=>cross(n,other));
  for(const bad of [{landing:p(2,0)},{landingReviewed:false},{fits:false},{revision:1},
    {stamp:'elsewhere'},{reviewed:false},{permitted:false},{instance:5},{turn:1},{kind:'return'}])
    assert.throws(()=>h.cross(ready,{...cmd,...bad}));
  for(const patch of [{instance:22},{width:2},{remaining:4},{hp:0}]){
    const bad=cold(ready);Object.assign(bad.units[other],patch);assert.throws(()=>cross(bad,other));
  }
  const blocked=wall(ready,ready.revision,'closed',{place:'room',edges:[[p(1,0),p(2,0)]]});
  assert.throws(()=>cross(blocked,other));
  const sanctum=cold(ready);
  sanctum.effects.push({spell:'mordenkainens-private-sanctum',origin:p(0,0),place:'room',
    seals:['planes'],feet:10,start:0,until:null});
  assert.throws(()=>cross(sanctum,other));
  const guest=h.cross(ready,cmd);eq(guest,h.cross(cold(ready),cold(cmd)));
  assert.throws(()=>h.cross(guest,cmd));
  const pocket=row(guest).pocket;eq(guest.units[other].place,pocket);eq(guest.places,n.places);
  eq(guest.units[other].remaining,25);eq(guest.units[other].items,['pack']);
  eq(look(guest,other),{warm:true,fresh:true,style:'pine',staff:'mist',attire:'silver',
    servants:100,courses:9,mealCapacity:100,open:true});
  const take=s=>h.take(s,ev(s,other,{item:'cup',accessible:true}));
  const carrying=take(guest);assert.throws(()=>take(carrying));
  const barred=cold(carrying);
  barred.wards.block={spell:'forbiddance',place:'room',floor:[p(1,0)],height:30,start:0,until:null};
  assert.throws(()=>cross(barred,other,'return'));
  eq(row(carrying).items[0].carrier,other);eq(carrying.units[other].items,['pack']);
  const returned=cross(cold(carrying),other,'return');
  eq(returned,cross(carrying,other,'return'));eq(returned.units[other].remaining,20);
  eq(returned.units[other].place,'room');eq(returned.units[other].position,p(1,0));
  eq(returned.units[other].items,['pack']);eq(row(returned).items,[]);
  assert.throws(()=>cross(returned,other,'return'));
  const step=(s,to)=>h.step(s,ev(s,other,{kind:'walk',to,permitted:true}));
  const walk=cross(Stride.begin(ready,other,30),other);eq(walk.stride.spent,5);
  eq(walk.revision,ready.revision+1);eq(walk.places,ready.places);
  const retrace=step(step(walk,p(2,0)),p(1,0));eq(retrace.stride.spent,15);
  const back=cross(retrace,other,'return');eq(back.stride.spent,20);eq(back.units[other].remaining,10);
  assert.throws(()=>step(carrying,p(0,0)));assert.throws(()=>step(carrying,p(3,0)));
  const inner=step(carrying,p(2,0));
  eq(inner.units[other].remaining,20);assert.throws(()=>cross(inner,other,'return'));
  const approach=s=>Path.run(s,s.places.room,{kind:'walk',subject:k,path:[p(1,0)],revision:s.revision}).world;
  assert.throws(()=>cross(approach(turn(guest,k)),k));
  const together=cross(approach(turn(inner,k)),k);eq(together.units[k].remaining,20);
  const shut=toggle(together,false);assert(!look(shut,k).open);assert.throws(()=>cross(shut,k,'return'));
  const reopen=toggle(shut,true);eq(cross(reopen,k,'return').units[k].place,'room');
  const serve=(s,course,extra={})=>h.service(s,ev(s,k,{place:pocket,servant:100,
    kind:'serve',completed:true,harmless:true,task:'course-'+course,course,guest:other,...extra}));
  for(const bad of [{servant:101},{task:'unknown',kind:'attack'},{harmless:false},{completed:false},
    {guest:'watcher'},{place:'room'},{actor:other},{course:2}])assert.throws(()=>serve(shut,1,bad));
  let fed=shut;
  for(let i=1;i<=9;i++)fed=serve(fed,i);
  eq(row(fed).meals,[{id:other,courses:9}]);assert.throws(()=>serve(fed,10));
  assert.throws(()=>serve(fed,1,{kind:'clean'}));
  const order=[k,other];
  assert.throws(()=>end(fed,order,'dispel'));
  assert.throws(()=>end(fed,order,'dispel',{authorized:true,succeeded:false}));
  const off=end(fed,order,'dispel',{authorized:true,succeeded:true});eq(off.wards,{});
  eq(off.units[k].position,p(2,0));eq(off.units[other].position,p(1,0));
  const last=advance(fed,86399);assert(look(last,other).fresh);assert.throws(()=>end(last,order));
  const day=advance(last,1);day.units.watcher.position=p(2,0);
  assert.throws(()=>look(day,k));assert.throws(()=>end(day,[k]));
  assert.throws(()=>end(day,order,'expire',{safe:false}));
  const full=cold(day);full.places.room.landingOrder=[p(3,0)];assert.throws(()=>end(full,order));
  const conflict=cold(day);
  conflict.wards.seal={spell:'gate-seal',corner:p(2,0),start:0,until:null,place:'room'};
  assert.throws(()=>end(conflict,order));
  const final=end(day,order);eq(final,end(cold(day),order));
  assert.throws(()=>end(final,order));eq(final.wards,{});
  eq(final.units[k].position,p(1,0));eq(final.units[other].position,p(3,0));
  for(const who of order){eq(final.units[who].items,['pack']);eq(final.units[who].place,'room')}
  eq(final.places,n.places);eq(final.casters,n.casters);eq(n,snapshot);
  return {entry:hash(guest),return:hash(returned),courses:9,dispel:hash(off),expiry:hash(final)};
}
function seals(n,k,other){
  const {look,toggle,cross}=actions(k);
  const g=field(Gate,other,4,{corner:p(2,0,1),surveyed:true,portalsComplete:true},
    {width:62,height:1,seconds:60});
  Object.assign(g.s,{units:cold(n.units),places:cold(n.places),clock:n.clock,wards:cold(n.wards),
    revision:n.revision+1});g.q.revision=g.s.revision;
  const {n:sealed,report}=pay(g),instance=sealed.last.local.instance;
  assert(!Gate.sealed(sealed,{place:'room',position:p(2,0)}));
  assert(Gate.sealed(sealed,{place:'room',position:p(2,0,1)}));
  assert(row(sealed).open);eq(look(sealed,k),null);assert.throws(()=>cross(sealed,other));
  const closed=h.reconcile(sealed);assert(!row(closed).open);eq(closed.revision,sealed.revision);
  assert.throws(()=>toggle(closed,true));assert.throws(()=>cross(closed,other));
  const clear=Gate.dispel(closed,event(closed,other,{instance,caster:other,place:'room',
    effect:'seal',kind:'dispel',succeeded:true}));
  assert(!row(h.reconcile(clear)).open);
  assert(row(toggle(clear,true)).open);
  const f=setup(k);f.a.guests=[];f.s.clock=sealed.clock;
  const publicQuote=f.engine.quote(f.s,f.q);
  const preexisting=cold(sealed.wards['ward-'+instance]);
  f.s.wards={['ward-'+instance]:preexisting};
  eq(f.engine.quote(f.s,f.q),publicQuote);
  const prior=pay(f);assert(!row(prior.n).open);
  const opened=Gate.dispel(prior.n,event(prior.n,other,{instance,caster:other,
    place:'room',effect:'seal',kind:'dispel',succeeded:true}));
  const uninvited=turn(toggle(opened,true),other);
  assert.throws(()=>cross(uninvited,other));
  return {headSeal:report.journal,presealed:prior.report.journal};
}
function test(k){
  const f=setup(k),{other}=f,{n,report}=admission(f);
  return {...report,retainedCopper:1500,...journey(n,k,other),...seals(n,k,other)};
}
function run(){return ['hero','ally'].map(test)}
module.exports={run};
if(require.main===module)console.log(JSON.stringify(run()));
