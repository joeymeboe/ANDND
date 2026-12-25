'use strict';
// PHB p. 222. A five-foot cube occupies one reviewed square. Creation
// is neither entry nor a start of turn, even on an occupied square.
const S=require('../../spell-world/surfaces.cjs');
const Z=require('../../spell-world/zones.cjs');
const {check,subject,stamp}=require('../../spell-rulings/host.cjs');
const {inTime}=require('../../spell-engine/conditions.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const {ledger}=require('../shared/bonus.cjs');
const Links=require('../../spell-engine/links.cjs');
const id='cloud-of-daggers';
const rule=S.rule({id,level:2,range:60,material:'glass-sliver',seconds:60,
  inspect(s,a,f){
    check(Number.isSafeInteger(s.turnNo)&&s.turnNo>=0&&Number.isSafeInteger(s.clock+60));
    const center=f.aim(a.center);
    check(!s.effects.some(r=>r.spell===id&&r.surface.place===f.place&&r.caster!==a.actor&&
      inTime(s,r)&&S.has(r.surface.cells,center)));
    return {center,created:s.turnNo};
  },
  create(s,link,{center,created}){
    Object.assign(link.surface,{cells:[center],created,start:{},entered:{}});
  }});
function handler(lookup){
  function spec(row,grant){
    check(row.duration[0][1]==='minute'&&row.duration[0][2]===1&&
      row.damageTypes[0]==='slashing'&&!row.saves);
    return rule.spec(row,grant);
  }
  return Object.freeze({...rule.handler(lookup),spec});
}
function onEnter(s,link,k,die,scene){
  const u=subject(s,k);
  check(link.spell===id&&S.active(s,u.place).includes(link)&&!u.dead&&u.kind!=='object'&&
    u.occupies!==false&&(u.width??1)===1&&S.has(link.surface.cells,u.position)&&
    (!scene||scene.id===u.place&&scene.revision===s.revision));
  const event={id:k,caster:link.caster,instance:link.instance};
  damage(s,event,{type:'slashing',...dice(die,4,2*link.rank)},{magical:true,auraScene:scene},die);
  return event;
}
function start(s,e,draw,sceneFor){
  const t=S.source(s,e,id).surface;
  check(!s.focusSave&&e.turn>t.created&&e.turn>(t.start[e.actor]??-1)&&e.turn>(t.entered[e.actor]??-1));
  const {world,link}=Z.boundary(s,e,id,'start'),{die,rolls}=ledger(draw);
  const event=onEnter(world,link,e.actor,die,sceneFor?.(world,e.actor));
  return {world:Links.reconcile(s,world),events:[{...event,rolls}]};
}
const direct=handler(s=>{
  const a=s.localChoice,prior=s.interrupt?.choice;
  check(a&&stamp(a.token));
  if(prior)check(prior.id===id&&prior.decision===a.token&&prior.revision===a.revision);
  return {[a.token]:prior?{...a,revision:s.revision}:a};
});
module.exports=Object.freeze({...direct,handler,start,onEnter,step:require('../../spell-engine/fields.cjs').step});
