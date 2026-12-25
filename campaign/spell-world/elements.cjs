'use strict';
// One owner for time, target geometry, concurrent effects and dismissal.
// Element-specific material changes remain in the individual handlers.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,stamp,sync,valid,choice,subject}=require('../spell-rulings/host.cjs');
const {completed}=require('../spell-engine/completion.cjs');
const {traits,inTime}=require('../spell-engine/conditions.cjs');
const {effect}=require('../spell-rulings/routes.cjs');
const {measured}=require('./relocation.cjs');
const World=require('./targets.cjs');
function define({id,range,cap,inspect,apply}){
  const level=0,target={kind:'point',range,sight:true};
  function spec(row){
    check(row.id===id&&row.source==='xge'&&row.level===0&&row.components.join('')==='S'&&
      equal(row.casting,[[1,'action']])&&equal(row.range,['point','feet',range])&&
      equal(row.duration,[['instant',null,null],['timed','hour',1]])&&!row.tags.includes('concentration'));
    return {local:true,target:{...target},component:{verbal:false,somatic:true},focus:false,seconds:0};
  }
  function active(s,place,token){
    return s.effects.filter(t=>t.spell===id&&t.element?.place===place&&
      (token===undefined||t.element.token===token)&&!t.suppressed&&inTime(s,t));
  }
  function handler(lookup){
    function review(s,q,scene){
      const k=q.actor,u=subject(s,k),o=choice(lookup(s,k),q.decision);
      check(q.id===id&&q.rank===0&&q.mode==='cantrip'&&s.turn.active===k&&q.targets.length===0&&
        o.spell===id&&o.actor===k&&o.rank===0&&o.reviewed===true&&o.revision===s.revision&&
        o.place===u.place&&stamp(o.stamp)&&o.stamp===s.sceneStamp&&valid(o.token)&&equal(o.subjects,[])&&
        scene.id===u.place&&scene.revision===s.revision&&Number.isSafeInteger(s.clock)&&
        s.clock>=0&&Number.isSafeInteger(s.clock+3600)&&!s.travelPending&&!q.condition&&!q.ready&&
        !s.pendingContacts&&!s.pendingFall&&!s.spellPath&&!s.focusSave&&!s.review);
      World.bind(scene,k,target,[],q.point);
      const position=measured(s,u.place,q.point),data=inspect(s,q,scene,o);
      check(typeof data.timed==='boolean');
      // Suppressing a change does not free a slot or reset its lifetime.
      if(data.timed)check(s.effects.filter(t=>t.spell===id&&t.caster===k&&inTime(s,t)).length<cap);
      const {revision,...reference}=o;
      return structuredClone({ids:[],data,reference,start:s.clock,from:u.position,position});
    }
    function bind(s,q,scene,components,grant,debit){
      check(q.revision===s.revision&&grant.id===id&&grant.rank===0&&grant.pool===debit.pool);
      return {result:review(s,q,scene)};
    }
    function finish(before,after,scene,result){
      const c=completed(before,after);
      check(c?.id===id&&!after.last.local&&before.clock===after.clock&&
        equal(result,review(before,after.last.choice,scene)));
      const out=structuredClone(after),{data,reference,position}=structuredClone(result);
      const link=data.timed?effect(out,c,c.actor,3600,{element:{place:reference.place,
        token:reference.token,position}}):null;
      apply(out,c,data,link);
      out.last.local={id,instance:c.instance};
      return out;
    }
    return Object.freeze({id,level,kind:'local-effect',spec,bind,finish});
  }
  function dismiss(s,e){
    sync(s,e);
    check(e.reviewed===true&&Number.isSafeInteger(e.instance)&&s.turn.active===e.actor&&
      Number.isSafeInteger(s.turn.actions)&&s.turn.actions>0&&traits(s,e.actor).canAct&&
      !s.pending&&!s.interrupt&&!s.review&&!s.pendingFall&&!s.pendingContacts&&!s.turn.prompt&&
      !s.travelPending&&!s.focusSave&&!s.spellPath);
    const out=structuredClone(s);
    out.effects=out.effects.filter(t=>!(t.spell===id&&t.caster===e.actor&&t.instance===e.instance&&inTime(s,t)));
    check(out.effects.length===s.effects.length-1);
    out.turn.actions--;out.revision++;return out;
  }
  return Object.freeze({id,level,handler,spec,active,dismiss});
}
module.exports={define};

