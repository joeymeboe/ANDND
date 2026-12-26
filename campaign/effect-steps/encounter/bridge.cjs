'use strict';

// Combat changes the active controls. This boundary only reads owner-resolved
// facts. The world retains the same residents, places, effects and simulation.
module.exports = function(records,input,host) {
  const {fields,typed,index,integer,ordered,requireValue,identity,list}=host.inputs;
  const {initial,events,bindings}=fields(input,['initial','events','bindings'],'encounter');
  const actors=index(initial.actors,'encounter.actors');
  const effects=index(initial.effects,'encounter.effects');
  const history=index(initial.history,'encounter.history');
  const rules=index(bindings,'encounter.rules');
  const defeated=index(initial.awards,'encounter.awards',v=>v);
  const opened=new Set(initial.opened);
  const facts=[];
  let turn=initial.turn,tick=integer(initial.tick,'encounter.tick',0);
  function get(id) {
    const who=actors.get(id);
    requireValue(who,'encounter.missing');
    return who;
  }
  function checkOrder(order) {
    requireValue(order.length>0 && order.length===new Set(order).size,'encounter.order');
    for (const id of order) get(id);
  }
  for (const actor of actors.values()) {
    typed(records,'Value',{kind:'ref',id:actor.id});
    integer(actor.hp,'encounter.hp',0);
    requireValue(actor.hp<=integer(actor.max,'encounter.max',1),'encounter.excess');
  }
  if (turn) {
    requireValue(opened.has(turn.id) && !defeated.has(turn.id),'encounter.state');
    checkOrder(turn.order);
  }
  for (const row of list(events,'encounter.events')) {
    const {event,at,body}=fields(row,['event','at','body'],'encounter.input');
    const e=typed(records,'Event',event);
    const digest=host.digestText(JSON.stringify(ordered(row)));
    if (history.has(e.id)) {
      requireValue(history.get(e.id).digest===digest,'encounter.conflict');
      continue;
    }
    tick=integer(at,'encounter.at',tick);
    const actor=get(e.subject);
    const op=rules.get(e.kind)?.op;
    requireValue(op && ['committed','prevented','cancelled'].includes(e.status),'encounter.unsettled');
    facts.push({event:e.id,op,status:e.status,subject:e.subject});
    if (e.status==='committed') {
      if (op==='begin') {
        identity(body.id,'encounter.id');
        requireValue(!turn && !opened.has(body.id) && !defeated.has(body.id),'encounter.reopen');
        checkOrder(body.order);
        opened.add(body.id);
        turn={id:body.id,order:body.order};
      } else if (op==='end') {
        requireValue(turn && turn.id===body.id && !defeated.has(body.id),'encounter.end');
        if (body.award) {
          const opposition=turn.order.filter(k=>get(k).side===body.side);
          requireValue(opposition.length && opposition.every(k=>get(k).hp===0),'encounter.early');
          defeated.set(turn.id,turn.id);
        }
        turn=null;
      } else if (op==='harm' || op==='restore') {
        requireValue(actor.hp>0 || op==='restore','encounter.downed');
        const n=integer(body.amount,'encounter.amount',1);
        const hp=op==='harm' ? Math.max(0,actor.hp-n) : Math.min(actor.max,integer(actor.hp+n,'encounter.sum'));
        actors.set(actor.id,{...actor,hp});
        if (actor.hp>0 && hp===0) facts.push({event:e.id,op:'down',subject:e.subject});
        if (actor.hp===0 && hp>0) facts.push({event:e.id,op:'wake',subject:e.subject});
      } else if (op==='dispel') {
        const layer=effects.get(body.id);
        requireValue(layer && layer.source===body.source && layer.subject===e.subject,'encounter.effect');
        effects.delete(layer.id);
      } else {
        requireValue(['act','hit'].includes(op) && turn && turn.order.includes(e.source) &&
          turn.order.includes(e.subject) && get(e.source).hp>0,'encounter.action');
      }
    }
    history.set(e.id,{id:e.id,digest});
  }
  return {facts,state:{actors:Array.from(actors.values()),turn,tick,
    effects:Array.from(effects.values()),opened:Array.from(opened),awards:Array.from(defeated.keys()),
    history:Array.from(history.values())}};
};
