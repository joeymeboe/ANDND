'use strict';
// TCE 115. One round is keyed to each recipient's next turn. The host
// dispatches that turn's choice before voluntary activity, and ends each
// link separately even if it was suppressed during that turn.
const {action}=require('../5/destructive-wave.cjs');
const {named}=require('../../dm-spell-instant.cjs');
const {World,distance,unit,frame,check,Conditions,integer}=require('../../dm-spell-agents.cjs');
const {reviewed}=require('../../spell-rulings/influence.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const Links=require('../../spell-engine/links.cjs');
const id='tashas-mind-whip',level=2;
const formula=dc=>({dc,save:{ability:'int',half:true},damage:{type:'psychic',count:3,sides:6}});
function measure(s,q,scene,target,dc){
  const a=named(s,q),place=a.place;
  frame(s,scene,place);unit(s,scene,place,q.actor);
  check(a.contactFree===true&&!q.ready&&integer(s.turnNo)&&s.turnNo>=0&&
    !Conditions.traits(s,q.actor).blinded&&a.nextTurns&&Object.keys(a.nextTurns).length===q.targets.length);
  const {result:selection,positions}=World.bind(scene,q.actor,{kind:'creature',range:90,sight:true,max:q.rank-1},q.targets);
  const due=selection.ids.map((k,i)=>{
    const u=unit(s,scene,place,k),n=a.nextTurns[k];
    check(integer(n)&&n>s.turnNo&&positions.slice(1,i+1).every(p=>distance(p,u.position)<=30)&&
      !s.effects.some(t=>t.spell===id&&t.target===k&&Conditions.inTime(s,t)));
    return n;
  });
  check(new Set(due).size===due.length);
  const effect=formula(dc);
  Saves.validate(s,q,effect,selection);
  return {selection,positions,due,place,turn:s.turnNo,
    auras:Saves.hasAuras(s)?Saves.measure(s,effect,selection,scene):null};
}
function apply(s,c,result,die,link,scene){
  const {selection,due,place}=result.detail;
  const stage={...s,revision:s.revision-1};
  const events=Saves.apply(stage,s.last.choice,formula(result.dc),selection,die,scene);
  Object.assign(s,stage,{revision:c.instance});
  for(const [i,event] of events.entries())if(!event.save.passes&&!s.units[event.id].dead)
    s.effects.push({...link,target:event.id,place,until:null,due:due[i]});
  delete s.localChoice;
  return events;
}
function due(s,e){
  reviewed(s,e);
  check(!s.focusSave&&!s.travelPending&&!s.spellPath&&s.turn.active===e.actor&&s.turnNo===e.turn&&integer(e.turn));
  const rows=s.effects.filter(t=>t.spell===id&&t.target===e.actor&&t.caster===e.caster&&
    t.instance===e.instance&&t.due===e.turn&&Conditions.inTime(s,t));
  check(rows.length===1);
  return rows[0];
}
function choose(s,e){
  const out=structuredClone(s),r=due(out,e);
  check(!r.suppressed&&!r.choice&&e.kind==='choose'&&e.beforeActions===true&&
    ['move','action','bonus'].includes(e.choice)&&integer(out.units[e.actor].remaining));
  r.choice=e.choice;
  if(e.choice!=='move')out.units[e.actor].remaining=0;
  out.turn.actions=e.choice==='action'?Math.min(1,out.turn.actions):0;
  if(e.choice!=='bonus')out.turn.bonus=false;
  out.revision++;
  return Links.reconcile(s,out);
}
function endTurn(s,e){
  const out=structuredClone(s),r=due(out,e);
  check(e.kind==='end-turn'&&(r.suppressed||r.choice||e.forfeited===true));
  out.effects.splice(out.effects.indexOf(r),1);
  out.revision++;
  return Links.reconcile(s,out);
}
module.exports=Object.freeze({...action({id,level,components:'V',range:['point','feet',90],
  duration:['timed','round',1],target:{kind:'local'},measure,apply}),choose,endTurn});
