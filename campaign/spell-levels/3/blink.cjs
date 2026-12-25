// PHB p. 219. A transit is separate from the effect so even dispelling
// the effect leaves an outstanding, verifiable return obligation.
'use strict';
const {check,subject,valid}=require('../../spell-rulings/host.cjs');
const H=require('../../spell-rulings/influence.cjs');
const R=require('../../spell-world/relocation.cjs');
const {key,distance}=require('../../spell-world/geometry.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const Timing=require('../../../game/spell-timing.js');
const id='blink',level=3;
function pair(s,k){
  const u=subject(s,k),site=R.location(s,u.place);
  check(valid(site.plane)&&(u.width??1)===1);
  if(site.plane==='ethereal')return null;
  check(valid(site.ethereal)&&R.location(s,site.ethereal).plane==='ethereal');
  R.measured(s,site.ethereal,u.position);
  return site.ethereal;
}
function inspect(s,k,a){
  check(!s.blinkTransit?.[k]);
  const plane=pair(s,k);
  check(plane===null||a.ethereal===plane);
  return {plane};
}
function apply(s,row,{plane}){
  if(plane!==null)s.effects.push(row);
  return {id:row.target,failed:plane===null};
}
function endTurn(s,e,draw){
  const {out,row}=H.stage(s,id,e);
  check(e.kind==='end-turn'&&e.actor===s.turn.active&&e.actor===row.caster&&!s.blinkTransit?.[e.actor]&&
    e.turn===s.turnNo&&Number.isSafeInteger(e.turn)&&e.turn>(row.lastTurn??-1));
  const t=subject(out,e.actor),plane=pair(out,e.actor);
  check(plane&&plane===e.ethereal);
  row.lastTurn=e.turn;
  const rolls=[],away=H.die(draw,rolls)(20)>=11;
  out.lastBlink={turn:e.turn,away,rolls};
  if(!away)return out;
  (out.blinkTransit??={})[e.actor]={turn:e.turn,instance:e.instance,place:t.place,origin:t.position,plane};
  return R.placeAll(out,plane,[{id:e.actor,position:t.position}]);
}
function senses(s,k){
  const away=s.blinkTransit?.[k];
  if(!away)return null;
  check(subject(s,k).place===away.plane&&R.location(s,away.plane).plane==='ethereal');
  return {observe:away.place,visionFeet:60,gray:true,hearing:true,interact:away.plane};
}
// The host authorizes the chosen visible point. If *no* space is free in
// the radius, resolve the nearest legal tie using the real ordered draw.
function land(s,e,draw){
  const t=s.blinkTransit?.[e.actor];
  check(t&&t.instance===e.instance&&e.actor===e.caster&&senses(s,e.actor));
  const site=R.location(s,t.place);
  check(site.landingComplete===true&&Array.isArray(site.landingOrder)&&
    new Set(site.landingOrder.map(key)).size===site.landingOrder.length);
  const cells=site.landingOrder.map(p=>R.measured(s,t.place,p)).filter(p=>R.empty(s,t.place,p));
  check(cells.length);
  const nearest=Math.min(...cells.map(p=>distance(p,t.origin))),rolls=[];
  let destination;
  if(nearest<=10){
    check(e.visible===true&&e.position);
    destination=cells.find(p=>distance(p,t.origin)<=10&&key(p)===key(e.position));
  }else{
    check(!e.position);
    const options=cells.filter(p=>distance(p,t.origin)===nearest);
    destination=options.length===1?options[0]:options[H.die(draw,rolls)(options.length)-1];
  }
  check(destination);
  const out=R.placeAll(s,t.place,[{id:e.actor,position:destination}]);
  delete out.blinkTransit[e.actor];
  out.lastBlink={turn:s.turnNo,away:false,rolls};
  return out;
}
function arrive(s,e,draw){
  H.reviewed(s,e);
  const t=s.blinkTransit?.[e.actor];
  check(t&&e.kind==='return'&&e.turn===s.turnNo&&
    (s.turn.active===e.actor&&s.turnNo>t.turn||!H.live(s,id,e.actor)));
  const out=land(s,e,draw);out.revision++;
  return out;
}
function dismiss(s,e,draw){
  const {out,row}=H.stage(s,id,e);
  check(e.kind==='dismiss'&&e.actor===row.caster&&Conditions.traits(s,e.actor).canAct);
  out.turn=Timing.use(s.turn,e.actor,'action',0);
  H.remove(out,row);
  return s.blinkTransit?.[e.actor]?land(out,e,draw):out;
}
module.exports=Object.freeze({id,level,range:['point','self',null],components:'VS',
  duration:()=>({focus:false,seconds:60}),inspect,apply,endTurn,senses,arrive,dismiss});
