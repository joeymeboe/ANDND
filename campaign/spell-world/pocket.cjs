// Rope Trick, PHB 2014 p. 272. Closed, synthetic off-map interior only.
// Persist the real aperture and approved return arrangement, never grant a
// world destination. All edges and elapsed time are supplied by the host.
'use strict';
const {begin,sync,subject,check,choice}=require('../spell-rulings/host.cjs');
const {key,distance}=require('./geometry.cjs');
const {measured,location,empty}=require('./relocation.cjs');
function open(s,e,proof){
  const next=begin(s,e,'rope-trick',2),a=subject(s,e.actor),rope=subject(next,e.targets[0]);
  const {place,foot,top}=proof,site=location(s,place);
  check(proof.actor===e.actor&&proof.stamp===e.stamp&&proof.revision===s.revision&&proof.touch===true&&
    site.revision===proof.mapRevision&&Number.isSafeInteger(site.revision)&&a.place===place&&
    rope.place===place&&rope.kind==='object'&&rope.type==='rope'&&rope.carriedBy===null&&
    !rope.destroyed&&!rope.bound&&key(foot)===key(rope.position)&&distance(a.position,foot)<=5&&
    Number.isInteger(rope.feet)&&rope.feet>0&&rope.feet<=60&&proof.clear===true&&
    top.q===foot.q&&top.r===foot.r&&Number.isSafeInteger(top.z)&&(top.z-foot.z)*5===rope.feet);
  measured(s,place,foot);
  rope.bound=e.instance;
  (next.pockets??={})[e.instance]={outside:place,mapRevision:site.revision,foot:{...foot},top:{...top},
    inside:'interior-'+e.instance,until:s.clock+3600,rope:e.targets[0],retracted:false,guests:[],drops:{}};
  return next;
}
function read(s,e){
  sync(s,e);
  const p=choice(s.pockets,e.instance);
  check(location(s,p.outside).revision===p.mapRevision&&!s.pendingFall&&!s.interrupt);
  return p;
}
function climb(s,e,proof){
  const p=read(s,e),u=subject(s,e.actor);
  check(s.clock<p.until&&!p.retracted&&!u.dead&&u.kind!=='object'&&proof.climbed===true&&
    proof.actor===e.actor&&proof.instance===e.instance&&proof.revision===s.revision);
  const next=structuredClone(s),v=next.units[e.actor],h=next.pockets[e.instance];
  if(e.option==='enter'){
    check(u.place===p.outside&&u.largerThanMedium===false&&p.guests.length<8&&
      !p.guests.includes(e.actor)&&distance(u.position,p.foot)<=5&&proof.approvedReturn===true);
    const landing=measured(s,p.outside,proof.landing);
    check(distance(landing,p.foot)<=5&&landing.z===p.foot.z&&
      !Object.values(p.drops).some(x=>key(x)===key(landing)));
    h.drops[e.actor]={...landing};h.guests.push(e.actor);
    v.place=p.inside;delete v.position;
  }else{
    check(e.option==='leave'&&u.place===p.inside&&p.guests.includes(e.actor)&&empty(s,p.outside,p.foot));
    h.guests=h.guests.filter(k=>k!==e.actor);delete h.drops[e.actor];
    v.place=p.outside;v.position={...p.foot};
  }
  next.revision++;return next;
}
function pull(s,e){
  const p=read(s,e);
  check(s.clock<p.until&&p.guests.includes(e.actor)&&[true,false].includes(e.retract)&&p.retracted!==e.retract);
  const next=structuredClone(s),rope=subject(next,p.rope);
  next.pockets[e.instance].retracted=e.retract;
  rope.place=e.retract?p.inside:p.outside;
  if(e.retract)delete rope.position;
  else rope.position={...p.foot};
  next.revision++;return next;
}
function allows(s,instance,from,to,kind){
  const p=choice(s.pockets,instance);
  if(s.clock>=p.until||from===to)return false;
  return from===p.inside&&to===p.outside&&kind==='look-out';
}
function end(s,e){
  const p=read(s,e);
  check((s.clock>=p.until&&e.reason==='expiry')||(e.reason==='dispel'&&e.authorized===true));
  const next=structuredClone(s),queue=[];
  for(const k of p.guests){
    const u=subject(next,k),landing=p.drops[k];
    check(u.place===p.inside&&empty(s,p.outside,landing));
    // Only the measured host may assign distinct columns at the aperture.
    const from={...landing,z:p.top.z};
    u.place=p.outside;u.position=from;
    queue.push({id:'fall-'+(s.revision+1)+'-'+k,actor:k,from,landing:{...landing},feet:(from.z-landing.z)*5});
  }
  const rope=subject(next,p.rope);delete rope.bound;
  for(const u of Object.values(next.units)){
    if(u.place!==p.inside)continue;
    check(u.kind==='object'&&u.carriedBy===null);
    u.place=p.outside;u.position={...p.foot};
  }
  if(queue.length)next.pendingFall=queue;
  delete next.pockets[e.instance];
  next.revision++;return next;
}
module.exports={open,climb,pull,allows,end};
