// PHB p. 257. The caster, original body, vessel, borrowed body and its
// own soul have different positions and permissions. No sheet is copied.
'use strict';
const {check,subject,choice}=require('../../spell-rulings/host.cjs');
const H=require('../../spell-rulings/influence.cjs');
const R=require('../../spell-world/relocation.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const {save}=require('../../spell-engine/saves.cjs');
const {active}=require('../../spell-engine/conditions.cjs');
const Timing=require('../../../game/spell-timing.js');
const id='magic-jar',level=6;
function near(s,a,b){
  R.measured(s,a.place,a.position);R.measured(s,b.place,b.position);
  // Separate local map coordinates cannot prove a fatal range failure.
  check(a.place===b.place);
  return distance(a.position,b.position)<=100;
}
function inspect(s,q,a,auth){
  const u=subject(s,q.actor),item=s.casters[q.actor].components.items.find(i=>i.id===auth.item);
  check(!s.jarSouls?.[q.actor]&&item?.quantity===1&&item.owner===q.actor&&a.held===true&&a.ornamental===true);
  R.measured(s,u.place,u.position);
  return {item:a.item,dc:auth.dc,place:u.place,position:u.position};
}
function apply(s,row,facts){
  s.effects.push(row);
  (s.jarSouls??={})[row.caster]={...facts,instance:row.instance,host:null,refused:{}};
  return {id:row.target};
}
// Controller permissions, never a player-facing observation packet.
function roles(s,k){
  const r=H.live(s,id,k);
  if(!r)return null;
  const j=choice(s.jarSouls,k);
  check(r.instance===j.instance);
  const result={originalBody:k,catatonic:true,controller:k,observeFrom:j.host??j.item};
  if(!j.host)return {...result,move:false,reactions:false,actions:j.lost?[]:['return','possess']};
  return {...result,statisticsFrom:j.host,alignmentFrom:k,featuresFrom:k,mentalFrom:k,
    displaced:{soul:j.host,observeFrom:j.item,move:false,actions:false,reactions:false}};
}
function operate(s,e,draw){
  const {out}=H.stage(s,id,e),j=choice(out.jarSouls,e.actor),body=subject(out,e.actor);
  check(e.actor===e.caster&&j.instance===e.instance&&!j.lost);
  if(e.kind==='host-death'){
    const host=subject(out,j.host);
    check(host.dead===true&&e.host===j.host&&e.saveConfirmed===true&&Number.isSafeInteger(body.saves.cha));
    const rolls=[],result=save(out,e.actor,'cha',j.dc,0,H.die(draw,rolls));
    if(!result.passes||!near(out,host,j)){j.lost=true;body.dead=true;body.hp=0}
    j.host=null;
    out.lastJar={kind:e.kind,save:result,rolls};
    return out;
  }
  check(s.turn.active===e.actor&&e.canAct===true);
  out.turn=Timing.use(out.turn,e.actor,'action',0);
  if(j.host){
    check(e.kind==='release'&&j.host===e.host);
    const host=subject(out,j.host);
    check(!host.dead&&near(out,host,j));j.host=null;
    return out;
  }
  if(e.kind==='return'){
    check(!body.dead&&near(out,j,body));
    return destroy(out,e.actor,j);
  }
  const t=subject(out,e.target);
  check(e.kind==='possess'&&e.target!==e.actor&&t.type==='humanoid'&&!t.dead&&near(out,j,t)&&
    e.visible===true&&e.warded===false&&!active(s,e.target,'protection-from-evil-and-good')&&
    !active(s,e.target,'magic-circle')&&(j.refused[e.target]??0)<=s.clock&&
    !out.jarSouls[e.target]&&!Object.values(out.jarSouls).some(v=>v.host===e.target));
  const rolls=[],result=save(out,e.target,'cha',j.dc,0,H.die(draw,rolls));
  if(result.passes)j.refused[e.target]=out.clock+86400;
  else j.host=e.target;
  out.lastJar={kind:e.kind,save:result,rolls};
  return out;
}
function destroy(out,k,j){
  const body=subject(out,k),host=j.host&&subject(out,j.host);
  if(body.dead||j.lost||!near(out,host||j,body)){body.hp=0;body.dead=true}
  if(host&&(host.dead||!near(out,j,host))){host.hp=0;host.dead=true}
  const c=out.casters[k].components,item=c.items.find(x=>x.id===j.item);
  check(item?.owner===k&&item.quantity===1&&item.type==='ornamental-vessel');
  item.quantity=0;
  if(item.held){item.held=false;c.freeHands++}
  out.effects=out.effects.filter(r=>!(r.spell===id&&r.caster===k&&r.instance===j.instance));
  delete out.jarSouls[k];
  return out;
}
// A destroyed container forces an immediate settlement. An ended spell
// still has a settlement record after the dispel removed its effect link.
function finish(s,e){
  H.reviewed(s,e);
  const out=structuredClone(s),j=choice(out.jarSouls,e.actor);
  check(e.actor===e.caster&&j.instance===e.instance&&e.item===j.item&&
    (e.kind==='destroy'&&e.destroyed===true||e.kind==='ended'&&!s.effects.some(r=>
      r.spell===id&&r.caster===e.actor&&r.instance===j.instance)));
  out.revision++;
  return destroy(out,e.actor,j);
}
module.exports=Object.freeze({id,level,range:['point','self',null],casting:[1,'minute'],seconds:null,
  material:{id:'ornamental-vessel',minCopper:50000},inspect,apply,roles,operate,finish});
