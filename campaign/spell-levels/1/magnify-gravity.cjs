'use strict';
// EGW p. 188. The area affects loose objects until the caster's next turn.
// A failed creature's speed follows it through its own next turn.
const {action}=require('../5/destructive-wave.cjs');
const {check,named,World,Conditions}=require('../../dm-spell-instant.cjs');
const {subject,sync}=require('../../spell-rulings/host.cjs');
const {distance,key}=require('../../spell-world/geometry.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const {abilityCheck}=require('../../spell-support.cjs');
const {ledger}=require('../shared/bonus.cjs');
const id='magnify-gravity',level=1;
const aim={kind:'point',range:60,sight:true,area:{shape:'sphere',size:10}};
const integer=Number.isSafeInteger;
function formula(rank,dc){
  check(integer(rank)&&rank>=level&&rank<=7&&integer(dc)&&dc>0);
  return {dc,save:{ability:'con',half:true},damage:{type:'force',count:rank+1,sides:8}};
}
function measure(s,q,scene,target,dc){
  const a=named(s,q),place=subject(s,q.actor).place;
  check(q.targets.length===0&&scene.id===place&&scene.revision===s.revision&&
    integer(s.turnNo)&&s.turnNo>=0&&integer(a.nextCasterTurn)&&a.nextCasterTurn>s.turnNo&&
    !Conditions.list(s,q.actor).some(c=>c.kind==='blinded'));
  const frame=World.bind(scene,q.actor,aim,[],a.origin);
  check(key(frame.positions[0])===key(s.units[q.actor].position));
  const selection={ids:[],cover:[]},through=[];
  for(const [i,k] of frame.result.ids.entries()){
    const u=subject(s,k);
    check(u.kind!=='object'&&u.place===place&&key(u.position)===key(frame.positions[i+1]));
    if(u.dead)continue;
    const end=k===q.actor?a.nextCasterTurn:a.nextTurns?.[k];
    check(integer(end)&&end>s.turnNo);
    selection.ids.push(k);selection.cover.push(frame.result.cover[i]);through.push(end);
  }
  const effect=formula(q.rank,dc);
  Saves.validate(s,q,effect,selection);
  return {place,origin:frame.point,turn:s.turnNo,nextCasterTurn:a.nextCasterTurn,through,
    selection,positions:frame.positions,cells:frame.result.cells,
    auras:Saves.hasAuras(s)?Saves.measure(s,effect,selection,scene):null};
}
function active(s){
  if(!s.gravityBursts?.length)return [];
  check(integer(s.turnNo));
  return s.gravityBursts.filter(b=>b.turn<=s.turnNo&&
    (s.turnNo<b.nextCasterTurn||b.slowed.some(r=>s.turnNo<=r.through)));
}
function apply(s,c,result,draw,link,scene){
  const {place,origin,turn,nextCasterTurn,through,selection}=result.detail;
  const staged={...s,revision:s.revision-1};
  const events=selection.ids.length?
    Saves.apply(staged,s.last.choice,formula(c.rank,result.dc),selection,draw,scene):[];
  Object.assign(s,staged,{revision:c.instance});
  const slowed=events.flatMap((e,i)=>e.save.passes||s.units[e.id].dead?[]:[{target:e.id,through:through[i]}]);
  s.gravityBursts=[...active(s),{caster:c.actor,instance:c.instance,rank:c.rank,place,
    origin,dc:result.dc,turn,nextCasterTurn,slowed}];
  return events;
}
function speed(s,k,base){
  check(integer(base)&&base>=0);
  const slow=active(s).some(b=>b.slowed.some(r=>r.target===k&&s.turnNo<=r.through));
  return slow&&!require('../4/freedom-of-movement.cjs').active(s,k)?Math.floor(base/2):base;
}
// Adjudicate only this additional check. The host still owns reach, ordinary
// permissions, costs and the actual object movement in the same transaction.
function objectCheck(s,e,scene,draw){
  sync(s,e);
  const t=subject(s,e.object),actor=subject(s,e.actor);
  check(e.reviewed===true&&['pickup','move'].includes(e.kind)&&s.turn.active===e.actor&&
    e.turn===s.turnNo&&integer(s.turnNo)&&scene.revision===s.revision&&scene.id===t.place&&
    actor.place===t.place&&t.kind==='object'&&!t.destroyed&&Conditions.traits(s,e.actor).canAct&&
    !s.interrupt&&!s.pending&&!s.pendingFall&&!s.review&&!s.turn.prompt&&!s.focusSave);
  if(t.carriedBy||t.wornBy||t.heldBy)return {required:false};
  check(t.carriedBy===null&&t.wornBy===null&&scene.known(e.actor,e.object)&&
    scene.entities.some(x=>x.kind==='object'&&x.id===e.object&&key(x.position)===key(t.position)));
  const rows=active(s).filter(b=>{
    if(b.place!==t.place||s.turnNo>=b.nextCasterTurn||distance(b.origin,t.position)>10)return false;
    const ray=scene.ray(b.origin,t.position,e.object);
    check(typeof ray?.clear==='boolean');return ray.clear;
  });
  if(!rows.length)return {required:false};
  check(rows.length===1&&rows[0].instance===e.instance&&integer(e.mod));
  const next=structuredClone(s),{rolls,die}=ledger(draw);
  const result=abilityCheck(next,e.actor,{ability:'str',dc:rows[0].dc,mod:e.mod,
    advantage:e.advantage,disadvantage:e.disadvantage,guidance:e.guidance,fearInSight:e.fearInSight},die);
  next.lastGravityCheck={actor:e.actor,object:e.object,instance:e.instance,kind:e.kind,result,rolls};
  next.revision++;
  return {required:true,passes:result.passes,world:next};
}
module.exports=Object.freeze({...action({id,level,components:'VS',range:['point','feet',60],
  duration:['timed','round',1],target:{kind:'local'},measure,apply}),formula,active,speed,objectCheck});
