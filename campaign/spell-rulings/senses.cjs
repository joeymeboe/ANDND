// Bounded effects for the reviewed eight-referral supplement. Sensor
// positions are inputs to perception only, never casting or movement origins.
'use strict';
const {inTime,traits}=require('../spell-engine/conditions.cjs');
const {begin,sync,subject,check,choice}=require('./host.cjs');
const {comprehends,text,live,present,localSenses}=require('./knowledge.cjs');
const {distance,key}=require('../spell-world/geometry.cjs');
const W=require('../spell-world/targets.cjs');
function touch(id,level,material,willing){
  function spec({rank}){
    check(Number.isInteger(rank)&&rank>=level&&rank<=7);
    return {target:{kind:'creature',range:5,sight:false},material:{...material}};
  }
  function bind(scene,actor,target,targets,point){
    const binding=W.bind(scene,actor,target,targets,point);
    const u=scene.entities.find(x=>x.id===binding.result.ids[0]);
    check(!u.dead&&(!willing||u.willing===true));return binding;
  }
  function apply(s,e,proof){
    const next=begin(s,e,id,level),target=e.targets[0],u=subject(s,target);
    check(proof.actor===e.actor&&proof.subject===target&&proof.touch===true&&proof.revision===s.revision&&
      !u.dead&&(!willing||u.willing===true)&&distance(u.position,s.units[e.actor].position)<=5);
    next.effects.push({spell:id,caster:e.actor,target,start:s.clock,until:s.clock+3600,instance:e.instance,rank:e.rank});
    return next;
  }
  return Object.freeze({id,level,spec,bind,apply});
}
function receive(s,actor,fact){
  subject(s,actor);
  if(!present(s,actor))return null;
  if(fact.audience!==actor||fact.stamp!==s.sceneStamp||fact.revision!==s.revision||fact.permitted!==true)return null;
  if(fact.kind==='spoken'){
    if(fact.audible!==true||fact.silence!==false||fact.medium!=='speech')return null;
    subject(s,fact.speaker);
    return comprehends(s,actor,fact,'sound')?text(fact.words):null;
  }
  if(!live(s,actor,'true-seeing')||fact.clear!==true||fact.seeable!==true||
    !Number.isFinite(fact.feet)||fact.feet<0||fact.feet>120)return null;
  if(!['magically-hidden-door','ethereal','visual-illusion','invisible','transformed'].includes(fact.kind))return null;
  return text(fact.words);
}
// The shared concentration reader owns effect creation, suppression and expiry.
function channel(s,actor,instance){
  const row=s.effects.find(x=>x.caster===actor&&x.instance===instance&&x.concentration&&inTime(s,x)&&!x.suppressed);
  check(row);return row;
}
const cell=p=>p&&[p.q,p.r,p.z??0].every(Number.isSafeInteger);
// Legacy observer fixtures have no site. A paid eye always carries its
// reviewed location and cannot move or receive across a changed plane.
function open(s,x,to,from=null){
  if(x.place===undefined){
    check(!s.places);return true;
  }
  const a=s.places?.[s.units[x.caster].place],b=s.places?.[x.place];
  check(a?.authorized===true&&b?.authorized===true&&x.plane===a.plane&&a.plane===b.plane);
  return !require('../spell-levels/4/mordenkainens-private-sanctum.cjs').blocks(s,x.place,'sensors',to,from)&&
    !require('../spell-levels/7/temple-of-the-gods.cjs').blocks(s,x.place,'sensor',to);
}
function change(s,e,proof){
  sync(s,e);
  check(present(s,e.actor)&&proof.spent==='action'&&proof.revision===e.revision&&proof.actor===e.actor&&s.turn.active===e.actor);
  const next=structuredClone(s),x=channel(next,e.actor,e.instance);
  if(x.spell==='beast-sense'){
    const u=subject(s,x.target);
    check(present(s,x.target)&&u.type==='beast'&&!u.dead&&['sense','return'].includes(e.option)&&
      !!x.listening!==(e.option==='sense'));
    x.listening=e.option==='sense';
  }else{
    check(x.spell==='arcane-eye'&&e.option==='move'&&proof.plane===x.plane&&Array.isArray(proof.edges)&&proof.edges.length);
    check(open(s,x,x.position)&&proof.edges.length<=6);
    let moved=0;
    for(const edge of proof.edges){
      check(edge.plane===x.plane&&edge.place===x.place&&edge.approved===true&&cell(edge.from)&&cell(edge.to)&&
        key(x.position)===key(edge.from)&&open(s,x,edge.to,edge.from)&&
        distance(edge.from,edge.to)===5&&Number.isSafeInteger(edge.feet)&&edge.feet>=5&&
        (edge.solid===false||edge.solid===true&&Number.isFinite(edge.gapInches)&&edge.gapInches>=1));
      moved+=edge.feet;check(moved<=30);x.position={...edge.to};
    }
  }
  next.revision++;return next;
}
function observe(s,actor,instance,room){
  const x=channel(s,actor,instance),beast=x.spell==='beast-sense';
  check(present(s,actor)&&(beast||x.spell==='arcane-eye'));
  check(room.actor===actor&&room.revision===s.revision&&room.stamp===s.sceneStamp);
  if(beast&&!x.listening)return {personal:true,additional:[]};
  if(beast)check(room.origin===x.target&&present(s,x.target)&&!subject(s,x.target).dead);
  else check(room.origin===instance&&key(room.position)===key(x.position)&&room.plane===x.plane);
  const additional=[];
  if(!beast&&!open(s,x,x.position))return {personal:true,additional};
  const senses=beast&&localSenses(s,x.target);
  for(const f of room.observations){
    if(f.permitted!==true||f.origin!==room.origin||f.live!==true)continue;
    if(beast){
      if(!['sight','sound'].includes(f.kind)||f.sensed!==true||
        (f.kind==='sight'?senses.blinded:senses.deafened))continue;
    }else if(f.kind!=='sight'||f.clear!==true||
      !(f.lit===true||f.darkvision===true&&Number.isFinite(f.feet)&&f.feet>=0&&f.feet<=30))continue;
    if(comprehends(s,actor,f,f.kind))additional.push(text(f.words));
  }
  return {personal:!beast,additional};
}
function cloud(s,actor,instance,table,observer){
  const x=channel(s,actor,instance);
  check(x.spell==='skywrite'&&x.visibleSkyAtCast===true&&x.stationary===true);
  const msg=choice(table,x.message);
  check(text(msg.words).split(/\s+/u).length<=10&&typeof observer.strongWind==='boolean'&&
    observer.stamp===s.sceneStamp&&observer.revision===s.revision);
  if(observer.strongWind||observer.canSee!==true||observer.permitted!==true||
    !present(s,observer.actor)||localSenses(s,observer.actor).blinded)return null;
  if(traits(s,observer.actor).canRead===false)return null;
  return subject(s,observer.actor).reads?.includes(msg.language)?msg.words:null;
}
module.exports={touch,receive,change,observe,cloud};
