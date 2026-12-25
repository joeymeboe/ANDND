// Desktop review of disposable, pre-encounter session checkpoints. These use
// 32-character play IDs. Never convert one to a 24-character app vault slot.
'use strict';
const {createHash}=require('node:crypto');
const {Area:A,AreaPlay:P}=require('./game-runtime.cjs');
const {reconcile}=require('./production-world-audit.cjs');
const tag=x=>createHash('sha256').update(A.canonical(x)).digest('hex');
const source='444b61984d9affe8a8c151891765365ca1641d58255187b747af95e42af84c62';
const edition='73470bf6697ab0500fd97820a7e23e12307088b8f57c702fe61dad0ea7643e51';
const admission='5575a2229f0d4b448dd92c864449ef24e0656041c712e108696439238e62fcb4';
const check=x=>{if(!x)throw Error('Return comparison refused.')};
const same=(a,b)=>check(A.canonical(a)===A.canonical(b));

function review(matrix){
  check(tag(matrix)===source);
  const dm=require('./dm-session40.cjs').open(),area=dm.catalog();
  check(dm.revision===admission);
  check(area.digest===edition&&area.entry===matrix.entry&&!area.clock&&!area.journey);
  const basis=tag([source,edition,dm.revision]);
  const edges=structuredClone(matrix.plans[0].steps);
  // Admission v2 withholds both ends of the conditional passage. A check
  // result is not the missing return guarantee, even if the app allows it.
  const obligations=edges.map(edge=>({id:'r'+tag([basis,edge]).slice(0,62),
    kind:edge.needs.length?'unresolved':'permit',review:'admission'}));
  check(edges.length===2*area.routes.length);
  for(const e of edges){
    const r=area.routes.find(r=>r.id===e.id);
    check(r?.back&&((r.from===e.from&&r.to===e.to)||(r.to===e.from&&r.from===e.to)));
    same(e.needs,r.needs??[]);
  }
  same(matrix.items.map(i=>[i.id,i.at]).sort(),area.items.map(i=>[i.id,i.at]).sort());
  const events=structuredClone(matrix.events);
  for(const event of events)same(area.events.find(e=>e.id===event.id),event);

  function inspect(row,seen){
    A.keys(row,'state head view');
    // The caller provides the independently retained head and original view.
    // Restore from a plain copy to bypass any writer cache.
    const saved=dm.restore(structuredClone(row.state),row.head);
    check(!saved.battle&&/^[a-f0-9]{32}$/.test(saved.play.play));
    const view=dm.view(saved),scene=dm.scene(saved);
    same(view,row.view);
    const {play,seed,partyBuild,history}=saved.play;
    let s=P.create(area,{play,seed,partyBuild,rng:2});
    const visits={hero:[area.entry],ally:[area.entry]},journal=[];
    const counts={arrivals:0,revisits:0,gifts:0,checks:0};
    for(const h of history){
      const next=P.replay(area,s,h,null),who=s.actor,other=who==='hero'?'ally':'hero';
      const here=s.at[who],together=here===s.at[other];
      const {verb,id}=h.action.verb==='confirm'?s.pending.action:h.action;
      const expected=[who],owners={...s.owners},known=structuredClone(s.known);
      const learn=key=>{if(!known[who].includes(key))known[who].push(key)};
      if(verb==='switch')expected.pop();
      else if(verb==='group')expected.push(other);
      else if(verb==='go'){
        const i=edges.findIndex(e=>e.id===id&&e.from===here),edge=edges[i];
        check(edge&&obligations[i].kind==='permit');
        if(s.grouped)expected.push(other);
        if(visits[who].includes(edge.to))counts.revisits++;
        for(const traveler of expected)visits[traveler].push(edge.to);
        seen.add(obligations[i].id);
        counts.arrivals++;
      }else if(verb==='take'){
        check(owners[id]===here);
        owners[id]=who;
        if(together)expected.push(other);
      }else if(verb==='give'&&!next.pending){
        check(together&&owners[id]===who);
        owners[id]=other;expected.push(other);counts.gifts++;
      }else if(verb==='talk'){
        for(const e of events)if(e.on==='talk'&&e.person===id)learn(e.fact);
      }else if(verb==='inspect'||verb==='reveal')learn(events.find(e=>e.id===id).fact);
      else if(verb==='check'&&!next.pending){
        const roll=next.rolls.at(-1);
        check(roll.event===id&&roll.actor===who&&roll.id===h.id);
        if(roll.success)learn(events.find(e=>e.id===id).fact);
        counts.checks++;
      }else if(verb==='finish'&&!next.pending)expected.splice(0,1,'hero','ally');
      else check(verb==='cancel'||next.pending);
      same(expected,h.audience);same(next.owners,owners);same(next.known,known);
      for(const k of ['hero','ally'])check(next.at[k]===visits[k].at(-1));
      if(expected.includes(view.actor))journal.push({line:h.line,turn:h.turn,words:h.actor===view.actor?h.words:''});
      s=next;
    }
    same(s,saved.play);same(visits,scene.visited);
    check(!scene.actions.some(o=>o.verb==='report'||
      o.verb==='go'&&edges.some(e=>e.id===o.target&&e.needs.length)));
    same(view.journal,journal.slice(-12));
    same(view.bag,area.items.filter(i=>s.owners[i.id]===s.actor).map(i=>i.name));
    same(view.facts,s.known[s.actor].map(id=>area.facts.find(f=>f.id===id).text));
    return counts;
  }
  function compare(rows){
    try{
      const seen=new Set(),traces=rows.map(row=>inspect(row,seen));
      const observations=Array.from(seen,id=>({id,basis,permitted:true}));
      return {coverage:reconcile(basis,obligations,observations),traces};
    }catch{throw Error('Return comparison refused.')}
  }
  return Object.freeze({compare});
}
module.exports={review};
