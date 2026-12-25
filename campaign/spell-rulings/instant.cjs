'use strict';
// Trusted instant world outcomes. No independent action, component debit or
// random draw during preview. A new offer must attest the same facts on pass.
const {createHash}=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const {check,choice,stamp,subject,valid}=require('./host.cjs');
const {completed}=require('../spell-engine/completion.cjs');
const {bind}=require('../spell-world/targets.cjs');
const {key}=require('../spell-world/geometry.cjs');
function visible(s,q,scene,range){
  const pick=bind(scene,q.actor,{kind:'creature',range,sight:true},q.targets);
  check(q.targets.length===1);
  const id=q.targets[0],u=subject(s,id);
  check(u.kind!=='object'&&!u.dead&&Number.isSafeInteger(u.hp)&&Number.isSafeInteger(u.maxHp)&&
    u.maxHp>=1&&u.hp>=0&&u.hp<=u.maxHp&&key(pick.positions[0])===key(s.units[q.actor].position)&&
    key(pick.positions[1])===key(u.position));
  return id;
}
function instant({id,level,components,range,shape='point',material,save=false,inspect,apply},lookup){
  check(typeof lookup==='function');
  function spec(row){
    check(row.id===id&&row.level===level&&equal(row.casting,[[1,'action']])&&
      equal(row.range,[shape,'feet',range])&&row.duration[0][0]==='instant'&&
      !row.tags.includes('concentration')&&row.components.join('')===components&&
      components.includes('M')===!!material&&!row.costCp&&!row.consumes);
    return {local:true,target:{kind:'local'},component:{verbal:components.includes('V'),
      somatic:components.includes('S'),...(material?{material:{...material}}:{})},focus:false,seconds:0};
  }
  function verify(s,q,scene,dc,components){
    const place=subject(s,q.actor).place;
    check(q.id===id&&Number.isSafeInteger(q.rank)&&q.rank>=level&&q.rank<=7&&
      s.turn.active===q.actor&&q.revision===s.revision&&scene.revision===s.revision&&scene.id===place&&
      stamp(s.sceneStamp)&&Number.isSafeInteger(s.clock)&&s.clock>=0&&valid(q.decision)&&
      !q.ready&&!Object.hasOwn(q,'point')&&!Object.hasOwn(q,'condition')&&(!save||Number.isSafeInteger(dc)));
    const {revision,...a}=choice(lookup(s,q.actor),q.decision);
    check(a.actor===q.actor&&revision===s.revision&&a.stamp===s.sceneStamp&&a.reviewed===true&&
      a.spell===id&&a.rank===q.rank&&a.place===place&&s.places?.[place]?.authorized===true&&
      equal(a.subjects,q.targets)&&q.targets.every(k=>subject(s,k).place===place));
    const plan=inspect(s,q,scene,a,components);
    const seal=createHash('sha256').update(JSON.stringify([a,q.decision,dc,s.clock,s.units,scene.id,plan])).digest('hex');
    return {plan,seal};
  }
  function quote(s,q,scene,components,grant,debit){
    check(grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
    const dc=save?grant.dc:null;
    const {seal}=verify(s,q,scene,dc,components);
    return {result:{ids:q.targets.slice(),dc,seal,...(material?.alternatives?{items:components.items}:{})}};
  }
  function finish(before,after,scene,result,draw){
    const c=completed(before,after);
    if(!c)return after;
    check(c.id===id&&!after.last.local&&equal(c.targets,result.ids)&&equal(before.units,after.units)&&
      before.clock===after.clock&&before.sceneStamp===after.sceneStamp);
    const {plan,seal}=verify(before,{...after.last.choice,revision:before.revision},scene,result.dc,{items:result.items});
    check(seal===result.seal);
    const rolls=after.last.rolls.slice();
    function die(sides){
      const value=draw(sides,rolls.length);
      check(Number.isSafeInteger(value)&&value>0&&value<=sides);
      rolls.push({sides,value});return value;
    }
    const next=structuredClone(after);
    const report=apply(next,c,plan,result.dc,die,{...scene,revision:next.revision});
    check(equal(next.casters,after.casters)&&next.revision===after.revision);
    next.last.rolls=rolls;next.last.local={id,instance:c.instance,report};
    return next;
  }
  return Object.freeze({id,level,kind:'local-effect',spec,bind:quote,finish});
}
module.exports={instant,visible};
