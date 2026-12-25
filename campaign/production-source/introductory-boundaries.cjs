'use strict';
// The trusted writer issues one location receipt per accepted external act.
// Receipts do not move anybody or register a physical destination.
const {Area:A}=require('../game-runtime.cjs');
const {check,fields,key,integer,journal,digest}=require('../rules-expansion/record.cjs');

function boundaries(d,review,raw,expected){
  check(digest(raw)===expected);
  const data=A.parse(raw);
  check(data.format===1&&data.authority==='disposable-review-only'&&data.source===review.revision&&data.map===d.area);
  const same=(a,b)=>A.canonical(a)===A.canonical(b);
  const edges=Object.values(review.deferred);
  for(const item of [data.passage,data.encounter]){
    check(edges.filter(x=>same(x,item.edge)).length===1&&item.edge.twoWay&&item.edge.distanceFt===null);
    check(d.actions.some(x=>x.id===item.procedure&&x.method==='remote'));
  }
  const passage=data.passage,encounter=data.encounter;
  check(passage.procedure===d.rules.underneath&&encounter.procedure===d.rules.encounter);
  check(passage.edge.start!==encounter.edge.start&&integer(encounter.range,1,100));
  const owned=new Map();
  const units=[];
  for(const group of data.groups){
    const o=d.objects.find(x=>x.id===group.object);
    check(o&&o.kind==='collection'&&!owned.has(o.id));
    check(group.members.length===(o.units??1)&&group.members.length===new Set(group.members).size);
    check(group.scope===(o.units?'source-quantity':'whole-group'));
    check(group.value===null||integer(group.value,0,999999));
    owned.set(o.id,o.place);
    group.members.forEach((label,index)=>{
      check(key(label));
      const unit=A.hash(A.canonical([expected,o.id,label]));
      units.push({id:o.id,index,unit,owner:o.place,scope:group.scope,value:group.value,change:null});
    });
  }
  check(owned.size===d.objects.filter(o=>o.kind==='collection').length);
  const basis=A.hash(A.canonical([expected,review.revision,d.area]));
  // Host-side installation only. A player cannot submit their own side,
  // position, injury, identity or sequence number as an observation.
  function external(play,observations,pin){
    check(key(play)&&A.hash(A.canonical([basis,play,observations]))===pin);
    const ledger=A.freeze(structuredClone(observations));
    const byRequest=new Map();
    for(const frame of ledger){
      fields(frame,['play','request','actor','endpoint','revision','kind','value']);
      check(frame.play===play&&key(frame.request)&&!byRequest.has(frame.request));
      check(['hero','ally'].includes(frame.actor)&&integer(frame.revision,0,511));
      check([passage.edge.start,passage.edge.end,encounter.edge.end].includes(frame.endpoint));
      check(['inspect','unbolt','push','return','approach','damage'].includes(frame.kind));
      if(frame.kind==='damage')check(integer(frame.value,1,1000000));
      else if(frame.kind==='approach')check(integer(frame.value,0,1000000));
      else check(frame.value===null);
      byRequest.set(frame.request,frame);
    }
    function apply(s,cmd){
      fields(cmd,['request','revision','actor','kind']);
      const e=byRequest.get(cmd.request);
      check(e&&e.actor===cmd.actor&&e.revision===cmd.revision&&e.kind===cmd.kind);
      const lower=e.endpoint===passage.edge.start;
      if(e.endpoint===encounter.edge.end){
        check(!s.activated&&['approach','damage'].includes(e.kind));
        s.activated=e.kind==='damage'||e.value<=encounter.range;
        return {required:s.activated,committed:false};
      }
      if(e.kind==='inspect'){
        check(lower&&!s.open&&!s.known.includes(e.actor));
        s.known.push(e.actor);
      }else if(e.kind==='unbolt'){
        check(lower&&s.known.includes(e.actor)&&s.bolted);
        s.bolted=false;
      }else if(e.kind==='push'){
        check(lower&&!s.bolted&&s.known.includes(e.actor)&&!s.open);
        s.open=true;
      }else{
        check(e.kind==='return'&&s.open&&s.known.includes(e.actor));
        return {eligible:true,committed:false};
      }
      return {open:s.open,committed:false};
    }
    return journal([basis,play,pin],()=>({known:[],bolted:true,open:false,activated:false}),apply);
  }
  return Object.freeze({basis,external,range:encounter.range,units:A.freeze(units)});
}
module.exports={boundaries};
