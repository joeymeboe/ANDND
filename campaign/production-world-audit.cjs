// Offline verification helpers. Source review is a one-way count. Nothing
// here converts a review row into a scene, traveler, link or executable action.
'use strict';
const A=require('../game/area.js');
const World=require('../game/dm-world.js');
const ensure=ok=>{if(!ok)throw Error('World verification unavailable.');};
const unique=rows=>new Set(rows).size===rows.length;
const list=x=>Array.isArray(x)&&x.length<=100000;
function inspectReview(input){
  ensure(input?.format===1&&typeof input.revision==='string'&&/^[0-9a-f]{64}$/.test(input.revision));
  ensure(list(input.regions)&&input.regions.length&&unique(input.regions.map(r=>r.id)));
  const owner=new Map(),out={regions:input.regions.length,units:0,references:0,
    internal:0,crossRegion:0,unresolved:0,blockedUnits:0,runtimeLinks:0};
  for(const r of input.regions){
    ensure(r.authority==='review-only'&&typeof r.id==='string'&&r.id.length>0);
    ensure(list(r.units)&&list(r.references)&&list(r.blocked));
    for(const u of r.units){
      ensure(!owner.has(u)&&typeof u==='string'&&u.length>0);
      owner.set(u,r.id);
    }
    ensure(unique(r.blocked)&&r.blocked.every(u=>owner.get(u)===r.id));
    out.units+=r.units.length;
    out.blockedUnits+=r.blocked.length;
  }
  for(const r of input.regions)for(const ref of r.references){
    ensure(owner.get(ref.unit)===r.id&&typeof ref.status==='string'&&
      (ref.destination===null||typeof ref.destination==='string'));
    out.references++;
    const dest=owner.get(ref.destination);
    if(!dest)out.unresolved++;
    else if(dest===r.id)out.internal++;
    else out.crossRegion++;
  }
  ensure(out.references===out.internal+out.crossRegion+out.unresolved);
  return Object.freeze(out);
}

// Every expected edge comes from a separate authored list. A stale result
// never counts as coverage, and a forbidden action needs evidence of refusal.
function reconcile(basis,requirements,observed){
  ensure(typeof basis==='string'&&/^[a-f0-9]{64}$/.test(basis)&&list(requirements)&&requirements.length>0&&list(observed));
  const ledger=new Map(),seen=new Set();
  const totals={passed:0,failed:0,unvisited:0,forbidden:0,unresolved:0};
  for(const row of requirements){
    ensure(A.id(row.id)&&!ledger.has(row.id)&&['permit','deny','unresolved'].includes(row.kind));
    ensure(row.kind==='permit'||A.id(row.review));
    ledger.set(row.id,row);
    if(row.kind==='unresolved')totals.unresolved++;else totals.unvisited++;
  }
  for(const o of observed){
    const expected=ledger.get(o.id);
    ensure(expected&&o.basis===basis&&expected.kind!=='unresolved'&&!seen.has(o.id)&&typeof o.permitted==='boolean');
    seen.add(o.id);totals.unvisited--;
    if(o.permitted!==(expected.kind==='permit'))totals.failed++;
    else if(o.permitted)totals.passed++;
    else totals.forbidden++;
  }
  return Object.freeze({...totals,complete:!totals.failed&&!totals.unvisited&&!totals.unresolved});
}

// Enumerate a bounded, untimed objective graph. This is intentionally not a
// merge key for timed or dialogue runs. Check those traces in full separately.
function exploreQuests(scenario,{seeds,ids,limit=5000,diagnostics=false}){
  const g=World.compile(scenario);
  ensure(list(seeds)&&seeds.length&&list(ids)&&ids.length&&unique(ids)&&Number.isSafeInteger(limit)&&limit>0&&limit<=50000);
  const rows=new Map([...scenario.links,...scenario.actions].map(a=>[a.id,a]));
  for(const id of ids){
    const a=rows.get(id);
    ensure(a&&!a.answer);
    ensure([...(a.effects||[]),...(a.check?.failure||[])].every(e=>['quest','spend','take','money','flag','promise','settle','see'].includes(e[0])));
    for(const c of a.when)ensure(!['before','from','knows'].includes(c[0]));
  }
  ensure(scenario.outcomes.every(o=>o.when.every(c=>!['before','from','knows'].includes(c[0]))));
  const k=s=>A.canonical([s.place,s.seed,s.actor,s.members,s.items,s.flags,s.money,s.rolls.length,
    Object.values(s.quests).map(q=>q.state),s.promises.map(p=>p.status),s.ending]);
  const results=new Set(),used=new Set(),absent=new Set(),states=new Map(),queue=[],prev=new Map();
  const terminal=new Set(),edges=new Set(),changes=new Set();
  // The engine keeps confirmed command histories. First sight in this
  // multi-source BFS minimizes action count (confirmation costs no edge).
  const witnesses=diagnostics?{actions:{},changes:{},results:{},stranded:null}:null;
  function witness(s){
    return {seed:s.seed,commands:s.history.map(c=>c.id),head:s.head};
  }
  function note(group,key,s){
    if(witnesses&&!Object.hasOwn(witnesses[group],key))witnesses[group][key]=witness(s);
  }
  let greatest=0;
  function offer(s,depth){
    const key=k(s);
    if(!states.has(key)){
      ensure(states.size<limit);
      states.set(key,states.size);queue.push({s,depth});
      greatest=Math.max(greatest,depth);
    }
    return states.get(key);
  }
  for(const seed of seeds)offer(g.create('proof',seed),0);
  for(let i=0;i<queue.length;i++){
    const {s,depth}=queue[i];
    if(s.ending){results.add(s.ending);terminal.add(i);note('results',s.ending,s);continue;}
    const options=new Set(g.view(s).actions.map(a=>a.id));
    for(const id of ids){
      if(!options.has(id)){absent.add(id);continue;}
      used.add(id);
      let v=g.step(s,g.request(s,id));
      if(v.pending){
        const aborted=g.step(v,g.request(v,'cancel'));
        ensure(k(s)===k(aborted));
        v=g.step(v,g.request(v,'confirm'));
      }
      note('actions',id,v);
      for(const [name,q] of Object.entries(s.quests)){
        const after=v.quests[name].state;
        if(q.state!==after){
          const change=[name,q.state,after].join('.');
          changes.add(change);note('changes',change,v);
        }
      }
      const next=offer(v,depth+1);
      if(!prev.has(next))prev.set(next,new Set());
      prev.get(next).add(i);edges.add(i+'|'+id+'|'+next);
    }
  }
  // Fixed point in the reversed graph detects soft locks, including loops
  // whose only action is to walk back to another stranded state.
  const canFinish=new Set(terminal);
  for(const i of canFinish)for(const j of prev.get(i)||[])canFinish.add(j);
  if(witnesses&&states.size!==canFinish.size)
    witnesses.stranded=witness(queue.find((_,i)=>!canFinish.has(i)).s);
  return {states:states.size,edges:edges.size,longest:greatest,stranded:states.size-canFinish.size,
    ...(witnesses?{witnesses}:{}),
    changes:[...changes].sort(),results:[...results].sort(),unused:ids.filter(k=>!used.has(k)),
    always:ids.filter(k=>!absent.has(k))};
}
module.exports={inspectReview,reconcile,exploreQuests};
