// Host selections for third-level timed effects. The private seal includes
// geometry, role, reviewed choices and effective rank. Recheck it on pass.
'use strict';
const {createHash}=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const {check,choice,stamp,valid,subject}=require('./host.cjs');
const {die}=require('./influence.cjs');
const {completed}=require('../spell-engine/completion.cjs');
const {inTime}=require('../spell-engine/conditions.cjs');
const W=require('../spell-world/targets.cjs');
const {key}=require('../spell-world/geometry.cjs');
const handlers=new Map([
  ['haste',()=>require('../spell-levels/3/haste.cjs')],
  ['slow',()=>require('../spell-levels/3/slow.cjs')],
  ['bestow-curse',()=>require('../spell-levels/3/bestow-curse.cjs')],
  ['blink',()=>require('../spell-levels/3/blink.cjs')],
  ['gaseous-form',()=>require('../spell-levels/3/gaseous-form.cjs')]
]);
function handler(id,lookup){
  check(handlers.has(id)&&typeof lookup==='function');
  const level=3,h=handlers.get(id)(),single=id!=='slow'&&id!=='blink';
  function spec(row,grant){
    check(row.id===id&&row.level===3&&equal(row.range,h.range)&&equal(row.casting,[[1,'action']])&&
      equal(row.duration,[id==='gaseous-form'?['timed','hour',1]:['timed','minute',1]])&&
      row.tags.includes('concentration')===(id!=='blink')&&row.components.join('')===h.components&&
      equal(row.saves,h.wis?['wisdom']:undefined)&&!row.costCp&&!row.consumes);
    const component={verbal:true,somatic:true};
    if(h.material)component.material={id:h.material};
    return {local:true,component,target:{kind:'local'},...h.duration(grant?.rank??3)};
  }
  function inspect(s,q,scene,dc){
    const place=subject(s,q.actor).place;
    check(q.id===id&&q.actor===s.turn.active&&q.revision===s.revision&&s.revision===scene.revision&&
      s.places?.[place]?.authorized===true&&scene.id===place&&stamp(s.sceneStamp)&&valid(q.decision)&&
      !q.ready&&!Object.hasOwn(q,'point')&&!Object.hasOwn(q,'condition')&&
      Number.isSafeInteger(q.rank)&&q.rank>=3&&q.rank<=7&&(!h.wis||Number.isSafeInteger(dc)&&dc>0));
    const a=choice(lookup(s,q.actor),q.decision);
    check(a.stamp===s.sceneStamp&&a.revision===s.revision&&a.place===place&&a.reviewed===true&&
      a.spell===id&&a.actor===q.actor&&a.rank===q.rank&&equal(a.subjects,q.targets));
    let pick,ids=q.targets;
    if(single){
      const touch=h.range[1]==='touch';
      if(touch)check(a.touch===true);
      pick=W.bind(scene,q.actor,{kind:'creature',range:touch?5:h.range[2],sight:!touch},ids);
    }else if(id==='blink'){
      pick=W.bind(scene,q.actor,{kind:'self',range:0},ids);
      ids=[q.actor];
    }else{
      check(ids.length>=1&&ids.length<=6&&new Set(ids).size===ids.length);
      pick=W.bind(scene,q.actor,{kind:'point',range:120,sight:false,area:{shape:'cube',size:40}},[],a.point);
      check(ids.every(k=>pick.result.ids.includes(k)&&scene.known(q.actor,k)===true));
    }
    check(key(pick.positions[0])===key(s.units[q.actor].position));
    const {focus,seconds}=h.duration(q.rank);
    check(Number.isSafeInteger(s.clock+seconds));
    const facts=ids.map(k=>{
      const t=subject(s,k);
      check(!t.dead&&t.kind!=='object'&&Number.isSafeInteger(t.hp)&&t.hp>=0&&
        t.place===place&&key(t.position)===key(pick.positions[1+pick.result.ids.indexOf(k)])&&
        (!h.wis||Number.isSafeInteger(t.saves?.wis)));
      check(!s.effects.some(r=>r.spell===id&&r.target===k&&inTime(s,r)&&
        !(focus&&r.concentration&&r.caster===q.actor)));
      return h.inspect(s,k,a);
    });
    const {revision:ignore,...terms}=a,{revision:skip,...binding}=pick;
    const seal=createHash('sha256').update(JSON.stringify([q.decision,terms,dc,s.clock,s.turnNo,
      s.units,binding,facts])).digest('hex');
    return {ids,facts,seal};
  }
  function bind(s,q,scene,components,grant,debit){
    check(grant.id===id&&grant.rank===q.rank&&debit.pool===grant.pool);
    const dc=h.wis?grant.dc:null,{seal}=inspect(s,q,scene,dc);
    return {result:{ids:q.targets.slice(),dc,seal}};
  }
  function finish(before,after,scene,result,draw){
    const c=completed(before,after);
    check(c?.id===id&&equal(result.ids,c.targets)&&!after.last.local&&equal(before.units,after.units)&&
      before.sceneStamp===after.sceneStamp&&before.clock===after.clock);
    const {ids,facts,seal}=inspect(before,{...after.last.choice,revision:before.revision},scene,result.dc);
    check(result.seal===seal);
    const {focus,seconds}=h.duration(c.rank);
    const out=structuredClone(after),roll=die(draw,out.last.rolls);
    out.last.events=ids.map((target,i)=>h.apply(out,{spell:id,target,instance:c.instance,rank:c.rank,
      caster:c.actor,start:out.clock,until:out.clock+seconds,concentration:focus,...h.wis?{dc:result.dc}:{}},facts[i],roll));
    out.last.local={id,instance:c.instance};
    return out;
  }
  return Object.freeze({id,level,kind:'local-effect',spec,bind,finish});
}
module.exports={handler};
