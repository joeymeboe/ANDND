'use strict';
// Host only. Never project this state, the approved record or the secret draw.
// Decisions are private, stable through a pending cast and consumed once.
// The only player-readable data is approved text in the observer's own memory.
const {isDeepStrictEqual:equal}=require('node:util');
const {completed}=require('./spell-engine/completion.cjs');
const {check,stamp,valid,sync,subject}=require('./spell-rulings/host.cjs');
const {text,remember}=require('./spell-rulings/knowledge.cjs');
const {series,World,Conditions}=require('./dm-spell-instant.cjs');
const self={kind:'self',range:0};
function review(r){
  check(r?.permitted===true&&valid(r.key));
  return text(r.words);
}
function status(s,actor){
  return Conditions.list(s,actor).some(x=>x.kind==='other-plane-insanity');
}
function previous(s,actor,id){
  return s.oracles?.[actor]?.count?.[id]??0;
}
function handler({id,level=5,minutes=1,components='VS',material,copper,ritual=true,repeat=false,
  limit=0,inspect,resolve}){
  function spec(row){
    const time=minutes?[[minutes,'minute']]:[[1,'action']];
    check(row.id===id&&row.level===level&&equal(row.casting,time)&&
      equal(row.range,['point','self',null])&&row.components.join('')===components&&
      equal(row.duration,[limit?['timed','minute',1]:['instant',null,null]])&&
      row.tags.includes('ritual')===ritual&&!row.tags.includes('concentration')&&
      !!material===components.includes('M')&&row.costCp===copper&&!!row.consumes===!!copper);
    const component={verbal:true,somatic:components.includes('S')};
    if(material)component.material=structuredClone(material);
    return {local:true,target:{...self},component,focus:false,seconds:limit?60:0};
  }
  function measure(s,q,scene){
    const actor=q.actor,a=s.localChoice,u=subject(s,actor);
    const revision=s.pending?.choice.revision??s.interrupt?.choice.revision??s.revision;
    check(a?.reviewed===true&&a.spell===id&&q.id===id&&q.rank===a.rank&&
      a.actor===actor&&a.revision===revision&&a.stamp===s.sceneStamp&&stamp(a.stamp)&&
      a.place===u.place&&valid(a.place)&&s.places?.[a.place]?.authorized===true&&
      stamp(a.token)&&q.decision===a.token&&
      !q.targets.length&&!Object.hasOwn(q,'condition')&&!status(s,actor)&&
      Number.isSafeInteger(s.clock)&&s.clock>=0&&Number.isSafeInteger(s.clock+60));
    World.bind(scene,actor,self,q.targets);
    const prior=previous(s,actor,id);
    check(Number.isSafeInteger(prior)&&prior>=0&&Number.isSafeInteger(prior+1));
    const data=inspect(s,actor,a,prior);
    // Pin the entire ruling, including the witness and reviewed output.
    return {ids:[],reference:structuredClone({approval:a,prior,data})};
  }
  function bind(s,q,scene,components,grant,debit){
    check(q.revision===s.revision&&grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
    return {result:measure(s,q,scene)};
  }
  function finish(before,after,scene,result,draw){
    const c=completed(before,after);
    check(c?.id===id&&!after.last.local&&equal(result,measure(before,after.last.choice,scene)));
    const s=structuredClone(after),{actor,instance}=c,{prior,data}=result.reference;
    const book=(s.oracles??={})[actor]??={count:{},audiences:[],readings:[]};
    const record={id,instance,clock:s.clock,rolls:[]};
    const secret=series(record.rolls,draw);
    if(repeat)book.count[id]=prior+1;
    const miss=repeat&&prior>0&&secret(100)<=Math.min(100,25*prior);
    const open=resolve({s,c,data,miss,secret,draw:series(s.last.rolls,draw),scene});
    if(repeat)book.readings.push(record);
    if(limit&&open)book.audiences.push({spell:id,instance,source:data.source,limit,
      start:s.clock,until:s.clock+60,asked:[],silent:miss});
    s.last.local={id,instance};
    delete s.localChoice;
    return s;
  }
  return Object.freeze({id,level,kind:'local-effect',spec,bind,finish});
}
// Only the host adjudicator can issue an answer, after checking the chosen
// question and source. The client never supplies answer text or truth flags.
function ask(s,e){
  sync(s,e);
  const a=s.oracles?.[e.actor]?.audiences.find(t=>t.instance===e.instance);
  check(a&&e.kind==='ask'&&a.spell===e.spell&&a.source===e.source&&e.reviewed===true&&
    s.clock>=a.start&&s.clock<a.until&&a.asked.length<a.limit&&stamp(e.question)&&
    !a.asked.includes(e.question)&&!status(s,e.actor)&&!s.pending&&!s.interrupt&&
    !Conditions.traits(s,e.actor).incapacitated);
  const deity=e.spell==='commune';
  check(!deity||e.binary===true);
  const out=structuredClone(s),target=out.oracles[e.actor].audiences.find(t=>t.instance===e.instance);
  target.asked.push(e.question);
  if(!a.silent){
    const words=review(e.answer);
    check(e.answer.witness===e.actor&&e.answer.question===e.question);
    if(e.answer.unknown===true)check(words==='Unclear');
    else {
      check(e.answer.accurate===true);
      if(deity?!['Yes','No'].includes(words):/\s/u.test(words))
        check(e.answer.clarification===true&&words.split(/\s+/u).length<=25);
    }
    remember(out,e.actor,words);
  }
  out.revision++;return out;
}
// Apply once inside an authorized rest/repair transaction. No sheet recovery
// or elapsed time is inferred from a date or the existence of a prompt.
function recover(s,e){
  sync(s,e);
  const long=e.kind==='long-rest',book=s.oracles?.[e.actor];
  check(book&&e.completed===true&&e.authorized===true&&e.target===e.actor&&
    Number.isSafeInteger(e.serial)&&e.serial>(book.recovery??0)&&!s.pending&&!s.interrupt);
  if(!long)check(e.kind==='greater-restoration'&&e.consequence==='other-plane-insanity'&&
    e.paid===true&&status(s,e.actor));
  const out=structuredClone(s),b=out.oracles[e.actor],u=out.units[e.actor];
  if(long){b.count={};b.audiences=[]}
  b.recovery=e.serial;
  if(u.conditions)u.conditions=u.conditions.filter(c=>c.kind!=='other-plane-insanity');
  out.revision++;return out;
}
module.exports={handler,ask,recover,review,status,check,valid,remember};
