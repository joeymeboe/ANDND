'use strict';
// One paid interruption-free declaration and three isolated geometry cases.
const assert=require('node:assert/strict');
const Force=require('../campaign/spell-levels/5/wall-of-force.cjs');
const Space=require('../campaign/spell-world/space.cjs');
const Local=require('../campaign/dm-spell-local.cjs');
const {create}=require('../campaign/spell-decision.cjs');
const {graph}=require('../campaign/spell-world/geometry.cjs');
const Focus=require('../campaign/spell-focus.cjs');
const {pilot,library}=require('./spell-engine/pilot.cjs');
const {caster}=require('./dm-spell-mage.cjs');
const cold=x=>JSON.parse(JSON.stringify(x));
const p=(q,r,z)=>({q,r,z});
function prism(lo,hi){
  const cells=[],links=[];
  for(let q=lo.q;q<=hi.q;q++)for(let r=lo.r;r<=hi.r;r++)for(let z=lo.z;z<=hi.z;z++){
    const a=p(q,r,z);
    cells.push(a);
    for(const axis of ['q','r','z']){
      if(a[axis]===hi[axis])continue;
      const b={...a,[axis]:a[axis]+1};
      for(const [from,to] of [[a,b],[b,a]])links.push({from,to,walk:true,spread:true,feet:5});
    }
  }
  return {cells,links,authorized:true};
}
const actor='hero',place='room',id=Force.id,rank=5;
const prep={clearOrigin:true,surveyed:true,clearance:true,contactFree:true,etherealAbsent:true,pushes:[]};
const occ=position=>({place,width:1,heightCells:1,position});
const {state:s,choice}=pilot(actor);
s.places={room:prism(p(-3,-3,-3),p(2,2,2))};
Object.assign(s,{sceneStamp:'survey',walls:{},context:'room'});
delete s.units.guardian;
Object.assign(s.units.hero,occ(p(-3,-3,-3)));
Object.assign(s.units.ally,occ(p(0,0,0)));
s.casters.hero=caster(actor,id);
const q={...choice,id,rank,decision:'shell',targets:[]};
s.authority={place,reviewed:true,geometryVerified:true,axis:'sphere',panels:[],
  prepared:{...prep,radiusFeet:10,center:p(0,0,0)}};
const h=Local.handler(id,st=>({shell:{actor,subjects:[],spell:id,rank,
  revision:st.revision,stamp:st.sceneStamp,authority:st.authority}}));
const reader=create(library,st=>({id:place,revision:st.revision,cells:st.places.room.cells}),[h]);
const no=()=>assert.fail('unexpected draw');
const quote=reader.quote(s,q),a=cold(reader.commit(cold(s),q,cold(quote),null,no));
const instance=a.last.local.barrier;
const region=st=>graph(Space.restricted(st,place)).burst(p(0,0,0),100).length;
assert.equal(a.walls[instance].edges.length,72);
assert.equal(region(a),32);
assert.equal(a.casters.hero.pools['slot-5'].remaining,s.casters.hero.pools['slot-5'].remaining-1);
for(const kind of ['walk','ray','spread']){
  assert(Space.blocked(a,place,p(1,0,0),p(2,0,0),kind));
  assert(!Space.blocked(a,place,p(0,0,0),p(1,0,0),kind));
}
const end=Local.reconcile(a,Focus.resolve(a,{actor,instance:2,reason:'release',revision:2},no));
assert.equal(region(end),216);
assert.deepEqual(end.units,s.units);
assert.throws(()=>reader.commit(a,q,quote,null,no));
const missing=cold(s);missing.places.room.links.shift();
assert.throws(()=>reader.quote(missing,q));
const cut=cold(s);cut.units.ally.position=p(1,1,1);
assert.throws(()=>reader.commit(cut,q,quote,null,no));
const low=cold(s);low.places.room=prism(p(-2,-2,0),p(1,1,1));
low.units={hero:occ(p(-2,-2,0))};
const request={id,rank,actor,revision:1,place,panels:[],axis:'dome'};
const cap={...prep,radiusFeet:5,center:p(0,0,0),solidFloor:true};
assert.throws(()=>Force.place(low,request,{...cap,solidFloor:false}));
const dome=Force.place(low,request,cap).state;
assert.equal(dome.walls[instance].edges.length,12);
assert.equal(region(dome),4);
const strip=cold(low);
strip.places.room=prism(p(-2,0,0),p(1,19,1));
strip.units.hero.position=p(-2,0,0);
const panels=Array.from({length:10},(_,i)=>p(0,i*2,0));
const flat={...request,axis:'horizontal',panels};
const top=Force.place(strip,flat,prep).state;
assert.equal(top.walls[instance].edges.length,40);
assert(Space.blocked(top,place,p(1,19,1),p(1,19,0)));
assert(!Space.blocked(top,place,p(-1,19,1),p(-1,19,0)));
const slope={...flat,axis:'inclined'},angle={...prep,riseFeet:8,runFeet:6};
const tilt=Force.place(strip,slope,angle).state;
assert.equal(tilt.walls[instance].edges.length,60);
assert(Space.blocked(tilt,place,p(-1,0,0),p(0,0,0)));
assert(Space.blocked(tilt,place,p(0,0,1),p(1,0,1)));
assert(Space.blocked(tilt,place,p(0,0,0),p(0,0,1)));
assert(!Space.blocked(tilt,place,p(0,0,0),p(1,0,0)));
assert.throws(()=>Force.place(strip,slope,{...angle,riseFeet:7}));
assert.throws(()=>Force.place(strip,{...flat,panels:panels.slice(1)},prep));
const diag=cold(strip);
diag.places.room.links.push({from:p(0,0,0),to:p(1,0,1),walk:true,spread:true,feet:5});
assert.throws(()=>Force.place(diag,flat,prep));
const cuts=t=>t.walls[instance].edges.length;
console.log(JSON.stringify({edition:library.edition,id,rank,actor,paid:'sphere',slots:1,
  cuts:{sphere:cuts(a),dome:cuts(dome),horizontal:cuts(top),inclined:cuts(tilt)},
  reachable:{sphere:region(a),released:region(end),dome:region(dome)},
  refused:['replay','absent-edge','intersection','unverified-floor','angle','short-strip','diagonal']},null,2));
