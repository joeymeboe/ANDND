'use strict';
// PHB 245 and AitFR-AVT 9. The ward and its tests are private. The host supplies
// an approved anchor and a witnessed event, never an arbitrary predicate.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,choice,subject,valid}=require('./host.cjs');
const {completed}=require('../spell-engine/completion.cjs');
const {frame,hash}=require('../spell-world/surfaces.cjs');
const {traits}=require('../spell-engine/conditions.cjs');
const {abilityCheck}=require('../spell-support.cjs');
const W=require('../spell-world/wards.cjs');
function inscription({id,source,cost,matches,inspect}){
  const level=3;
  function spec(row){
    check(row.id===id&&row.level===level&&row.source===source&&row.costCp===cost&&row.consumes===true&&
      equal(row.duration,[['permanent',null,null]])&&equal(row.casting,[[1,'hour']])&&
      equal(row.range,['point','touch',null])&&row.components.join('')==='VSM'&&matches(row));
    return {local:true,component:{verbal:true,somatic:true,material:{id:'incense-and-diamond-dust',minCopper:cost,consume:true}},
      target:{kind:'local'},focus:false,seconds:0};
  }
  function handler(lookup){
    function review(s,q,scene,dc){
      check(q.actor===s.turn.active&&q.id===id&&q.revision===s.revision&&valid(q.decision)&&equal(q.targets,[])&&
        ['point','condition','boost','ready'].every(k=>!Object.hasOwn(q,k))&&(s.context==='field'||(['room','board'].includes(s.context)&&s.encounter?.mode===s.context&&s.encounter.castingRounds===id&&q.provider==='class'&&require('../spell-world/pending.cjs').minuteAllowed(id,q.mode,q.rank,s.context)))&&
        Number.isInteger(q.rank)&&q.rank>=level&&q.rank<=7&&Number.isSafeInteger(dc)&&dc>0);
      const a=choice(lookup(s,q.actor),q.decision),f=frame(s,q,scene,a,5);
      const {anchor,trigger,rule,container,diameter}=a;
      check(equal(a.subjects,[])&&a.touch===true&&
        valid(anchor)&&valid(rule)&&Number.isSafeInteger(diameter)&&diameter>0&&diameter<=10&&
        typeof container==='boolean'&&(!container||a.closable===true)&&
        (container?['open','see','read','approach']:['touch','stand','uncover','approach','manipulate']).includes(trigger));
      const center=f.aim(a.point);
      const {revision,...approval}=a;
      const reference=hash([approval,s.units[q.actor].position,scene.id,dc]);
      const data={...inspect(a,f),trigger,rule,anchor,container,diameter,origin:center,center,observed:[]};
      return {reference,seal:hash([reference,data,s.clock]),data};
    }
    function bind(s,q,scene,components,grant,debit){
      check(grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
      const {reference,seal}=review(s,q,scene,grant.dc);
      return {result:{ids:[],dc:grant.dc,reference,seal}};
    }
    function finish(before,after,scene,result){
      const c=completed(before,after);
      if(!c)return after;
      check(c.id===id&&!after.last.local&&equal(c.targets,[])&&after.sceneStamp===before.sceneStamp);
      const q={...after.last.choice,revision:before.revision};
      const {reference,seal,data}=review({...after,revision:before.revision},q,scene,result.dc);
      check(result.reference===reference&&result.seal===seal);
      const n=structuredClone(after);
      W.install(n,{spell:id,instance:c.instance,place:subject(n,c.actor).place,caster:c.actor,rank:c.rank,
        dc:result.dc,start:n.clock,until:null},data);
      n.last.local={id,instance:c.instance};
      return n;
    }
    return {id,level,kind:'local-effect',spec,bind,finish};
  }
  return {id,level,spec,handler};
}
function investigate(s,e,draw,row,side){
  const k=e.actor,u=subject(s,k);
  check(e.kind==='search'&&e.inspectable===true&&u.place===row.place&&s.turn.active===k&&
    s.turn.actions>0&&traits(s,k).canAct&&Number.isSafeInteger(u.investigation)&&!row[side].includes(k));
  const n=structuredClone(s);
  const test=abilityCheck(n,k,{ability:'int',mod:u.investigation,dc:row.dc,guidance:e.guidance,
    fearInSight:e.fearInSight},draw);
  if(test.passes)n.wards[W.ref(e.instance)][side].push(k);
  n.turn.actions--;n.revision++;
  return {world:n,test};
}
module.exports={inscription,investigate};
