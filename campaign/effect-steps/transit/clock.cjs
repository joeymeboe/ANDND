'use strict';

// The host is the sole clock. Mode changes only select a reviewed conversion.
// An advance may cross several deadlines. Report their exact scheduled instants.
module.exports = function(records,input,host) {
  const {fields,integer,index,list,identity,requireValue,typed} = host.inputs;
  const {clock,conversions,commands} = fields(input,['clock','conversions','commands'],'clock');
  fields(clock,['now','pending','closed'],'clock.state');
  const rates = index(conversions,'clock.conversion');
  const now=typed(records,'Measure',clock.now);
  let tick=integer(now.atoms,'clock.tick',0);
  const closed=new Set(list(clock.closed,'clock.closed').map(k=>identity(k,'clock.closed')));
  requireValue(closed.size===clock.closed.length,'clock.duplicate');
  const pending=index(clock.pending,'clock.pending');
  for (const [id,timer] of pending) {
    fields(timer,['id','source','due','rank'],'timer');
    identity(timer.source,'timer.source');
    integer(timer.rank,'timer.rank',0);
    integer(timer.due,'timer.due',tick);
    requireValue(!closed.has(id),'clock.reopen');
  }
  const events=[];
  const orderedTimers=()=>Array.from(pending.values()).sort((a,b)=>a.due-b.due || a.rank-b.rank ||
    (a.id<b.id ? -1 : a.id>b.id ? 1 : 0));
  function close(timer,kind,at) {
    events.push({timer:timer.id,source:timer.source,kind,at});
    pending.delete(timer.id);
    closed.add(timer.id);
  }
  function elapsed(command) {
    fields(command,['mode','quantity'],'clock.advance');
    const rate=rates.get(command.mode);
    requireValue(rate!==undefined,'clock.unknown');
    fields(rate,['id','unit','atomsPerStep'],'clock.rate');
    const quantity=typed(records,'Measure',command.quantity);
    requireValue(rate.unit===quantity.unit,'clock.unit');
    const n=integer(quantity.atoms,'clock.quantity',0);
    return integer(n*integer(rate.atomsPerStep,'clock.step',0),'clock.delta',0);
  }
  for (const command of list(commands,'clock.commands')) {
    const cancel=Object.hasOwn(command,'remove');
    if (cancel) identity(fields(command,['remove'],'clock.remove').remove,'clock.source');
    const destination=integer(tick+(cancel ? 0 : elapsed(command)),'clock.destination',tick);
    for (const timer of orderedTimers()) {
      if(timer.due>destination) break;
      close(timer,'expire',timer.due);
    }
    tick=destination;
    if (cancel) {
      for (const timer of orderedTimers()) if(timer.source===command.remove) close(timer,'remove',tick);
    }
  }
  return {events,clock:{now:{unit:now.unit,atoms:tick},pending:orderedTimers(),closed:Array.from(closed).sort()}};
};
