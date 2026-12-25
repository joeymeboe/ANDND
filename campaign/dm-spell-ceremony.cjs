'use strict';
// A private appointment is the only authority for new NPCs and physical changes.
// Recalculate eligibility at completion. Never take the appointment from q.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,valid,subject,stamp}=require('./spell-rulings/host.cjs');
const {series,World,Conditions}=require('./dm-spell-instant.cjs');
const {completed}=require('./spell-engine/completion.cjs');
function ceremony({id,level,casting,range,target,duration,seconds=0,focus=false,focusFor,
  material,copper,consume=false,components='VSM',inspect,apply}){
  function concentration(grant){
    if(!focusFor||!grant)return focus;
    const use=focusFor(grant);
    check(typeof use==='boolean'&&focus===true&&id==='magic-weapon');
    return use;
  }
  function spec(row,grant){
    check(row.id===id&&row.level===level&&equal(row.casting,[casting])&&equal(row.range,range)&&
      equal(row.duration,[duration??['instant',null,null]])&&row.tags.includes('concentration')===focus&&
      row.components.join('')===components&&row.costCp===copper&&!!row.consumes===consume&&
      !!material===components.includes('M'));
    const component={verbal:components.includes('V'),somatic:components.includes('S')};
    if(material)component.material=typeof material==='string'?{id:material,...copper?{minCopper:copper,consume}:{}}:
      structuredClone(material);
    return {local:true,target:structuredClone(target),focus:concentration(grant),seconds,component};
  }
  function review(s,q,scene){
    const o=s.localChoice,u=subject(s,q.actor);
    const revision=s.pending?.choice.revision??s.interrupt?.choice.revision??s.revision;
    check(o?.revision===revision&&o.reviewed===true&&o.spell===id&&q.id===id&&o.actor===q.actor&&
      stamp(o.stamp)&&o.stamp===s.sceneStamp&&o.rank===q.rank&&stamp(o.token)&&o.token===q.decision&&
      valid(o.place)&&o.place===u.place&&s.places?.[u.place]?.authorized===true&&
      q.rank>=level&&q.rank<=7&&!Object.hasOwn(q,'condition')&&
      Number.isSafeInteger(s.clock)&&Number.isSafeInteger(s.clock+seconds)&&s.clock>=0);
    const frame=World.bind(scene,q.actor,target,q.targets,q.point);
    const data=inspect(s,q,o,scene,frame);
    const result={ids:q.targets.slice(),reference:structuredClone(o),data:structuredClone(data)};
    if(focusFor){
      const grants=s.casters[q.actor].grants.filter(g=>g.provider===q.provider&&g.mode===q.mode&&
        g.id===id&&g.rank===q.rank);
      check(grants.length===1);
      if(!concentration(grants[0]))result.spellsmith=true;
    }
    return result;
  }
  function bind(s,q,scene,plan,grant,debit){
    check(s.revision===q.revision&&grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
    return {result:review(s,q,scene)};
  }
  function finish(before,after,scene,result,draw){
    const c=completed(before,after);
    check(c?.id===id&&!after.last.local&&equal(result,review(before,after.last.choice,scene)));
    const concentrating=focus&&!result.spellsmith;
    if(concentrating)check(!after.effects.some(t=>t.caster===c.actor&&t.concentration&&Conditions.inTime(after,t)));
    const out=structuredClone(after);
    if(focusFor)apply(out,c,result.data,series(out.last.rolls,draw),scene,concentrating);
    else apply(out,c,result.data,series(out.last.rolls,draw),scene);
    delete out.localChoice;
    out.last.local={id,instance:c.instance};
    return out;
  }
  return {id,level,kind:'local-effect',spec,bind,finish};
}
module.exports={ceremony,check,valid,subject,Conditions};
