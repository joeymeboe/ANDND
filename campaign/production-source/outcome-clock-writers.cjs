'use strict';
// Host-only replay. The caller retains both the approved content identity and
// the latest writer head independently. Never accept an elapsed-time field,
// a player's calendar guess or a source reference as an action.
const {Area:A,AreaStore:V,AreaPlay:P,Square:S,createTactics}=require('../game-runtime.cjs');
const {compile}=require('../expedition.cjs');
const {check,fields,integer,list,digest}=require('../rules-expansion/record.cjs');
const {prepare}=require('./outcome-review.cjs');
const {review}=require('./outcome-chain.cjs');
const {link}=require('./outcome-timeline.cjs');
const REVIEW='ab73902aaa4a745321f42e49f7168d3a7465f7d4df5f2b411c203c089270633c';
const hash=x=>A.hash(A.canonical(x));
const verified=new WeakMap();
const natural=n=>integer(n,0,Number.MAX_SAFE_INTEGER);
const order=(a,b)=>a.at-b.at||(a.id<b.id?-1:a.id>b.id?1:0);
const timeOrder=({at,id})=>({at,id});

// The in-memory trace includes only hashes, native time, source categories
// and interruption state. It is never a save, an activation or player text.
function trace(kind,scope,head,domain,roundClock,tape=[]){
  let prefix=hash([kind,scope,domain]),time=0,round=0;
  const initial=prefix,steps=[],occurrences=new Map();
  function add(command,source,end,rounds,paused,delivered,pendingRound=false,cancelled=[]){
    check(natural(end)&&end>=time&&natural(rounds)&&(!rounds||roundClock));
    const events=delivered.map(v=>{
      const index=1+(occurrences.get(v.id)??0);
      occurrences.set(v.id,index);
      return {at:v.at,source:hash(v.id),index};
    });
    const row={source,cost:end-time,time:end,rounds,round:round+rounds,paused,events,pendingRound,
      cancelled:cancelled.map(hash)};
    check(natural(row.round));
    prefix=hash([prefix,command,row]);
    steps.push({...row,prefix});
    time=end;round+=rounds;
  }
  function finish(){
    const doc=A.freeze({kind,head,initial,prefix,domain,time,round:roundClock?round:null,
      pendingRound:steps.at(-1)?.pendingRound??false,steps,permissions:[]});
    verified.set(doc,tape.map(hash));
    return doc;
  }
  return {add,finish};
}
function elapsed(start,end){
  check(verified.has(start)&&verified.has(end)&&start.initial===end.initial);
  check(start.steps.length<=end.steps.length&&start.prefix===(
    start.steps.length?end.steps[start.steps.length-1].prefix:end.initial));
  const a=verified.get(start),b=verified.get(end);
  check(a.length<=b.length&&a.every((h,i)=>b[i]===h));
  const round=start.round===null||end.round===null||start.pendingRound||end.pendingRound?null:end.round-start.round;
  check(round===null||natural(round));
  return {second:start.domain==='second'?end.time-start.time:null,round};
}

