'use strict';

// One disposable owner sequence. The sealed host supplies the current frame,
// world orders and adjudications separately from the request. No storage I/O.
module.exports = function(records,input,host) {
  const {fields,integer,index,ordered,requireValue}=host.inputs;
  const {codec,gear,clockPlan,escort,path,link,view,speech,combat,authority,reopen}=
    fields(input,['codec','gear','clockPlan','escort','path','link','view','speech',
      'combat','authority','reopen'],'sequence');
  const save=data=>JSON.parse(JSON.stringify(data));
  const stamp=data=>host.digestText(JSON.stringify(ordered(data)));
  const same=(a,b)=>stamp(a)===stamp(b);
  const frame=codec.scope;
  const owner=path.actor;
  const open=(observer,at)=>host.records(codec.contract,{...frame,observer,at});
  const world=open(owner,frame.at);
  // One conditional repair. Carry the full paid receipt inside this simulation.
  const paid=host.inventory(world,gear);
  requireValue(paid.status==='conditional' && paid.item?.owner===owner &&
    paid.grant?.owner===owner && paid.grant.source===paid.item.id &&
    paid.expected===frame.at && paid.receipt.actor===owner,'sequence.item');
  const head=paid.receipt.after;
  const live=open(owner,head);
  const allocation=host.helper(live,escort);
  const {conversions,advance,finish}=clockPlan;
  let state={paid,clock:clockPlan.clock,escort:allocation.state,cursor:path.start,
    world:save(combat.initial),log:[],link:true,completed:[]};
  const start=state.clock.now.atoms;
  const actors=index(state.world.actors,'world.actors');
  const helper=state.escort.helper;
  const first=state.clock.pending.find(t=>t.id===link.timer);
  const due=state.clock.pending.find(t=>t.source===helper?.id);
  requireValue(first && first.source===link.source && due && due.due===helper.until &&
    !actors.has(helper.id) && !actors.has(paid.item.id) && helper.id!==paid.item.id &&
    start===state.world.tick && start===state.escort.tick && start===state.cursor.at &&
    same(actors.get(owner).point,state.cursor.point),'sequence.start');
  function advanceTime(at) {
    const now=state.clock.now;
    const quantity={unit:now.unit,atoms:integer(at-now.atoms,'sequence.delta',0)};
    const step=host.clock(live,{clock:state.clock,conversions,commands:[{mode:advance,quantity}]});
    requireValue(step.clock.now.atoms===at,'sequence.rate');
    state.clock=step.clock;
    return step.events;
  }
  function expired(row) {
    state.log.push([row.at,row.kind,row.timer]);
    if (row.timer===link.timer) state.link=false;
    if (row.timer===due.id) {
      const end=host.helper(live,{template:escort.template,initial:state.escort,commands:[],through:row.at});
      requireValue(end.results.length===1 && end.results[0].kind==='expired' &&
        end.results[0].entity===row.source,'sequence.custody');
      state.escort=end.state;
      state.log.push([row.at,'returned',end.results[0].returned]);
    }
  }
  function checkpoint() {
    if (!reopen) return;
    const before=stamp(state);
    state=save(state);
    requireValue(stamp(state)===before,'sequence.restore');
  }
  for (const part of path.segments) {
    const route=host.crossing(live,{...path,start:state.cursor,segments:[part]});
    const timers=advanceTime(route.cursor.at);
    // Clock boundary precedes an entry at the very same instant. Fractional
    // contacts remain ordered by the swept path, without a rounded clock step.
    let i=0;
    for (const e of route.events) {
      while (i<timers.length && timers.at(i).at<=e.tick) expired(timers.at(i++));
      state.log.push([e.tick,e.kind,e.area,state.link,e.part]);
    }
    while (i<timers.length) expired(timers.at(i++));
    state.cursor=route.cursor;
    state.world.actors=state.world.actors.map(a=>a.id===owner?{...a,point:route.cursor.point}:a);
    state.world.tick=state.clock.now.atoms;
    checkpoint();
  }
  const target=state.world.actors.find(a=>a.id===view.target);
  const m=view.measurement;
  requireValue(view.actor===owner && target && path.unit===m.unit && m.at===head &&
    same(state.cursor.point,m.source.low) && same(target.point,m.destination.low),'sequence.endpoint');
  const aim=host.measure(live,view).shown;
  requireValue(aim.status==='eligible','sequence.range');
  const now=state.clock.now.atoms;
  const talk=speech.exchange;
  requireValue(talk.event.speaker===owner && talk.event.listener===target.id &&
    talk.now===now && speech.viewers.length===2,'sequence.speaker');
  const shown=[],responses=[];
  const viewers=new Set();
  for (const viewer of speech.viewers) {
    requireValue(!viewers.has(viewer.observer) && actors.has(viewer.observer),'sequence.viewer');
    viewers.add(viewer.observer);
    const reply=host.exchange(open(viewer.observer,head),{...talk,viewer});
    responses.push(reply.requests);
    shown.push({id:viewer.observer,messages:reply.shown});
  }
  // One witnessed request, even when two players inspect the result.
  const [requests,other]=responses;
  requireValue(same(requests,other) && requests.length===1 &&
    stamp(requests[0])===authority.request,'sequence.request');
  const request=requests[0];
  state.clock.pending=[...state.clock.pending,{id:request.event,source:request.constraint,
    due:request.until,rank:speech.rank}];
  state.log.push([now,'requested',request.event]);
  const confirmed=index(authority.events,'world.confirmed');
  const operations=index(combat.bindings,'world.bindings');
  const facts=[];
  const initialPoints=state.world.actors.map(a=>a.point);
  for (const row of combat.events) {
    const e=row.event;
    const receipt=confirmed.get(e.id);
    requireValue(receipt && receipt.digest===stamp(row) && receipt.head===head &&
      receipt.order===state.completed.length,'sequence.provenance');
    const op=operations.get(e.kind)?.op;
    if (op==='act' || op==='hit') {
      requireValue(receipt.active===e.source && state.world.turn?.id===receipt.encounter &&
        e.subject===target.id && state.world.turn.order.includes(e.source),'sequence.turn');
    }
    for (const timer of advanceTime(row.at)) expired(timer);
    const update=host.bridge(live,{initial:state.world,bindings:combat.bindings,events:[row]});
    state.world=update.state;
    requireValue(state.world.tick===state.clock.now.atoms &&
      same(state.world.actors.map(a=>a.point),initialPoints),'sequence.divergence');
    facts.push(...update.facts.map(f=>f.op));
    state.completed.push(e.id);
    checkpoint();
  }
  requireValue(state.completed.length===confirmed.size && new Set(state.completed).size===confirmed.size &&
    !state.world.turn && same(authority.awards,state.world.awards),'sequence.outcome');
  for (const timer of advanceTime(finish)) expired(timer);
  state.world.tick=state.clock.now.atoms;
  checkpoint();
  // Re-delivery after interruption cannot issue a second award or charge.
  const replay=host.bridge(live,{initial:state.world,bindings:combat.bindings,events:combat.events});
  const {scope,request:order}=gear.session;
  const receipt=state.paid.receipt;
  const session={scope:{...scope,head:{...scope.head,digest:head,revision:receipt.revision},
    spent:[...scope.spent,receipt.command]},request:order,plan:null,
    previous:{origin:scope.origin,session:scope.session,receipt}};
  const retry=host.inventory(live,{...gear,session});
  requireValue(retry.status==='replay' && same(retry.receipt,receipt) &&
    !replay.facts.length && same(state.world,replay.state),'sequence.retry');
  return {log:state.log,clock:state.clock.now,closed:state.clock.closed,
    point:state.cursor.point,inside:state.cursor.inside,aim,shown,
    issued:state.completed,positions:initialPoints,health:state.world.actors.map(a=>a.hp),
    effects:state.world.effects,awards:state.world.awards,history:state.world.history.length,
    charge:state.paid.accounts[0].balance.atoms,gear:state.paid.item.id,revision:receipt.revision,
    cargo:state.escort.cargo,removed:state.escort.closed,retry:retry.status,facts};
};
