'use strict';
// PHB 2014 pp. 240, 284. The paid cast, a persistent spirit, and a
// temporary domestic force have separate identities and permissions.
const {body,measured,turn,action,check,subject,Conditions:C,pin,n,key,distance,valid}=
  require('../../dm-spell-called.cjs');
const {sync,choice}=require('../../spell-rulings/host.cjs');
const K=require('../../spell-rulings/knowledge.cjs');
const S=require('../../spell-rulings/servant.cjs');
const {effect}=require('../../spell-rulings/routes.cjs');
const {bind}=require('../../spell-world/targets.cjs');
const {ordinary}=require('../../spell-world/pending.cjs');
const {restricted,covers}=require('../../spell-world/space.cjs');
const {graph}=require('../../spell-world/geometry.cjs');
const {at}=require('../../spell-world/sites.cjs');
const {blocks}=require('../../dm-spell-enclosures.cjs');
const flock=require('../../spell-levels/2/flock-of-familiars.cjs');
const familiar='find-familiar',servant='unseen-servant';
const forms=new Set(('bat cat crab frog hawk lizard octopus owl poisonous-snake quipper rat raven '+
  'sea-horse spider weasel').split(' '));
const ties=['heldBy','carriedBy','wornBy','attached','rider','mount'];
function detached(s,k,u){
  check(!u.items?.length&&!u.conditions?.length&&!ties.some(t=>u[t])&&
    !s.effects.some(t=>t.target===k||t.caster===k)&&!s.touchDelivery?.unresolved&&
    !Object.values(s.units).some(v=>ties.some(t=>v[t]===k)));
}
function clear(s){
  check(!s.pendingContacts&&!s.pendingFall&&!s.spellPath&&!s.travelPending&&!s.focusSave&&ordinary(s));
}
function entry(s,e,scene,k,p,range,replace=false){
  clear(s);
  const a=subject(s,e.actor);
  check(e.clearance===true&&e.contactFree===true&&a.place===e.place&&scene.id===e.place&&
    s.revision===scene.revision&&p&&[p.q,p.r,p.z].every(n)&&!at(s,e.place,p,p));
  const b=bind(scene,e.actor,{kind:'point',range,sight:false},[],p);
  check(key(a.position)===key(b.positions[0])&&
    !scene.entities.some(t=>!(replace&&t.id===k)&&key(t.position)===key(p))&&
    !Object.values(s.servants??{}).some(f=>f.place===e.place&&f.hp>0&&s.clock<f.until&&key(f.position)===key(p)));
  measured(s,e,[{id:k,unit:{width:1,place:e.place,position:p}}]);
  return {q:p.q,r:p.r,z:p.z};
}
function inspect(d,{s,q,a,scene}){
  check(q.targets.length===0&&q.id===d.id&&q.actor===a.actor);
  if(d.id===servant){
    const k='servant-placement';
    check(a.ground===true&&!(k in s.units));
    return {place:a.place,position:entry(s,a,scene,k,a.at,60)};
  }
  check(d.id===familiar&&a.brazier===true&&s.casters[q.actor].components.items.some(t=>
    t.type==='brass-brazier'&&t.owner===q.actor&&n(t.quantity)&&t.quantity>0)&&
    a.familiarReview===true&&a.templatesApproved===true&&a.roster?.length===1&&
    ['celestial','fey','fiend'].includes(a.spirit)&&
    (a.existing===null||valid(a.existing))&&s.familiarOwners?.[q.actor]===a.existing&&
    !s.familiarSight?.[q.actor]&&!s.calls?.some(g=>g.caster===q.actor&&g.spell===flock.id));
  const {id:k,ref,unit}=body(s,a,0),prior=s.findFamiliars?.[q.actor],p=a.roster[0].at;
  check(forms.has(ref.species)&&ref.type==='beast'&&unit.width===1&&!(k in s.casters)&&
    !flock.reserved(s,k)&&!Object.entries(s.familiarOwners).some(([actor,id])=>actor!==q.actor&&id===k)&&
    !Object.entries(s.units).some(([id,u])=>id!==k&&u.familiar&&u.owner===q.actor));
  let replace=false;
  if(a.existing!==null){
    check(k===a.existing&&prior?.member===k&&prior.spirit===a.spirit&&a.recast===true);
    if(prior.status==='present'){
      const old=subject(s,k);
      check(a.gearClear===true&&old.familiar&&old.owner===q.actor&&old.familiarInstance===prior.instance&&
        old.place===a.place&&old.hp===old.maxHp&&!old.dead&&key(p)===key(old.position));
      detached(s,k,old);
      replace=true;
    }else check(prior.status==='lost');
  }else check(!prior);
  check(replace||!(k in s.units));
  const position=entry(s,a,scene,k,p,10,replace);
  check(!blocks(s,a.place,'planes',position));
  Object.assign(unit,{position,owner:q.actor,team:'ally',type:a.spirit,mayAttack:false,
    mayCast:false,familiar:true,canDeliver:true});
  return {member:k,unit,replace};
}
function apply(d,s,c,data,die){
  if(d.id===servant){
    const k='servant-'+c.instance;
    check(!s.servants?.[k]);
    const link=effect(s,c,c.actor,3600,{force:k});
    (s.servants??={})[k]={caster:c.actor,instance:c.instance,until:link.until,hp:1,ac:10,str:2,
      invisible:true,medium:true,...structuredClone(data)};
    return [];
  }
  const {member:k,unit}=structuredClone(data);
  unit.initiative=data.replace?s.units[k].initiative:die(20)+unit.initiativeMod;
  check(n(unit.initiative));
  unit.familiarInstance=c.instance;
  s.units[k]=unit;
  s.familiarOwners[c.actor]=k;
  (s.findFamiliars??={})[c.actor]={member:k,spirit:unit.type,instance:c.instance,status:'present'};
  return [];
}
function guard(s,e){
  sync(s,e);clear(s);
  check(e.reviewed===true&&n(e.instance)&&e.instance>0&&!s.pending&&!s.interrupt&&!s.review&&
    !s.turn.prompt&&n(e.turn)&&e.turn===s.turnSerial&&e.turn>=0&&K.present(s,e.actor)&&
    s.units[e.actor].place===e.place&&s.places[e.place]?.authorized===true);
}
function stage(s,e,status='present'){
  guard(s,e);
  const k=e.member;
  check(valid(k)&&s.familiarOwners[e.actor]===k);
  const out=structuredClone(s),b=out.findFamiliars[e.actor];
  check(b?.instance===e.instance&&b.member===k&&b.status===status&&!flock.reserved(s,k));
  const u=out.units[k],a=out.units[e.actor];
  if(status==='present')check(u?.familiar===true&&u.familiarInstance===e.instance&&u.owner===e.actor&&
    u.mayAttack===false&&u.mayCast===false);
  else check(!(k in out.units));
  out.revision++;
  return {out,b,u,a};
}
function near(s,e){
  const t=stage(s,e),{u,a}=t;
  check(u.place===e.place&&u.hp>0&&!u.dead&&a.hp>0&&!a.dead&&distance(u.position,a.position)<=100);
  return t;
}
function contact(s,e){
  const {out,u}=near(s,e);
  turn(s,e);
  if(e.kind==='senses'){
    check(!s.familiarSight?.[e.actor]&&e.witnessApproved===true&&valid(e.packet));
    action(out);
    (out.familiarSight??={})[e.actor]={member:e.member,instance:e.instance,turn:e.turn,channel:'both',
      packet:e.packet,blinded:true,deafened:true};
  }else{
    check(e.kind==='order'&&e.orderApproved===true&&e.nonAttack===true&&valid(e.order)&&
      !['attack','cast'].includes(e.order));
    u.order=e.order;
  }
  return out;
}
function witness(s,e,lookup){
  const {out,u}=near(s,e),k=e.member,owner=e.actor,r=s.familiarSight?.[owner];
  check(r?.member===k&&r.instance===e.instance&&r.packet===e.packet&&r.turn<=e.turn&&
    (s.turn.active!==owner||r.turn===e.turn));
  const p=lookup(s,owner,e.packet);
  check(p.approved===true&&p.actor===owner&&p.member===k&&p.instance===r.instance&&p.packet===r.packet&&
    p.turn===e.turn&&p.revision===s.revision&&p.stamp===s.sceneStamp&&p.place===e.place&&
    p.contactLive===true&&key(p.at)===key(u.position)&&Array.isArray(p.facts));
  const senses=K.localSenses(s,k);
  for(const f of p.facts){
    if(f.packet!==r.packet||f.actor!==owner||f.origin!==k||f.stamp!==p.stamp||f.revision!==p.revision||
      f.place!==p.place||f.live!==true||f.permitted!==true||f.sensed!==true||f.pathReviewed!==true||
      f.omitFromMemory===true||!K.present(s,f.subject)||!['sight','sound'].includes(f.channel))continue;
    const v=s.units[f.subject];
    if(v.hidden||v.destroyed||!f.at||!v.position||key(v.position)!==key(f.at)||
      distance(v.position,u.position)!==f.feet||blocks(s,p.place,f.channel,v.position,u.position)||
      ![f.subject,f.speaker,f.owner,f.source,f.target,v.heldBy,v.wornBy,v.carriedBy].every(id=>
        id==null||K.present(s,id)&&s.units[id].place===p.place))continue;
    if(f.channel==='sight'?senses.blinded||f.visible!==true:senses.deafened||f.audible!==true||f.silence===true)continue;
    if(f.kind==='heard'&&f.medium==='speech'&&f.speaker===f.subject||
       f.kind==='written'&&f.medium==='writing'||f.kind==='observation'&&f.medium===undefined){
      if(K.comprehends(s,owner,f,f.channel))K.remember(out,owner,f.words);
    }
  }
  return out;
}
function releaseSight(s,e){
  const {out}=stage(s,e),r=s.familiarSight?.[e.actor];
  check(r?.instance===e.instance&&r.member===e.member&&
    (s.turn.active===e.actor&&e.startOfTurn===true&&e.turn>r.turn||e.contactLost===true&&
      (s.units[e.member].place!==e.place||distance(s.units[e.member].position,s.units[e.actor].position)>100)));
  delete out.familiarSight[e.actor];
  return out;
}
function start(s,e){
  const {out,u}=stage(s,e);
  check(e.startOfTurn===true&&s.turn.active===e.member&&u.hp>0&&!u.dead&&(u.lastStart??-1)<e.turn);
  u.lastStart=e.turn;u.canDeliver=true;
  return out;
}
function deliver(s,e){
  const {out,u}=near(s,e),w=s.touchDelivery,t=C.traits(s,e.member);
  check(w?.verified===true&&w.caster===e.actor&&w.member===e.member&&w.serial===e.serial&&n(e.serial)&&
    w.range==='touch'&&w.turn===e.turn&&w.reached===true&&w.unresolved===true&&
    u.canDeliver===true&&t.canAct&&!t.noReaction&&s.turn.reactions[e.member]!==false&&
    (s.familiarDelivery?.[e.actor]?.serial??-1)<e.serial);
  out.touchDelivery.unresolved=false;
  u.canDeliver=false;
  if(Object.hasOwn(out.turn.reactions,e.member))out.turn.reactions[e.member]=false;
  (out.familiarDelivery??={})[e.actor]={turn:e.turn,member:e.member,serial:e.serial};
  return out;
}
function dismiss(s,e){
  const {out,b,u}=stage(s,e);
  check(e.detachApproved===true&&e.gearClear===true);
  detached(s,e.member,u);
  if(e.cause==='zero'){
    check(u.hp===0);
    b.status='lost';
  }else{
    check(e.cause==='dismiss'&&typeof e.permanent==='boolean'&&u.hp>0&&!u.dead);
    turn(s,e);action(out);
    if(e.permanent){
      out.familiarOwners[e.actor]=null;
      delete out.findFamiliars[e.actor];
    }else{
      check(e.pocketApproved===true&&!blocks(s,u.place,'planes',u.position));
      b.status='stored';b.stored=u;b.digest=pin([b.instance,b.member,u]);
    }
  }
  if(out.familiarSight?.[e.actor]?.member===e.member)delete out.familiarSight[e.actor];
  delete out.units[e.member];
  return out;
}
function recall(s,e,scene){
  const {out,b}=stage(s,e,'stored'),u=b.stored;
  turn(s,e);action(out);
  check(e.pocketApproved===true&&b.digest===pin([b.instance,b.member,u])&&u.familiarInstance===b.instance&&
    u.owner===e.actor&&u.hp>0&&!u.dead&&u.mayAttack===false&&u.mayCast===false);
  detached(s,e.member,u);
  const position=entry(s,e,scene,e.member,e.point,30);
  check(!blocks(s,e.place,'planes',position));
  out.units[e.member]={...u,position,place:e.place};
  b.status='present';delete b.stored;delete b.digest;
  return out;
}
function force(s,e){
  guard(s,e);
  const k='servant-'+e.instance,f=choice(s.servants,k);
  check(f.instance===e.instance&&f.caster===e.actor&&f.place===e.place&&f.hp===1&&
    f.until>s.clock&&s.effects.some(t=>t.spell===servant&&t.instance===e.instance&&t.force===k&&
      t.caster===e.actor&&t.target===e.actor&&t.until===f.until&&C.inTime(s,t)&&!t.suppressed));
  return k;
}
function expire(s){
  const out=S.expire(s);
  out.effects=out.effects.filter(t=>t.spell!==servant||C.inTime(out,t)&&out.servants?.[t.force]?.instance===t.instance);
  for(const [k,f] of Object.entries(out.servants??{}))if(f.instance!==undefined&&
    !out.effects.some(t=>t.spell===servant&&t.force===k&&t.instance===f.instance))delete out.servants[k];
  return out;
}
function damage(s,e){
  const k=force(s,e);
  check(e.damageVerified===true&&n(e.amount)&&e.amount>0);
  const out=structuredClone(s);
  out.servants[k].hp=0;out.revision++;
  return expire(out);
}
function perform(s,e,scene,resuming){
  const k=force(s,e),task=e.task,f=s.servants[k];
  turn(s,e);
  check((resuming||s.turn.bonus===true)&&e.contactFree===true&&valid(e.option)&&scene.id===e.place&&
    scene.revision===s.revision&&Array.isArray(task.path)&&task.path.length<=3&&
    [0,1].includes(task.interactions)&&typeof task.completed==='boolean');
  const map=graph(restricted(s,e.place));
  map.position(task.destination);
  const remote=distance(task.destination,s.units[e.actor].position)>60;
  if(!remote){
    for(const leg of task.path){
      const edge=map.edge(leg.from,leg.to);
      check(edge?.walk&&leg.feet===edge.feet&&!at(s,e.place,leg.from,leg.to)&&
        distance(leg.to,s.units[e.actor].position)<=60&&!Object.values(s.units).some(v=>
          v.place===e.place&&v.occupies!==false&&covers(v,leg.to)));
    }
    const reaches=key(task.path.at(-1)?.to??f.position)===key(task.destination);
    check(!task.completed||reaches);
    check(!task.interactions||reaches&&task.completed);
    if(resuming||!task.completed&&['fold','clean'].includes(task.kind)){
      const object=subject(s,task.object);
      check(object.kind==='object'&&object.place===e.place&&object.domestic===true&&
        !object.destroyed&&object.secured===false&&!ties.some(t=>object[t])&&
        distance(task.destination,object.position)<=5&&valid(object.instance)&&
        object[task.kind==='fold'?'folded':'clean']===false&&
        (!resuming||f.job?.item===object.instance));
    }
  }
  const out=(resuming?S.resume:S.issue)(s,{...e,instance:k},{actor:e.actor,revision:e.revision,turn:e.turn,
    paid:resuming?'continuation':'bonus',options:{[e.option]:task}});
  if(!resuming)out.turn.bonus=false;
  if(remote)return expire(out);
  const job=out.servants[k].job;
  if(job)job.item=s.units[task.object].instance;
  if(task.interactions===1){
    const u=subject(out,task.object);
    check(u.kind==='object'&&u.place===e.place&&u.domestic===true&&!u.destroyed&&u.secured===false&&
      !ties.some(t=>u[t])&&task.touch===true&&distance(task.destination,u.position)<=5&&
      scene.ray(task.destination,u.position,task.object)?.clear===true);
    if(task.kind==='fold')check(u.folded===false);
    else if(task.kind==='clean')check(u.clean===false);
    else check(false);
    if(task.kind==='fold')u.folded=true;
    else u.clean=true;
  }
  return out;
}
const command=(s,e,scene)=>perform(s,e,scene,false);
const resumeTask=(s,e,scene)=>perform(s,e,scene,true);
function hooks(d){
  if(d.id===familiar)return {start,contact,witness,releaseSight,deliver,dismiss,recall};
  check(d.id===servant);
  return {command,resumeTask,expire,damage};
}
module.exports=Object.freeze({inspect,apply,hooks});