// Compare all actually delivered occurrences with a separate enumeration.
// The writer orders ties by stable identity and consumes every event at a
// stop together. No ordering rule for unrelated private effects is implied.
function due(events,before,after,delivered,canStop,cancelled=[],limit=after){
  const expected=[];
  for(const e of events){
    if(cancelled.includes(e.id))continue;
    const last=Math.min(after,limit,e.until??e.at);
    for(let at=e.at;at<=last;at+=e.interval??1){
      if(at>before)expected.push({at,id:e.id});
    }
  }
  expected.sort(order);
  check(A.canonical(delivered.map(timeOrder))===A.canonical(expected));
  if(canStop)check(!events.some(v=>v.stop&&v.at>before&&v.at<after));
}
const countRounds=b=>b.effects.reduce((n,e)=>n+e.round,b.battle?b.battle.round-1:0);
function area(input,revision,head){
  const slot=structuredClone(input);
  check(hash(slot)===head&&slot.area.digest===revision);
  V.inspect(slot,true);
  const {area:a,play:s,board}=slot;
  check(!slot.reserved&&s.writer==='app');
  let r=P.create(a,{play:s.play,seed:s.seed,rng:s.rng,partyBuild:s.partyBuild});
  const domain=a.journey?'second':a.clock?'tick':'none';
  const output=trace('area',[revision,r],head,domain,!!(a.journey&&a.encounter),board?.history);
  let tape=null;
  for(const h of s.history){
    const act=h.action.verb==='confirm'?r.pending.action:h.action;
    const next=P.replay(a,r,h,board);
    const from=a.journey?r.elapsed:r.tick,to=a.journey?next.elapsed:next.tick;
    const change=to-from;
    const delivered=next.scheduled.slice(r.scheduled.length);
    let source='zero',rounds=0;
    if(a.journey){
      const leg=a.journey.legs.find(v=>v.route===act.id);
      let limit=0;
      if(act.verb==='battleTime'){
        source='combat';
        const m=a.encounter.map;
        tape??=S.create(m,board.startSeed,board.heroClass,board.heroBuild);
        check(tape.revision<act.revision);
        // Only the transition named by a v4 writer receipt is charged.
        // Earlier unbilled legacy rounds must stay unbilled.
        while(tape.revision<act.revision-1)tape=S.replayStep(m,tape,board.history[tape.revision]);
        const after=S.replayStep(m,tape,board.history[tape.revision]);
        rounds=countRounds(after)-countRounds(tape);
        limit=P.battleSeconds(after)-P.battleSeconds(tape);
        check(change===limit&&limit>0);
        tape=after;
      }else if(!next.pending){
        if(act.verb==='camp'||act.verb==='resumeCamp'){
          source='rest';
          limit=r.trip?.left??(act.id==='short'?3600:28800);
        }else if(leg&&['go','resume','return'].includes(act.verb)){
          source='journey';
          limit=act.verb==='return'?r.trip.done:r.trip?.left??A.seconds(leg);
        }
      }
      check(change<=limit&&(!limit||change>0));
      if(change<limit)check(next.trip?.left===limit-change&&a.journey.events.some(v=>v.at===to&&v.stop));
      due(a.journey.events,from,to,delivered,source!=='combat');
    }else{
      if(act.verb==='advance'){
        check(a.clock&&change===act.amount);
        source='wait';
      }else check(!change);
      due(a.clock?.schedule??[],from,to,delivered,false,r.cancelled,a.clock?.limit);
    }
    output.add(h,source,to,rounds,!!next.trip,delivered,false,next.cancelled.slice(r.cancelled.length));
    r=next;
  }
  return output.finish();
}

// Old documents are data only. A matching world and checkpoint label are
// insufficient to authorize replay through the retired expedition writer.
function expedition(input,world,wire,head){
  check(typeof head==='string'&&Array.isArray(input.events));
  const source=compile(input);
  check(source.world===world);
  source.load(wire,head);
  throw Error('No verified legacy timeline');
}

// The observation starts at the exact new-game head. Check each complete
// state through the canonical reader and require one continuous play. No
// caller clock, inferred turn count, or outcome permission is accepted.
function shared(history,expected){
  list(history,1,A.maxHistory+1);
  const dm=require('../dm-house43.cjs').open();
  let output,previous;
  for(const [i,row] of history.entries()){
    fields(row,['state','head']);
    const {play:s}=dm.restore(structuredClone(row.state),row.head);
    check(s.revision===i&&s.history.length===i&&natural(s.clock));
    if(!i){
      check(s.clock===0);
      output=trace('session',[row.head],expected,'second',false);
    }else{
      check(s.play===previous.play&&s.campaign===previous.campaign&&s.seed===previous.seed&&
        A.canonical(s.partyBuild)===A.canonical(previous.partyBuild)&&
        A.canonical(s.creationRules??null)===A.canonical(previous.creationRules??null)&&
        A.canonical(s.history.slice(0,-1))===A.canonical(previous.history));
      output.add(s.history.at(-1),'session',s.clock,0,!!s.pending,[]);
    }
    previous=s;
  }
  check(history.at(-1).head===expected);
  return output.finish();
}
function position(from,to,unit,ticks){
  check(['second','month','round','anchor'].includes(unit));
  if(unit==='second'||unit==='round')check(integer(ticks,1,Number.MAX_SAFE_INTEGER));
  return relative(elapsed(from,to),unit,ticks);
}
function relative(clock,unit,ticks){
  const value=clock[unit];
  return natural(value)?(value<ticks?-1:value===ticks?0:1):null;
}

