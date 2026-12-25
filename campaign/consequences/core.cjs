'use strict';
// Trusted offline reducer. Only project() belongs in a viewer packet.
// Use the same consequence compiler and checksum format on both platforms.
const Consequence66=(({canonical,copy,hash})=>{
const digest=value=>hash(canonical(value));
const has=Object.hasOwn;
function check(ok,reason='Invalid consequence data'){
  if(!ok)throw Error(reason);
}
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const identifier=x=>typeof x==='string'&&/^[a-zA-Z0-9_][a-zA-Z0-9_.:-]*$/.test(x)&&
  x!=='prototype'&&!has(Object.prototype,x);
const scalar=x=>typeof x==='string'||typeof x==='boolean'||Number.isSafeInteger(x);
const natural=x=>Number.isSafeInteger(x)&&x>=0;
const list=x=>Array.isArray(x)&&x.length>0;
const reference=(table,id)=>identifier(id)&&has(table,id);

// Reject lossy JSON inputs before cloning, including sparse arrays and getters.
function data(x,depth=0){
  if(x===null||scalar(x)){check(!Object.is(x,-0));return}
  check(depth<64&&typeof x==='object');
  const array=Array.isArray(x),proto=Object.getPrototypeOf(x);
  check(array?proto===Array.prototype:proto===Object.prototype||proto===null);
  const keys=Reflect.ownKeys(x);
  if(array)check(keys.length===x.length+1);
  for(const k of keys){
    if(array&&k==='length')continue;
    check(typeof k==='string'&&k!=='prototype'&&!has(Object.prototype,k));
    if(array)check(String(+k)===k&&natural(+k)&&+k<x.length);
    const d=Object.getOwnPropertyDescriptor(x,k);
    check(d.enumerable&&has(d,'value'));
    data(d.value,depth+1);
  }
}
function shape(x,required=[],optional=[]){
  check(record(x)&&required.every(k=>has(x,k))&&
    Object.keys(x).every(k=>required.includes(k)||optional.includes(k)));
}
function table(x,inspect){
  check(record(x));
  for(const [id,value] of Object.entries(x)){
    check(identifier(id));
    inspect(value,id);
  }
}

function compile(input={}){
  data(input);
  const fields=['facts','actors','relations','events','goals'];
  shape(input,[],fields);
  const def={facts:{},actors:{},relations:{},events:{},goals:{},...copy(input)};
  const {facts,actors,relations,events,goals}=def;
  const pin=digest(def);
  table(facts,v=>check(scalar(v)));
  table(actors,(v,id)=>check(record(v)&&id!=='player'));
  table(relations,v=>check(Number.isSafeInteger(v)));
  table(events,v=>check(record(v)));
  const viewer=id=>id==='player'||reference(actors,id);
  const factValue=(id,v)=>reference(facts,id)&&scalar(v)&&typeof v===typeof facts[id];
  const boundaries=new Set();
  function condition(c,authored=false){
    if(typeof c==='boolean')return;
    check(record(c));
    if(has(c,'knows')){
      shape(c,['knows','fact'],['eq']);
      if(has(c,'eq'))check(factValue(c.fact,c.eq));
      check(viewer(c.knows)&&reference(facts,c.fact));
    }else if(has(c,'fact')){
      shape(c,['fact','eq']);check(factValue(c.fact,c.eq));
    }else if(has(c,'relation')){
      shape(c,['relation','gte']);check(reference(relations,c.relation)&&Number.isSafeInteger(c.gte));
    }else if(has(c,'actor')){
      shape(c,['actor','key','eq']);
      check(reference(actors,c.actor)&&identifier(c.key)&&(scalar(c.eq)||c.eq===null));
    }else if(has(c,'atLeast')){
      shape(c,['atLeast']);check(natural(c.atLeast));
      if(authored)boundaries.add(c.atLeast);
    }else if(has(c,'not')){
      shape(c,['not']);condition(c.not,authored);
    }else{
      const k=has(c,'all')?'all':'any';
      shape(c,[k]);check(list(c[k]));
      for(const child of c[k])condition(child,authored);
    }
  }
  function effects(seq){
    check(Array.isArray(seq));
    for(const e of seq){
      check(record(e));
      if(has(e,'witness')){
        shape(e,['fact','witness']);
        check(reference(facts,e.fact)&&list(e.witness)&&e.witness.every(viewer));
      }else if(has(e,'fact')){
        shape(e,['fact','value']);check(factValue(e.fact,e.value));
      }else if(has(e,'relation')){
        shape(e,['relation','add']);check(reference(relations,e.relation)&&Number.isSafeInteger(e.add));
      }else if(has(e,'actor')){
        shape(e,['actor','patch']);check(reference(actors,e.actor)&&record(e.patch));
      }else{
        shape(e,['event'],['delay']);
        check(reference(events,e.event)&&!events[e.event].auto&&natural(e.delay??0)&&e.delay!==null);
      }
    }
  }
  table(events,e=>{
    shape(e,['effects'],['when','once','auto']);
    if(has(e,'once'))check(typeof e.once==='boolean');
    if(has(e,'auto'))check(typeof e.auto==='boolean');
    if(e.auto)check(has(e,'when')&&e.once!==false);
    if(has(e,'when'))condition(e.when,true);
    effects(e.effects);
  });
  table(goals,g=>{
    shape(g,['routes'],['reward']);check(list(g.routes));
    for(const route of g.routes){
      shape(route,['when'],['lost']);condition(route.when,true);
      if(has(route,'lost'))condition(route.lost,true);
    }
    if(has(g,'reward'))effects(g.reward);
  });
  const auto=Object.keys(events).filter(id=>events[id].auto).sort();
  const goalIDs=Object.keys(goals).sort();
  const thresholds=[...boundaries].sort((a,b)=>a-b);
  function matches(s,c){
    if(typeof c==='boolean')return c;
    if(has(c,'knows'))return has(s.knowledge[c.knows],c.fact)&&
      (!has(c,'eq')||s.knowledge[c.knows][c.fact]===c.eq);
    if(has(c,'fact'))return s.facts[c.fact]===c.eq;
    if(has(c,'relation'))return s.relations[c.relation]>=c.gte;
    if(has(c,'actor'))return s.actors[c.actor][c.key]===c.eq;
    if(has(c,'atLeast'))return s.time>=c.atLeast;
    if(has(c,'not'))return !matches(s,c.not);
    if(has(c,'all'))return c.all.every(child=>matches(s,child));
    return c.any.some(child=>matches(s,child));
  }
  function progress(s,id){
    if(has(s.completed,id))return 'completed';
    const available=goals[id].routes.filter(r=>!matches(s,r.lost??false));
    if(available.some(r=>matches(s,r.when)))return 'ready';
    return available.length?'open':'blocked';
  }

  // Effects within one batch are ordered. Events execute only after that
  // batch, so no trigger can see an intermediate state of an actor patch.
  function transact(s,seconds,seq){
    const end=s.time+seconds;
    check(natural(end));
    let budget=4096;
    function write(batch){
      for(const e of batch){
        if(has(e,'witness')){
          for(const id of e.witness)s.knowledge[id][e.fact]=s.facts[e.fact];
        }else if(has(e,'fact'))s.facts[e.fact]=e.value;
        else if(has(e,'relation')){
          const n=s.relations[e.relation]+e.add;
          check(Number.isSafeInteger(n));s.relations[e.relation]=n;
        }else if(has(e,'actor'))Object.assign(s.actors[e.actor],copy(e.patch));
        else{
          const due=s.time+(e.delay??0);
          check(natural(due)&&s.queue.length<4096);
          const later=s.queue.findIndex(row=>row.due>due);
          s.queue.splice(later<0?s.queue.length:later,0,{due,event:e.event});
        }
      }
    }
    function settle(){
      while(true){
        check(--budget>=0,'Consequence chain limit');
        if(s.queue[0]?.due===s.time){
          const {event:id}=s.queue.shift(),e=events[id];
          if((!e.once||!has(s.fired,id))&&matches(s,e.when??true)){
            if(e.once)s.fired[id]=s.time;
            write(e.effects);
          }
          continue;
        }
        const trigger=auto.find(id=>!has(s.fired,id)&&matches(s,events[id].when));
        if(trigger){
          s.fired[trigger]=s.time;
          write(events[trigger].effects);continue;
        }
        const goal=goalIDs.find(id=>progress(s,id)==='ready');
        if(!goal)return;
        s.completed[goal]=s.time;
        write(goals[goal].reward??[]);
      }
    }
    for(const boundary of [...thresholds,end]){
      if(boundary<=s.time||boundary>end)continue;
      while(s.queue.length&&s.queue[0].due<boundary){
        s.time=s.queue[0].due;settle();
      }
      s.time=boundary;settle();
    }
    write(seq);settle();
    s.checksum=checksum(s);
    return s;
  }
  function checksum({checksum,...rest}){return digest(rest)}
  function create(time=0){
    check(natural(time)&&!Object.is(time,-0));
    const knowledge=Object.fromEntries(['player',...Object.keys(actors)].map(id=>[id,{}]));
    return transact({version:1,pin,time,facts:copy(facts),actors:copy(actors),relations:copy(relations),
      knowledge,queue:[],completed:{},fired:{},receipts:{}},0,[]);
  }
  function validate(s){
    data(s);
    shape(s,['version','pin','time','facts','actors','relations','knowledge','queue','completed','fired','receipts','checksum']);
    check(s.version===1&&s.pin===pin&&natural(s.time)&&s.checksum===checksum(s),'Invalid consequence save');
    for(const k of ['actors','facts','relations'])shape(s[k],Object.keys(def[k]));
    table(s.actors,v=>check(record(v)));
    table(s.facts,(v,id)=>check(factValue(id,v)));
    table(s.relations,v=>check(Number.isSafeInteger(v)));
    shape(s.knowledge,['player',...Object.keys(actors)]);
    table(s.knowledge,row=>table(row,(v,id)=>check(factValue(id,v))));
    table(s.completed,(v,id)=>check(reference(goals,id)&&natural(v)&&v<=s.time));
    table(s.fired,(v,id)=>check(reference(events,id)&&(events[id].auto||events[id].once)&&natural(v)&&v<=s.time));
    table(s.receipts,v=>check(typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)));
    check(Array.isArray(s.queue)&&s.queue.length<=4096);
    let previous=s.time;
    for(const row of s.queue){
      shape(row,['event','due']);
      check(reference(events,row.event)&&!events[row.event].auto&&natural(row.due)&&row.due>s.time&&row.due>=previous);
      previous=row.due;
    }
    check(!auto.some(id=>!has(s.fired,id)&&matches(s,events[id].when)));
    check(!goalIDs.some(id=>progress(s,id)==='ready'));
    return true;
  }
  function restore(s){validate(s);return copy(s)}
  function checkCondition(c){data(c);condition(c);return true}
  function checkEffects(seq){data(seq);effects(seq);return true}
  function test(s,c){validate(s);checkCondition(c);return matches(s,c)}
  function project(s,id='player'){validate(s);check(viewer(id));return {time:s.time,facts:copy(s.knowledge[id])}}
  function objectives(s){validate(s);return Object.fromEntries(goalIDs.map(id=>[id,progress(s,id)]))}
  function apply(state,command){
    data(command);
    shape(command,['id'],['seconds','effects','when']);
    const {id,seconds=0,effects:seq=[],when=true}=command;
    check(identifier(id)&&natural(seconds));effects(seq);condition(when);
    const s=restore(state),receipt=digest({seconds,effects:seq,when});
    if(has(s.receipts,id)){
      check(s.receipts[id]===receipt,'Conflicting consequence retry');
      return s;
    }
    check(matches(s,when),'Consequence unavailable');
    s.receipts[id]=receipt;
    return transact(s,seconds,seq);
  }
  // The signed command journal deduplicates ordinary elapsed time. Avoid
  // an additional receipt per footstep in the campaign facts.
  function elapse(state,seconds){
    check(natural(seconds));
    return transact(restore(state),seconds,[]);
  }
  return Object.freeze({create,restore,validate,apply,elapse,test,project,objectives,checkCondition,checkEffects});
}
return Object.freeze({compile});
})(typeof module==='undefined'?Area:{
  ...require('../../game/area.js'),
  hash:text=>require('node:crypto').createHash('sha256').update(text).digest('hex')
});
if(typeof module!=='undefined')module.exports=Consequence66;
