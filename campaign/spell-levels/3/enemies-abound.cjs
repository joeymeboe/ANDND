// Xanathar's Guide p. 155. The spell changes perception, not the faction
// on the sheet. Target selection and the ordinary action share one receipt.
'use strict';
const H=require('../../spell-rulings/influence.cjs');
const {check,subject,choice}=require('../../spell-rulings/host.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const {distance,key}=require('../../spell-world/geometry.cjs');
const id='enemies-abound',level=3,feet=120;
const selection=()=>({spec:{kind:'creature',range:feet,sight:true}});
const immune=(s,k)=>Conditions.immunities(s,k).has('frightened');
function enemies(s,actor,scene){
  if(!H.live(s,id,actor))return [];
  const origin=subject(s,actor);
  check(scene.id===origin.place&&scene.revision===s.revision&&scene.known(actor,actor));
  const ids=[];
  for(const u of scene.entities){
    if(u.id===actor||u.kind!=='creature'||!scene.known(actor,u.id))continue;
    const t=subject(s,u.id);
    check(t.place===origin.place&&key(t.position)===key(u.position));
    if(t.dead)continue;
    const line=scene.ray(origin.position,t.position,u.id);
    check(typeof line?.visible==='boolean');
    if(line.visible)ids.push(u.id);
  }
  check(new Set(ids).size===ids.length);
  return ids.sort();
}
// Legal recipients come from the host's own ability and line-of-effect
// checks. The player cannot nominate a subset, a draw or a desired result.
function choose(s,e,scene,draw){
  const {out,row}=H.stage(s,id,e);
  check(e.kind==='random-target'&&Number.isSafeInteger(e.serial)&&e.serial>(row.choiceNo??0)&&
    Number.isSafeInteger(e.range)&&e.range>=0&&e.complete===true&&Conditions.traits(s,e.actor).canAct);
  const from=subject(s,e.actor).position;
  const ids=enemies(s,e.actor,scene).filter(k=>{
    const to=subject(s,k).position;
    if(distance(from,to)>e.range)return false;
    const legal=choice(e.legal,k);
    check(typeof legal==='boolean');
    return legal&&scene.ray(from,to,k).clear===true;
  });
  check(ids.length);
  const rolls=[],index=ids.length===1?0:H.die(draw,rolls)(ids.length)-1;
  row.choiceNo=e.serial;
  out.lastInfluence={actor:e.actor,instance:e.instance,serial:e.serial,target:ids[index],rolls};
  return out;
}
// Consult before offering an opportunity. The attack resolver still owns
// payment, damage and any interrupts. This never grants a second reaction.
function opportunity(s,e,scene){
  H.stage(s,id,e);
  check(e.kind==='opportunity'&&typeof e.provokes==='boolean'&&typeof e.able==='boolean');
  return !!(e.provokes&&e.able&&s.turn.reactions[e.actor]&&Conditions.traits(s,e.actor).canAct&&
    enemies(s,e.actor,scene).includes(e.target));
}
function damage(s,e,draw){
  const {out,row}=H.stage(s,id,e);
  check(e.kind==='damage'&&Number.isSafeInteger(e.amount)&&e.amount>0&&
    Number.isSafeInteger(e.serial)&&e.serial>(row.damageNo??0)&&typeof e.attempt==='boolean');
  row.damageNo=e.serial;
  if(e.attempt){
    if(immune(s,e.actor))H.remove(out,row);
    else H.repeat(out,row,'int',draw);
  }
  return out;
}
module.exports=Object.freeze({id,level,feet,seconds:60,ability:'int',components:'VS',selection,
  eligible:()=>true,immune,automatic:true,enemies,choose,opportunity,damage});
