'use strict';
// PHB 259. The splash belongs to the attack. A direct hit leaves a
// separate damage roll due after the target's next turn has resolved.
const {instant,named,World,check,dice}=require('../../dm-spell-instant.cjs');
const {reviewed}=require('../../spell-rulings/influence.cjs');
const {measured}=require('../4/aura-of-life.cjs');
const {ledger}=require('../shared/bonus.cjs');
const Attacks=require('../../spell-engine/attacks.cjs');
const Links=require('../../spell-engine/links.cjs');
const id='melfs-acid-arrow',level=2,target={kind:'creature',range:90,sight:false};
function measure(s,q,scene){
  const a=named(s,q),{result,positions}=World.bind(scene,q.actor,target,q.targets);
  const k=result.ids[0],u=s.units[k];
  check(k===a.target&&a.place===scene.id&&u.place===a.place&&s.units[q.actor].place===a.place&&
    measured(s,scene,k).kind==='creature'&&measured(s,scene,q.actor).kind==='creature'&&
    Number.isSafeInteger(u.instance)&&u.instance>0&&Number.isSafeInteger(s.turnNo)&&
    Number.isSafeInteger(a.nextTargetTurn)&&a.nextTargetTurn>s.turnNo);
  const grant=s.casters[q.actor].grants.find(g=>g.id===id&&g.rank===q.rank&&g.provider===q.provider&&g.mode===q.mode);
  check(Number.isSafeInteger(grant?.attack));
  return {k,positions,result,attack:grant.attack,ability:grant.stat,body:u.instance,ac:u.ac,
    due:a.nextTargetTurn,observers:Attacks.validate(s,q,result)??null};
}
function acid(draw,count,critical=false){
  return {type:'acid',...dice(draw,4,count,0,critical)};
}
function apply(s,c,m,dc,draw,scene){
  const e=Attacks.attackOnly(s,s.last.choice,m,m.result,draw);
  // A redirected shot never splashes back onto the real creature.
  if(e.mirror?.redirected)return [e];
  const {passes,crit}=e.attack;
  Attacks.damage(s,e,acid(draw,c.rank+2,crit),{savedHalf:!passes,crit,magical:true,auraScene:scene},draw);
  if(passes&&!s.units[m.k].dead){
    (s.acidArrows??=[]).push({instance:c.instance,rank:c.rank,caster:c.actor,target:m.k,body:m.body,due:m.due});
    e.due=m.due;
  }
  return [e];
}
function endTurn(s,e,draw){
  reviewed(s,e);
  const t=s.acidArrows?.find(x=>x.instance===e.instance&&x.target===e.actor&&x.caster===e.caster);
  check(t&&e.kind==='end-turn'&&e.actor===s.turn.active&&s.units[e.actor].instance===t.body&&
    e.turn===s.turnNo&&t.due===e.turn&&!s.focusSave&&e.resolved===true);
  const out=structuredClone(s),{die,rolls}=ledger(draw),event={id:t.target};
  out.acidArrows.splice(s.acidArrows.indexOf(t),1);
  if(!out.acidArrows.length)delete out.acidArrows;
  if(!out.units[t.target].dead)Attacks.damage(out,event,acid(die,t.rank),{magical:true},die);
  else event.skipped='dead';
  out.lastAcidArrow={instance:e.instance,turn:e.turn,event,rolls};
  out.revision++;
  return Links.reconcile(s,out);
}
module.exports=Object.freeze({...instant({id,level,target,components:'VSM',material:'rhubarb-and-adder-stomach',
  type:'acid',subjects:m=>[m.k],measure,apply}),endTurn});
