'use strict';

// Validate a composed trigger graph before any operation can run. Use the
// host's certified profiles for cost and authority, never the pack's claims.
module.exports = function(records, input, host) {
  const {fields,integer,list,index,requireValue,identity} = host.inputs;
  const {owners,operations,graph,roots,limit} = fields(input,
    ['owners','operations','graph','roots','limit'],'limits',['attempts']);
  const budget=integer(limit,'limit',1);
  const rights=index(owners,'owner');
  const ops=index(operations,'operation');
  const nodes=index(graph,'node');
  const links=new Map(), indegree=new Map(), costs=new Map();
  for (const id of nodes.keys()) indegree.set(id,0);
  for (const [id,row] of nodes) {
    fields(row,['id','pack','operation','then'],'trigger');
    const owner=rights.get(row.pack);
    const op=ops.get(row.operation);
    requireValue(owner && op && owner.operations.includes(op.id),'limits.operation');
    for (const direction of ['read','write']) {
      const allowed=new Set(new Map(Object.entries(owner)).get(direction));
      const keys=list(new Map(Object.entries(op)).get(direction),'operation.access');
      requireValue(keys.every(k=>allowed.has(identity(k,'access'))),'limits.permission');
    }
    costs.set(id,integer(op.work,'operation.work',1));
    const edges=[];
    for (const edge of list(row.then,'next')) {
      fields(edge,['target','count','delay','times'],'edge');
      const target=nodes.get(edge.target);
      requireValue(target && owner.invoke.includes(target.pack),'limits.edge');
      const count=integer(edge.count,'edge.count',1);
      const delay=integer(edge.delay,'edge.delay',0);
      const times=integer(edge.times,'edge.times',1);
      if (target.id===id && delay>0) {
        // Finite scheduled re-fire of this occurrence. It may not branch
        // into additional copies of itself or reset its own remaining count.
        requireValue(count===1 && !edges.some(e=>e.repeat),'limits.recurrence');
        edges.push({target:id,repeat:true,times,delay,count});
      } else {
        requireValue(times===1,'limits.series');
        indegree.set(target.id,indegree.get(target.id)+1);
        edges.push({target:target.id,count,delay});
      }
    }
    links.set(id,edges);
  }
  const order=[];
  for (const [id,n] of indegree) if (!n) order.push(id);
  for (const id of order) {
    for (const edge of links.get(id)) if (!edge.repeat) {
      const next=indegree.get(edge.target)-1;
      indegree.set(edge.target,next);
      if (!next) order.push(edge.target);
    }
  }
  requireValue(order.length===nodes.size,'limits.cycle');
  const counts=new Map();
  for (const root of list(roots,'roots')) {
    requireValue(nodes.has(root),'limits.root');
    counts.set(root,(counts.get(root)||0)+1);
  }
  let remaining=budget;
  const plan=[];
  for (const id of order) {
    const count=counts.get(id)||0;
    if (!count) continue;
    const edges=links.get(id);
    const series=edges.find(e=>e.repeat);
    const total=integer(count*(series ? series.times+1 : 1),'limits.total',1);
    const unit=costs.get(id);
    if (total>Math.floor(remaining/unit)) return {status:'refused',reason:'limits.budget'};
    remaining-=total*unit;
    plan.push({id,count,total,cost:total*unit,interval:series?.delay || 0});
    for (const edge of edges) if (!edge.repeat) {
      const next=integer(total*edge.count,'limits.fanout',1);
      counts.set(edge.target,integer((counts.get(edge.target)||0)+next,'limits.accumulation',1));
    }
  }
  const work=budget-remaining;
  if (Object.hasOwn(input,'attempts')) {
    // Validate the proposed execution prefix before the writer accepts any
    // change. A refused attempt releases no partial instructions to a caller.
    const quotas=new Map(plan.map(p=>[p.id,p.total]));
    let used=0;
    for (const call of index(input.attempts,'attempt').values()) {
      fields(call,['id','node','work'],'attempt');
      const credit=quotas.get(call.node);
      const amount=integer(call.work,'attempt.work',1);
      if (!credit || amount>costs.get(call.node) || amount>budget-used) {
        return {status:'refused',reason:'limits.overrun'};
      }
      quotas.set(call.node,credit-1);
      used+=amount;
    }
    return {status:'within',work,used};
  }
  return {status:'bounded',work,plan};
};
