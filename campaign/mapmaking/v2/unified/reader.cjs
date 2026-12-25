'use strict';
// Offline command rehearsal. Uses the shared step writer, not the campaign
// save store. The supplied trigger and action evaluators must be pure.
const {createHash}=require('node:crypto');
const {index}=require('../../../continuous-space.cjs');
const Route=require('../../../unified-route.cjs');
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const copy=x=>JSON.parse(JSON.stringify(x));
const same=(a,b)=>String(a)===String(b);
function check(ok,why){if(!ok)throw Error(why)}
function create(packageData,initial={},hooks={}){
  const geo=copy(packageData),map=gameplayKey(geo),seed=copy(initial),space=index(geo);
  check(geo.unified===1&&geo.entry&&space.issues.length===0,'invalid package');
  const speed=seed.speed??30,decisions=[];
  check(Number.isSafeInteger(speed)&&speed>0,'invalid speed');
  const gates=new Set(Object.values(geo.endpoints).map(e=>e.route));
  let state=copy({at:seed.at??geo.entry,occupants:seed.occupants??geo.occupants,
    active:[],remaining:speed,turn:1,fired:[],used:[],closed:seed.closed??[],foes:[]});
  check(state.closed.every(id=>gates.has(id)),'unknown gate');
  const seats=[state.at,...state.occupants.map(o=>o.at)];
  check(seats.every(at=>space.cell(at)?.walkable)&&new Set(seats.map(String)).size===seats.length,'invalid seats');
  const ids=state.occupants.map(o=>o.id);
  check(ids.every(id=>typeof id==='string'&&id)&&new Set(ids).size===ids.length,'invalid occupants');
  let head=hash([1,map,seed,state]);
  function options(s,actor=s){
    return {from:actor.at,revision:geo.revision,budget:actor===s?s.remaining:actor.speed??speed,
      allow:e=>!s.closed.includes(e.route),
      occupied:new Set(s.occupants.filter(o=>o!==actor).map(o=>String(o.at))),
      events:at=>actor===s?geo.actions.filter(a=>a.encounter&&same(a.at,at)&&!s.fired.includes(a.id)):[]};
  }
  function dispatch(input,expected=head){
    check(expected===head,'stale head');
    const command=copy(input),s=copy(state),events=[],path=[];
    let cost=0,reason=null;
    switch(command.type){
    case 'move':{
      const opts=options(s);
      check(space.cell(command.to)?.walkable,'invalid destination');
      const plan=Route.query(space,{...opts,to:command.to});
      check(plan.prefix.length,plan.reason??'no move');
      const moved=Route.commit(space,{...opts,path:plan.path,current:()=>options(s),apply(step){
        s.at=step.at;s.remaining-=step.cost;path.push(step.at);
        for(const a of step.events){
          s.fired.push(a.id);
          const joined=!s.active.includes(a.encounter);
          if(joined)s.active.push(a.encounter);
          const outcome=hooks.trigger?.(copy(a),copy(s))??{};
          const foes=outcome.foes??ids;
          check(Array.isArray(foes)&&foes.every(id=>ids.includes(id)),'unknown foe');
          for(const id of foes)if(!s.foes.includes(id))s.foes.push(id);
          events.push({type:'trigger',id:a.id,encounter:a.encounter,joined,result:outcome.result??null});
        }
        return step.events.length?'trigger':null;
      }});
      cost=moved.cost;reason=moved.reason;
      break;
    }
    case 'act':{
      const a=geo.actions.find(a=>a.id===command.id&&!a.encounter);
      check(a&&!s.used.includes(a.id),'action unavailable');
      const prop=a.prop&&geo.placements.find(p=>p.id===a.prop);
      check(a.named||same(a.at,s.at)||prop?.solid&&same(a.approach,s.at),'out of reach');
      const result=hooks.action?.(copy(a),copy(s))??null;
      // A bound offline scenario can end a scripted encounter. Only the
      // matching, sole encounter can release its own pursuing occupants.
      const resolved=hooks.resolve?.(copy(a),copy(s));
      if(resolved!=null){
        check(s.active.length===1&&s.active[0]===resolved,'unresolved encounter');
        s.occupants=s.occupants.filter(o=>!s.foes.includes(o.id));
        s.active=[];s.foes=[];
        events.push({type:'resolved',encounter:resolved});
      }
      s.used.push(a.id);events.push({type:'action',id:a.id,result});
      break;
    }
    case 'gate':{
      const {id,open}=command;
      check(gates.has(id)&&typeof open==='boolean'&&s.closed.includes(id)===open,'invalid gate change');
      check(Object.values(geo.endpoints).some(e=>e.route===id&&e.mode==='door'&&
        (same(e.at,s.at)||same(e.landing,s.at))),'out of reach');
      hooks.gate?.(copy(command),copy(s));
      s.closed=open?s.closed.filter(g=>g!==id):[...s.closed,id];
      events.push({type:'gate',id,open});break;
    }
    case 'end':
      for(const id of s.foes){
        const actor=s.occupants.find(o=>o.id===id);
        const opts=options(s,actor);
        check(Number.isSafeInteger(opts.budget)&&opts.budget>=0,'invalid pursuit speed');
        // Plan towards the hero but never enter the occupied last square.
        const plan=Route.query(space,{...opts,to:s.at});
        const moved=Route.commit(space,{...opts,path:plan.path.slice(0,-1),apply(step){actor.at=step.at}});
        events.push({type:'pursuit',id,at:actor.at,cost:moved.cost,reason:moved.reason??(plan.path.length?null:plan.reason)});
      }
      s.turn++;s.remaining=speed;
      break;
    default:throw Error('unknown command');
    }
    const receipt=copy({map,previous:head,command,events,path,cost,reason,at:s.at,turn:s.turn,remaining:s.remaining});
    head=hash([receipt,s]);state=s;
    decisions.push({command,head});
    return {...receipt,head};
  }
  function save(){return copy({version:1,map,seed,decisions,head})}
  return {dispatch,save,get state(){return copy(state)},get head(){return head},
    query(to){
      check(space.cell(to)?.walkable,'invalid destination');
      // Do not leak mutable references to the authoritative package.
      return Route.query(index(copy(geo)),{...options(state),to,
        events:at=>copy(options(state).events(at))});
    }};
}
function gameplayKey(geo){
  if(!Object.hasOwn(geo,'swatch'))return hash(geo);
  // Stone/slab tints are presentation only. Keep the full bundle hash in
  // the catalogs while retaining the prior gameplay key for save replay.
  const {swatch,...rules}=geo;
  check(swatch&&Object.entries(swatch).every(([k,v])=>['stone','slab'].includes(k)&&/^[a-f0-9]{6}$/i.test(v)),'bad tint');
  return hash(rules);
}
function replay(geo,save,hooks={}){
  check(save?.version===1&&save.map===gameplayKey(geo)&&Array.isArray(save.decisions),'wrong map or save version');
  const reader=create(geo,save.seed,hooks);
  for(const {command,head} of save.decisions){
    check(reader.dispatch(command).head===head,'invalid decision hash');
  }
  check(reader.head===save.head,'invalid save head');
  return reader;
}
module.exports={create,replay};
