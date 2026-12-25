'use strict';
// Exhaustive quotient for the rehearsal-approved reader. One active observer
// at a time. No board result, claim from another actor, or future movement
// can be used here as starting knowledge.
const {check,digest}=require('../rules-expansion/record.cjs');
const PIN='cc970d6a390f63f42f2b57f3b9b2d88df22a30f65011c7c126931c80877a2d5b';
function explore(raw,reverse=false){
  check(typeof raw==='string'&&raw.length<2000000&&digest(raw)===PIN&&typeof reverse==='boolean');
  const source=JSON.parse(raw);
  check(source.authority==='offline-review-only'&&source.routes.length===16&&source.places.length===16);
  const directions=source.routes.flatMap(r=>[r,{...r,from:r.to,to:r.from}]);
  const people=new Map(source.places.flatMap(p=>p.people.map(id=>[id,p.id])));
  const nodes=source.places.map(p=>p.id);
  const tests=source.events.filter(e=>e.on==='check');
  const ends=source.events.filter(e=>e.on==='finish');
  const facts=[...new Set([...directions,...source.events].flatMap(r=>r.needs||[]).concat(tests.map(q=>q.fact)))];
  check(tests.length===4&&ends.length===3&&facts.length<=16&&people.size===2);
  // Reduce only observations without a consumer. The visible menu projection
  // hides these same inert actions during differential verification.
  const bit=f=>{const i=facts.indexOf(f);check(i!==-1);return 1<<i;};
  const need=e=>(e.needs||[]).reduce((m,k)=>m|bit(k),0);
  const position=id=>{const p=nodes.indexOf(id);check(p>=0);return p;};
  const events=source.events.filter(e=>e.on==='finish'||facts.includes(e.fact));
  const scene=new Map();
  const labels=new Set();
  for(const at of nodes){
    const opts=[];
    for(const e of events){
      const talk=e.on==='talk';
      if((talk?people.get(e.person):e.at)!==at)continue;
      const id=talk?e.person:e.id;
      const gain=e.fact?bit(e.fact):0;
      const attempt=e.on==='check'?1<<tests.indexOf(e):0;
      const stop=e.on==='finish'?1<<ends.indexOf(e):0;
      const token=e.on+'/'+id;
      check(!labels.has(token));
      labels.add(token);
      opts.push({verb:e.on,id,need:need(e),to:position(at),gain,attempt,stop});
    }
    for(const r of directions)if(r.from===at){
      opts.push({verb:'go',id:r.id,need:need(r),to:position(r.to),gain:0,attempt:0,stop:0});
      labels.add('go/'+r.id);
    }
    scene.set(at,reverse?opts.reverse():opts);
  }
  const index=new Map(),states=[],pred=[],first=new Map(),stops=new Map();
  function add(p,known,attempts,parent,action){
    const code=(known*16+attempts)*16+p;
    if(index.has(code))return index.get(code);
    const id=states.length;
    const pattern=tests.map((t,i)=>attempts&(1<<i)?known&bit(t.fact)?'1':'0':'_').join('');
    states.push({id,p,known,attempts,pattern,parent,action,options:[],edges:[],
      direct:0,possible:0,stable:0,entry:p===position(source.entry)});
    pred.push([]);
    if(!first.has(pattern))first.set(pattern,id);
    index.set(code,id);
    return id;
  }
  add(position(source.entry),0,0,-1,null);
  let moves=0,checks=0,terminals=0;
  for(const v of states){
    check(states.length<=100000);
    for(const op of scene.get(nodes[v.p])){
      if((op.need&v.known)!==op.need||(op.attempt&v.attempts))continue;
      if(op.verb!=='talk'&&(op.gain&v.known))continue;
      const action={verb:op.verb,id:op.id};
      v.options.push(action);
      if(op.stop){
        v.direct|=op.stop;terminals++;
        const label=v.pattern+'/'+op.stop;
        if(!stops.has(label))stops.set(label,{id:v.id,action});
        continue;
      }
      if(op.attempt)checks++;
      const result=[];
      for(const pass of op.attempt?[true,false]:[true]){
        const to=add(op.to,pass?v.known|op.gain:v.known,v.attempts|op.attempt,v.id,
          op.attempt?{...action,pass}:action);
        result.push(to);pred[to].push(v.id);
        moves++;
      }
      v.edges.push(result);
    }
  }
  // Least fixed point, separately per local stop. A stable strategy must
  // tolerate every result of a check. A loop alone never proves recovery.
  const queue=[];
  for(const v of states)if(v.direct){
    v.possible=v.stable=v.direct;
    queue.push(v.id);
  }
  for(const id of queue){
    for(const predecessor of pred[id]){
      const v=states[predecessor];
      let possible=v.possible,stable=v.stable;
      for(const choices of v.edges){
        let guaranteed=7;
        for(const to of choices){
          possible|=states[to].possible;
          guaranteed&=states[to].stable;
        }
        stable|=guaranteed;
      }
      if(possible!==v.possible||stable!==v.stable){
        v.possible=possible;v.stable=stable;queue.push(v.id);
      }
    }
  }
  // Return to entry without another roll, even if every remaining check
  // were declined. Cycles are visited once.
  const exits=states.filter(v=>v.entry).map(v=>v.id);
  for(const id of exits)for(const parent of pred[id]){
    const s=states[parent];
    if(!s.entry&&s.attempts===states[id].attempts){
      s.entry=true;exits.push(parent);
    }
  }
  const directionsSeen=new Set(),statesByVerdict=new Set();
  for(const state of states){
    for(const o of state.options)if(o.verb==='go')directionsSeen.add(state.p+'/'+o.id);
    if(!state.pattern.includes('_'))statesByVerdict.add(state.pattern);
    check(!(state.stable&~state.possible));
  }
  const summaries={places:nodes.length,directions:directionsSeen.size,checks:tests.length,
    conditionalDirections:directions.filter(d=>d.needs.length).length,
    verdictPatterns:first.size,completeVerdicts:statesByVerdict.size,states:states.length,transitions:moves,
    rollForks:checks,finishChoices:terminals,definedStops:ends.length,reachableStops:new Set([...stops.values()].map(t=>t.action.id)).size,
    reachableStopPatterns:stops.size,
    possibleStopStates:states.filter(v=>v.possible).length,guaranteedStopStates:states.filter(v=>v.stable).length,
    noLocalStop:states.filter(v=>!v.possible).length,noReturn:states.filter(v=>!v.entry).length};
  function trace(id){
    const path=[];
    for(let n=id;states[n].parent!==-1;n=states[n].parent)path.push(states[n].action);
    return path.reverse();
  }
  function projection(v){
    return {place:nodes[v.p],known:facts.filter((f,i)=>v.known&(1<<i)),
      attempted:tests.filter((t,i)=>v.attempts&(1<<i)).map(t=>t.id)};
  }
  const paths=[...[...first.values()].map(trace),...[...stops.values()].map(t=>[...trace(t.id),t.action])];
  return {summaries,states,paths,projection,labels,facts,tests,source};
}
module.exports={explore};

