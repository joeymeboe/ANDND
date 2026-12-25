'use strict';
const {assert,point:p,cold,setup,view}=require('../dm-spell-instant.cjs');
const {hash}=require('./knowledge.cjs');
const {library}=require('../spell-engine/pilot.cjs');
const {attach}=require('../../campaign/spell-world/encounter.cjs');
const {project,state,reader}=require('../../campaign/spell-world/continuity.cjs');
const {observe}=require('../../campaign/spell-world/arrivals.cjs');
const {adapt}=require('../../campaign/spell-world/scene.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const steel=require('../../campaign/spell-levels/5/steel-wind-strike.cjs');
const wind=require('../../campaign/spell-levels/6/investiture-of-wind.cjs');
const grip=require('../../campaign/spell-levels/5/telekinesis.cjs');
const mirror=require('../../campaign/spell-levels/5/mislead.cjs');
function fixture(h,k){
  const f=setup(h,k,h.level,'room'),{s}=f;
  s.areas={};s.turnNo=2;
  const frame=()=>attach(s,{actor:k,mode:'room',actions:1,foeIds:['guardian'],source:'room',
    units:Object.fromEntries(Object.entries(s.units).map(([id,u])=>[id,{hp:u.hp,position:u.position}]))});
  const geometryFor=st=>{
    const {cells,links}=st.places.room;
    const eyes={ids:Object.keys(st.units).filter(id=>!st.units[id].hidden),cells};
    return {mode:'room',id:'room',stamp:s.sceneStamp,feet:5,cells,links,observers:{[k]:eyes},
      permitted:{[k]:[h.id]},rays:cells.flatMap(from=>cells.map(to=>({from,to,clear:true,visible:true,cover:0})))};
  };
  return {...f,frame,options:{geometryFor,library,worldArrivals:true,handlers:[h],candidates:()=>[]}};
}
function blow(actor){
  const {s,other,options,frame}=fixture(wind,actor);
  const revision=s.revision;
  s.effects=[{spell:wind.id,instance:1,caster:actor,target:actor,rank:6,dc:17,concentration:true,start:0,until:600}];
  for(const [k,n] of [[actor,0],[other,1],['guardian',3]])Object.assign(s.units[k],{
    position:p(n),grounded:true,size:'medium',hidden:k==='guardian'});
  s.windOffers={[actor]:{'2,0,0':{verified:true,actor,revision,stamp:s.sceneStamp,contactFree:true,
    order:[other,'guardian'],paths:{[other]:[p(0)],guardian:[p(4),p(5)]}}}};
  options.ongoing=()=>[{id:wind.id,instance:1,label:'East',point:p(2)}];
  const host=reader(options),b=frame();
  assert.deepEqual(reader({...options,worldArrivals:false}).menu({state:b,revision:1},'room').actions,[]);
  function next(before,verb,j,draw){
    const m=host.menu({state:before,revision:j},'room');
    assert(!/guardian|paths|stamp|point|instance/.test(JSON.stringify(m.actions)));
    const cmd=m.resolve(m.stamp,m.actions.find(x=>x.verb===verb).id);
    return host.execute(before,cmd,draw);
  }
  const held=next(b,'ability',0),cancel=next(held,'cancel',1);
  assert.deepEqual(cancel,b);
  const ready=next(cancel,'ability',2);
  const take=x=>next(x,'confirm',3,()=>1);
  const n=take(ready);assert.deepEqual(take(cold(ready)),n);
  assert.deepEqual(n.encounter.units.guardian.position,p(5));
  assert.deepEqual(n.encounter.units[other].position,p(1));
  assert.equal(n.encounter.actions,0);assert(!state(n).held);
  assert.deepEqual(n.casters,b.casters);
  const altered=cold(n);altered.encounter=cold(ready.encounter);
  altered.units.guardian.position=p(6);
  assert.throws(()=>project(ready,altered,{kind:'cast'},options));
  assert.throws(()=>project(ready,altered,{kind:'cast'}));
  return hash(n);
}
function strike(actor){
  const {s,frame,q,other,engine,options}=fixture(steel,actor);
  s.casters[actor].components={freeHands:0,canSpeak:false,armorProficient:true,focusTypes:[],items:[
    {id:'token',type:steel.material.id,owner:actor,quantity:1,copper:10,held:true}]};
  s.units[other].position=p(6);s.units.guardian.position=p(2);
  Object.assign(s.localChoice,{kind:'strike',place:'room',attackVisibilityReviewed:true});
  q.targets=['guardian',other];q.decision=s.localChoice.token;
  const start=frame();
  const cast=engine.commit(start,q,engine.quote(start,q),null,()=>1);
  const paid=project(start,cast,{kind:'cast'},options);
  assert(state(paid).held);
  Object.assign(paid.localChoice,{kind:'destination',token:'after',position:p(7),revision:2,
    arrivalReviewed:true,landAllowed:true,beside:other});
  const after=b=>steel.arrive(b,view(b),{kind:'teleport',actor,instance:2,revision:2,decision:'after'});
  const blocked=cold(paid);blocked.effects.push({spell:'guardian-of-faith',place:'room',cells:[p(7)],until:100});
  assert.throws(()=>after(blocked));
  const n=after(cold(paid)),cmd={kind:'boundary'};
  assert.throws(()=>project(paid,n,cmd));
  const joined=project(paid,n,cmd,options);
  assert.deepEqual(joined.encounter.units[actor].position,p(7));assert(!state(joined).held);
  assert.throws(()=>after(joined));return hash(joined);
}
function take(actor,object){
  const {s,frame,q,other,options}=fixture(grip,actor);
  const k=object?'box':other;
  Object.assign(s.localChoice,{target:k,place:'room',mode:'move',movementReviewed:true,contactFree:true,
    removalReviewed:true,path:[6,5,4,3,2,1].map(p),airborne:false});
  Object.assign(s.units[other],{size:'medium',mods:{str:0}});
  if(object)s.units.box={kind:'object',instance:'crate',place:'room',position:p(7),weightLb:1,
    fixed:false,carriedBy:other,wornBy:null,hp:5,occupies:false};
  q.targets=[k];q.decision='opaque';
  const b=frame(),engine=create(library,(st,id)=>adapt(st,options.geometryFor(st),id),[grip]);
  const out=engine.commit(b,q,engine.quote(b,q),null,(_,i)=>i?1:20);
  const held={...b,review:{choice:q}},cmd={kind:'cast'};
  const n=project(held,cold(out),cmd,options);
  assert.equal(n.encounter.units[k].position.q,1);
  if(object){
    assert.equal(n.units.box.carriedBy,null);
    const duplicate=cold(out);duplicate.units.box.carriedBy=other;
    assert.throws(()=>project(held,duplicate,cmd,options));
  }
  const altered=cold(out);altered.units[k].position=p(9);assert.throws(()=>project(held,altered,cmd,options));
  return hash(n);
}
function origin(actor){
  const {s}=fixture(mirror,actor);
  s.effects=[{spell:mirror.id,instance:1,rank:5,caster:actor,target:actor,origin:'self',concentration:true,
    double:{place:'room',position:p(2)},start:0,until:600}];
  const lookup=(st,k,point)=>({...point,actor:k,stamp:st.sceneStamp,revision:st.revision,permitted:true,
    vision:[point.position.q],hearing:[point.origin]});
  assert.deepEqual(observe(s,actor,1,lookup).vision,[0]);
  const n=mirror.control(s,{actor,stamp:s.sceneStamp,instance:1,revision:s.revision,kind:'switch'});
  assert.deepEqual(observe(n,actor,1,lookup),{personal:false,vision:[2],hearing:['double']});
  assert.deepEqual(n.units[actor].position,p(0));assert.throws(()=>observe(n,actor,9,lookup));
  assert.throws(()=>observe(n,actor,1,()=>lookup(s,actor,{place:'room',position:p(0),origin:'self'})));
  return hash(n);
}
module.exports={fixture};
if(require.main===module)console.log(JSON.stringify(['hero','ally'].map(k=>({actor:k,wind:blow(k),strike:strike(k),
  move:take(k,false),custody:take(k,true),observer:origin(k)}))));
