'use strict';
// XGE 163. Consume the approved ordinary fire itself. A later ignition
// of the same object has a new serial and cannot reuse this decision.
const {action}=require('../5/destructive-wave.cjs');
const {World,named,check,creature,Conditions}=require('../../dm-spell-instant.cjs');
const {stamp,sync}=require('../../spell-rulings/host.cjs');
const {graph,key}=require('../../spell-world/geometry.cjs');
const {restricted}=require('../../spell-world/space.cjs');
const {sight:baseSight}=require('../../spell-world/zones.cjs');
const {reconcile}=require('../0/control-flames.cjs');
const {save}=require('../5/circle-of-power.cjs');
const id='pyrotechnics',level=2;
function measure(s,q,scene){
  const {place,mode,source,complete,fits,nextCasterTurn}=named(s,q);
  check(['fireworks','smoke'].includes(mode)&&fits===true&&complete===true&&q.targets.length===0&&
    s.units[q.actor].place===place&&s.places?.[place]?.authorized===true&&scene.revision===s.revision);
  const u=s.units[source];
  check(u?.kind==='object'&&u.place===place&&u.normalFlame===true&&u.burning===true&&
    u.destroyed===false&&stamp(u.instance)&&stamp(u.flameSerial)&&!u.heldBy&&!u.carriedBy&&!u.wornBy&&
    scene.known(q.actor,source)&&scene.entities.some(t=>t.id===source&&t.kind==='object'&&key(t.position)===key(u.position)));
  check(Object.values(s.units).filter(v=>v.place===place&&v.burning&&key(v.position)===key(u.position)).length===1);
  const center=u.position,flash=mode==='fireworks';
  const spec={kind:'point',range:60,sight:true,...(flash?{area:{shape:'sphere',size:10}}:{})};
  const frame=World.bind(scene,q.actor,spec,[],center);
  const common={mode,place,source,object:u.instance,serial:u.flameSerial,center,positions:frame.positions};
  if(!flash)return {...common,cells:graph(restricted(s,place)).burst(center,20)};
  check(Number.isSafeInteger(s.turnNo)&&Number.isSafeInteger(nextCasterTurn)&&nextCasterTurn>s.turnNo);
  const victims=frame.result.ids.map(k=>{
    const t=creature(s,k,'con');
    check(t.place===place&&!Conditions.active(s,k,id));
    return {id:k,con:t.saves.con,immune:Conditions.immunities(s,k).has('blinded')};
  });
  return {...common,victims,nextCasterTurn};
}
function apply(s,c,result,draw,link,scene){
  const d=result.detail,u=s.units[d.source];
  check(u.burning&&u.flameSerial===d.serial&&u.instance===d.object);
  u.burning=false;delete u.flameSerial;
  s.effects=reconcile(s).effects;
  if(d.mode==='smoke'){
    s.effects.push({...link,mode:d.mode,place:d.place,cells:d.cells,until:s.clock+60});
    return [];
  }
  const events=d.victims.map(t=>({id:t.id,immune:t.immune,save:save(s,scene,t.id,
    {key:'con',dc:result.dc,cover:0,magical:true,half:false,causes:['blinded']},draw).save}));
  for(const e of events)if(!e.immune&&!e.save.passes)s.effects.push({...link,mode:d.mode,
    target:e.id,condition:'blinded',conditionId:id+'-'+c.instance+'-'+e.id,until:null,through:d.nextCasterTurn});
  return events;
}
function sight(s,place,path,base){
  const ray=baseSight(s,place,path,base);
  if(s.effects.some(r=>r.spell===id&&r.mode==='smoke'&&r.place===place&&Conditions.inTime(s,r)&&
    path.some(p=>r.cells.some(t=>key(t)===key(p)))))ray.visible=false;
  return ray;
}
function end(s,e){
  sync(s,e);
  check(e.reviewed===true&&!s.turn.prompt&&!s.pending&&!s.interrupt);
  const live=s.effects.filter(r=>r.spell===id&&r.instance===e.instance&&r.caster===e.actor&&Conditions.inTime(s,r));
  check(live.length&&live.every(r=>r.mode==='smoke'?e.kind==='disperse'&&e.strongWind===true&&r.place===e.place:
    e.kind==='end'&&s.turn.active===e.actor&&s.turnNo===e.turn&&r.through===e.turn));
  const out=structuredClone(s);out.effects=out.effects.filter(r=>r.spell!==id||r.instance!==e.instance||r.caster!==e.actor);
  out.revision++;return require('../../spell-engine/links.cjs').reconcile(s,out);
}
module.exports=Object.freeze({...action({id,level,components:'VS',range:['point','feet',60],
  target:{kind:'self',range:0},measure,apply}),sight,end});