// A disjoint quotient keeps both travelers and every right relevant to the
// single conditional crossing. A report changes knowledge, never roll history.
// Joint passage can grant a shared return even when only one traveler knows why.
function crossings(raw){
  check(typeof raw==='string'&&raw.length<2000000&&digest(raw)===PIN);
  const source=JSON.parse(raw),where=source.places.map(p=>p.id);
  const conditional=source.routes.filter(r=>r.needs.length);
  check(conditional.length===1&&conditional[0].needs.length===1);
  const gate=conditional[0],fact=gate.needs[0];
  const triggers=source.events.filter(e=>e.fact===fact);
  check(triggers.length===1&&triggers[0].on==='check'&&!triggers[0].needs);
  const trial=triggers[0];
  const ids=new Map(),states=[],pred=[],queue=[];
  const stamp=x=>[x.lead,...x.at,+x.grouped,x.known,x.attempts,x.reported,+x.shared].join('/');
  const home=where.indexOf(source.entry);
  function add(frame,parent,command){
    const code=stamp(frame);
    if(ids.has(code))return ids.get(code);
    const id=states.length;
    check(id<40000&&frame.at.every(i=>i>=0)&&(!frame.grouped||frame.at[0]===frame.at[1]));
    check(!(frame.reported&~frame.known));
    states.push({id,frame,parent,command,edges:[],returns:false});
    pred.push([]);ids.set(code,id);
    return id;
  }
  add({lead:0,at:[home,home],grouped:false,known:0,attempts:0,reported:0,shared:false},-1,null);
  const counts={states:0,transitions:0,checks:0,reports:0,switches:0,groups:0,
    groupedPassages:0,sharedWithoutKnowledge:0,singlePassages:0,unableToReunite:0};
  for(const v of states){
    const x=v.frame,k=x.lead,b=1<<k,other=1<<(1-k),origin=where[x.at[k]];
    const append=(command,delta)=>{
      const to=add({...x,...delta},v.id,command);
      v.edges.push({command,to});
      if(command.verb!=='check')pred[to].push(v.id);
      counts.transitions++;
    };
    append({verb:'switch'},{lead:1-k});
    counts.switches++;
    if(x.at[0]===x.at[1]){
      append({verb:'group'},{grouped:!x.grouped});
      counts.groups++;
      if((x.known&b)&&!(x.known&other)){
        append({verb:'report',fact},{known:x.known|other,reported:x.reported|other});
        counts.reports++;
      }
    }
    if(origin===trial.at&&!(x.known&b)&&!(x.attempts&b)){
      for(const pass of [false,true]){
        append({verb:'check',id:trial.id,pass},{attempts:x.attempts|b,known:pass?x.known|b:x.known});
      }
      counts.checks++;
    }
    for(const r of source.routes){
      if(r.from!==origin&&r.to!==origin)continue;
      if(r===gate){
        if(!x.shared&&!(x.known&b))continue;
        if(x.grouped)counts.groupedPassages++;
        else counts.singlePassages++;
        if(!(x.known&b))counts.sharedWithoutKnowledge++;
      }
      const at=x.at.slice();
      at[k]=where.indexOf(r.from===origin?r.to:r.from);
      if(x.grouped)at[1-k]=at[k];
      append({verb:'go',id:r.id},{at,shared:x.shared||x.grouped&&r===gate});
    }
    if(x.at.every(p=>p===home)){
      v.returns=true;
      queue.push(v.id);
    }
  }
  for(const id of queue)for(const ancestor of pred[id]){
    if(!states[ancestor].returns){states[ancestor].returns=true;queue.push(ancestor);}
  }
  counts.states=states.length;
  counts.unableToReunite=states.filter(s=>!s.returns).length;
  return {counts,states,trial,gate,where};
}
module.exports.crossings=crossings;