function comparisons({base,extension,comparison},scope){
  const prior=prepare(base,extension);
  check(typeof comparison==='string'&&digest(comparison)===REVIEW);
  const original=JSON.parse(base),earlier=JSON.parse(extension),late=JSON.parse(comparison);
  fields(scope,['revision','rows']);
  check(scope.revision===original.revision&&late.revision===original.revision&&
    late.parent===digest(extension)&&late.base===digest(base)&&!late.permissions.length);
  list(scope.rows,1,129);
  const used=new Set();
  const data=scope.rows.map(entry=>{
    fields(entry,['id','region','unit'],['faces']);
    const {id,region,unit}=entry,t=original.times.find(v=>v.id===id);
    check(t&&t.region===region&&unit===t.unit&&!used.has(id));
    used.add(id);
    const current=late.rows[id];
    if(!current){
      // Retain the original 65 calculations, including the host die check.
      const item={id,region,repeats:1};
      if(Object.hasOwn(entry,'faces'))item.faces=entry.faces;
      const api=prior.schedule([item]);
      const q=api.send(api.start(),{verb:'begin',id,request:'measure',revision:0});
      const measure=t.amount??earlier.approved[id].measure;
      return {clock:measure.clock,ticks:q.pending[0].next};
    }
    check(current.kind==='amount'||current.kind==='anchor');
    check(region===current.region&&unit===current.unit);
    if(!current.dice)check(!Object.hasOwn(entry,'faces'));
    if(current.kind==='anchor')return {clock:'anchor'};
    let count=current.value;
    if(current.dice){
      list(entry.faces,current.dice,current.dice);
      check(entry.faces.every(x=>integer(x,1,current.sides)));
      count=entry.faces.reduce((n,v)=>n+v,current.plus);
    }
    const ticks=count*current.scale;
    check(integer(ticks,1,Number.MAX_SAFE_INTEGER));
    return {clock:current.clock,ticks};
  });
  const basis=hash([REVIEW,scope]);
  return (from,to)=>{
    const clock=elapsed(from,to);
    const results=data.map(({clock:unit,ticks})=>{
      // No writer supplies a calendar, month length, or named occurrence.
      return {unit,position:relative(clock,unit,ticks)};
    });
    return A.freeze({basis:hash([basis,from.head,to.head]),results,permissions:[]});
  };
}

// A confirmation from the isolated declaration interpreter is required.
// Only this existing seconds-based interval is eligible. The delay monitor
// keeps the source trigger, exclusions and one-shot limit from that ledger.
function monitor(parts,config,receipt,from){
  config=structuredClone(config);
  const event=review(parts.program,parts.actors).open(config),verify=link(parts);
  const original=event.restore(receipt.text,receipt.head);
  check(verified.has(from)&&from.domain==='second'&&original.clock===0&&
    original.timer?.stage==='waiting'&&!original.pending);
  verify(config,receipt);
  const start=receipt.head;
  const ids=new Set(original.entries.map(v=>v.command.request));
  let request='elapsed';
  for(let i=1;ids.has(request);i++)request='elapsed-'+i;
  return to=>{
    const seconds=elapsed(from,to).second;
    const ticks=Math.min(seconds,original.timer.end);
    let next=original;
    if(ticks)next=event.send(original,{verb:'advance',revision:original.revision,request,ticks});
    check(next.clock===ticks);
    const checked=verify(config,event.checkpoint(next));
    return A.freeze({basis:hash([start,from.head,to.head,checked.basis]),active:checked.active,
      elapsed:checked.elapsed,claims:checked.claims,permissions:[]});
  };
}
module.exports={area,expedition,shared,position,elapsed,comparisons,monitor};
