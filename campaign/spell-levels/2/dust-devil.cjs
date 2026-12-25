'use strict';
// XGE p. 154. The five-foot source and the temporary debris cloud are
// distinct. Only a turn ending near the source can deal damage.
const S=require('../../spell-world/surfaces.cjs');
const Z=require('../../spell-world/zones.cjs');
const {distance,graph}=require('../../spell-world/geometry.cjs');
const Path=require('../../spell-world/path.cjs');
const {check,subject,stamp}=require('../../spell-rulings/host.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const Links=require('../../spell-engine/links.cjs');
const {ledger}=require('../shared/bonus.cjs');
const id='dust-devil',integer=Number.isSafeInteger;
function separate(s,place,center,caster){
  check(!s.effects.some(r=>r.spell===id&&r.caster!==caster&&r.surface.place===place&&
    Conditions.inTime(s,r)&&distance(r.surface.center,center)<=10));
}
const field=Z.rule({id,level:2,range:60,material:'pinch-of-dust',seconds:60,save:true,
  inspect(s,a,f){
    const center=f.aim(a.center,60,true);
    check(a.air===true&&integer(s.turnNo)&&s.turnNo>=0&&integer(s.clock+60)&&
      !Object.values(s.units).some(u=>u.place===f.place&&u.occupies!==false&&S.same(center,u.position)));
    separate(s,f.place,center,a.actor);
    return {center};
  },
  create(s,link,{center}){Object.assign(link.surface,{center,cells:[center],end:{}})}});
function source(s,e,scene,kind){
  const src=S.source(s,e,id);
  check(!s.focusSave&&!s.pendingBlast&&!s.pendingWhirlwindThrow&&!s.spellPath&&e.kind===kind&&
    e.actor===s.turn.active&&scene.id===src.surface.place&&scene.revision===s.revision&&
    subject(s,e.actor).kind!=='object'&&!s.units[e.actor].dead);
  return src;
}
// The host supplies the measured substrate along each step. No inferred
// dust from a terrain name or from passing directly above distant ground.
function move(s,e,scene){
  const src=source(s,e,scene,'move'),{place}=src.surface;
  check(e.actor===src.caster&&s.turn.bonus===true&&Conditions.traits(s,e.actor).canAct&&
    e.clearance===true&&Array.isArray(e.path)&&e.path.length>0&&e.path.length<=6&&
    Array.isArray(e.substrates)&&e.substrates.length===e.path.length);
  const site=S.geometry(s,place),map=graph(site);
  let center=src.surface.center;
  for(const [i,p] of e.path.entries()){
    const to=S.point(map.position(p));
    check(map.edge(center,to)?.spread===true&&
      ['none','sand','dust','loose-dirt','small-gravel'].includes(e.substrates[i]));
    separate(s,place,to,e.actor);
    center=to;
  }
  const n=structuredClone(s),t=S.source(n,e,id).surface;
  t.center=center;t.cells=[center];
  if(e.substrates.some(x=>x!=='none')){
    check(integer(e.nextCasterTurn)&&e.nextCasterTurn>e.turn);
    const cells=site.cells.filter(p=>{
      if(distance(p,center)>10)return false;
      const line=scene.ray(center,p);check(typeof line?.clear==='boolean');return line.clear;
    }).map(S.point);
    t.cloud={cells,untilTurn:e.nextCasterTurn};
  }else delete t.cloud;
  n.turn.bonus=false;n.revision++;
  return Links.reconcile(s,n);
}
function obscured(s,place,p){
  return S.active(s,place).some(r=>r.spell===id&&r.surface.cloud&&
    s.turnNo<r.surface.cloud.untilTurn&&S.has(r.surface.cloud.cells,p));
}
function sight(s,place,path,base){
  const ray=Z.sight(s,place,path,base);
  if(path.some(p=>obscured(s,place,p)))ray.visible=false;
  return ray;
}
function push(s,e,src){
  const {center,place}=src.surface,u=subject(s,e.actor),from=S.point(u.position);
  check(e.contactFree===true&&Array.isArray(e.push)&&e.push.length===2&&
    !s.shelters&&S.active(s,place).every(r=>r===src)&&from.z===center.z);
  const site=S.geometry(s,place),map=graph(site),path=e.push.map(S.point);
  const q=path[0].q-from.q,r=path[0].r-from.r;
  if(S.same(center,from))check(e.directionReviewed===true);
  else check(q===from.q-center.q&&r===from.r-center.r);
  check(path[0].z===from.z&&S.same(path[1],S.offset(path[0],q,r))&&
    map.edge(from,path[0])?.feet===5&&map.edge(path[0],path[1])?.feet===5);
  const {world,events}=Path.run(s,site,{kind:'forced',subject:e.actor,feet:10,path,revision:s.revision});
  check(!world.pendingContacts&&events.every(x=>x.reason==='stopped'));
  return {from,to:S.point(world.units[e.actor].position),stopped:!!events.length};
}
function end(s,e,scene,draw){
  const src=source(s,e,scene,'end'),t=src.surface,u=subject(s,e.actor);
  check(e.turn>(t.end[e.actor]??-1)&&u.hp>0&&u.occupies!==false&&(u.width??1)===1&&
    distance(t.center,u.position)<=5&&scene.ray(t.center,u.position,e.actor)?.clear===true);
  const route=push(s,e,src),n=structuredClone(s),{rolls,die}=ledger(draw);
  S.source(n,e,id).surface.end[e.actor]=e.turn;
  const q={id,actor:src.caster,rank:src.rank},selection={ids:[e.actor],cover:[0]};
  const effect={dc:src.dc,save:{ability:'str',half:true},
    damage:{type:'bludgeoning',count:src.rank-1,sides:8}};
  Saves.validate(s,q,effect,selection);
  const [event]=Saves.apply(n,q,effect,selection,die,scene);
  if(!event.save.passes&&!n.units[e.actor].dead){
    event.push=route;n.units[e.actor].position=route.to;
  }
  n.revision++;
  return {world:Links.reconcile(s,n),events:[{...event,rolls}]};
}
const direct=field.handler(s=>{
  const a=s.localChoice,prior=s.interrupt?.choice;
  check(a&&stamp(a.token));
  if(prior)check(prior.id===id&&prior.decision===a.token&&prior.revision===a.revision);
  return {[a.token]:prior?{...a,revision:s.revision}:a};
});
module.exports=Object.freeze({...direct,handler:field.handler,move,end,obscured,sight});
