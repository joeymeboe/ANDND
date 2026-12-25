'use strict';
// XGE 152. One reviewed ground square. Appearance, first entry per turn
// and ending a turn are independent. All receipts die with the source link.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,integer,prepare,fuel,light,test,deal,roll,free}=require('./world-common.cjs');
const {action}=require('../../spell-levels/5/destructive-wave.cjs');
const {choice,valid,subject,stamp}=require('../../spell-rulings/host.cjs');
const {measured}=require('../../spell-rulings/bursts.cjs');
const {ledger}=require('../../spell-levels/shared/bonus.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const Links=require('../../spell-engine/links.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const S=require('../../spell-world/surfaces.cjs');
const Z=require('../../spell-world/zones.cjs');
const id='create-bonfire';
function build(d,lookup){
  function measure(s,q,scene,target,dc){
    check(q.rank===0&&q.mode==='cantrip'&&stamp(s.sceneStamp)&&valid(q.decision)&&dc>0&&
      integer(s.turnNo)&&s.turnNo>=0&&!q.ready);
    const a=choice(lookup(s,q.actor),q.decision);
    check(equal(a.subjects,[])&&a.ground===true&&a.complete===true);
    const frame=S.frame(s,q,scene,a,d.range),center=frame.aim(a.center,60,true);
    measured(s,q,scene,a);
    if(scene.isGround)check(scene.isGround(center)===true);
    for(const link of s.effects)if(link.spell===id&&link.caster!==q.actor&&Conditions.inTime(s,link)&&
      link.surface.place===a.place)check(!S.has(link.surface.cells,center));
    const rows=frame.creatures([center]).map(id=>({id,cover:0}));
    const flammable=fuel(s,scene,a,[center],center);
    const {revision,...terms}=a;
    return {...prepare(s,q,scene,d,rows),center,flammable,place:a.place,turn:s.turnNo,
      seal:S.hash([terms,s.units,s.sceneStamp])};
  }
  function apply(s,c,{detail,dc},die,link,scene){
    const {center,place,turn,selection,formula,flammable}=detail;
    const effect={...formula,dc};
    link.dc=dc;
    link.surface={place,cells:[center],created:turn,entered:{},end:{},resolved:{},dice:effect.damage.count};
    const events=selection.ids.length?Saves.apply(s,s.last.choice,effect,selection,die,
      {...scene,revision:s.revision}):[];
    for(const id of light(s,flammable))events.push({id,ignited:true});
    return events;
  }
  return action({id,level:0,components:'VS',range:['point','feet',60],
    duration:['timed','minute',1],seconds:60,focus:true,target:{kind:'local'},measure,apply});
}
function exposure(s,link,k,die,scene){
  const u=subject(s,k),t=link.surface;
  check(link.spell===id&&link.rank===0&&integer(link.dc)&&link.dc>0&&integer(t.dice)&&t.dice>=1&&t.dice<=4&&
    link.caster===link.target&&S.active(s,u.place).includes(link)&&u.kind!=='object'&&!u.dead&&
    (u.width??1)===1&&S.has(t.cells,u.position)&&integer(u.saves?.dex)&&
    integer(s.turnNo)&&s.turnNo>=t.created&&(!scene||scene.revision===s.revision&&scene.id===u.place)&&
    (scene||!Saves.hasAuras(s)));
  const effect={dc:link.dc,save:{ability:'dex',half:false},damage:{type:'fire',sides:8,count:t.dice}};
  const event=test(s,scene,k,effect,0,die);
  if(!event.save.passes)deal(s,scene,event,roll(effect,die),die);
  return {...event,caster:link.caster,instance:link.instance};
}
// Called only on the movement reducer's staged state, after a real crossing.
function onEnter(s,link,k,die,scene){
  const t=link.surface;
  check(t.entered[k]===s.turnNo&&(t.resolved[k]??-1)<s.turnNo&&(t.end[k]??-1)<s.turnNo);
  const event=exposure(s,link,k,die,scene);
  t.resolved[k]=s.turnNo;
  return event;
}
function end(s,e,draw,sceneFor){
  check(!s.focusSave&&e.kind==='end'&&(S.source(s,e,id).surface.end[e.actor]??-1)<e.turn);
  const {world,link}=Z.boundary(s,e,id,'end'),{die,rolls}=ledger(draw);
  const event=exposure(world,link,e.actor,die,sceneFor?.(world,e.actor));
  return {world:Links.reconcile(s,world),events:[{...event,rolls}]};
}
// Called by the host on the staged copy after moving or dropping an
// object. Placement, release and the revision belong to that transaction.
function onObject(s,link,k){
  const u=subject(s,k);
  check(link.spell===id&&S.active(s,u.place).includes(link)&&u.kind==='object'&&
    !u.destroyed&&(u.width??1)===1&&(u.heightCells??1)===1&&S.has(link.surface.cells,u.position)&&
    typeof u.flammable==='boolean'&&(!u.flammable||typeof u.burning==='boolean'));
  if(!free(u)||!u.flammable||u.burning)return false;
  light(s,[k]);
  return true;
}
module.exports={build,onEnter,end,onObject};
