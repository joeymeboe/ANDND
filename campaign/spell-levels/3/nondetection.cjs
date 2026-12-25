'use strict';
// PHB 2014 p. 263. Grant, inventory, action and reactions belong to the
// shared reader. A private scene offer can only narrow those permissions.
const {isDeepStrictEqual:equal}=require('node:util');
const {createHash}=require('node:crypto');
const {completed}=require('../../spell-engine/completion.cjs');
const {inTime}=require('../../spell-engine/conditions.cjs');
const W=require('../../spell-world/targets.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const {check,valid,stamp,subject,choice}=require('../../spell-rulings/host.cjs');

function digest(value){
  const bytes=JSON.stringify(value,(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
    Object.fromEntries(Object.keys(v).sort().map(n=>[n,v[n]])):v);
  return createHash('sha256').update(bytes).digest('hex');
}
// Common boundary for the four reviewed ward decisions. The lookup returns
// current private terms, never a submitted choice or a client-owned object.
function ward({id,range,seconds=0,material,inspect,apply,ability=false},lookup){
  check(typeof lookup==='function');
  const level=3,touch=range===5;
  function spec(row,grant){
    const rank=grant?.rank??level;
    check(row.id===id&&row.level===level&&row.source==='phb'&&
      Number.isSafeInteger(rank)&&rank>=level&&rank<=7&&
      equal(row.casting,[[1,'action']])&&row.components.join('')===(material?'VSM':'VS')&&
      !row.tags.includes('concentration')&&!row.tags.includes('ritual')&&
      equal(row.range,touch?['point','touch',null]:['point','feet',range])&&
      equal(row.duration,[seconds?['timed','hour',seconds/3600]:['instant',null,null]])&&
      (material?.minCopper??0)===(row.costCp??0)&&!!material?.consume===!!row.consumes);
    const component={verbal:true,somatic:true};
    if(material)component.material={...material};
    return {local:true,target:{kind:'local'},component,focus:false,seconds};
  }
  function review(s,q,scene,mod){
    check(s.revision===scene.revision&&s.revision===q.revision&&stamp(s.sceneStamp)&&
      s.turn.active===q.actor&&q.id===id&&Number.isSafeInteger(s.clock)&&s.clock>=0&&
      Number.isSafeInteger(s.clock+seconds)&&valid(q.decision)&&
      ['condition','boost','point','ready'].every(k=>!Object.hasOwn(q,k)));
    const o=choice(lookup(s,q.actor),q.decision),actor=subject(s,q.actor),place=actor.place;
    check(o.actor===q.actor&&o.spell===id&&o.reviewed===true&&o.rank===q.rank&&
      o.revision===s.revision&&o.stamp===s.sceneStamp&&o.place===place&&
      s.places?.[place]?.authorized===true&&equal(o.subjects,q.targets)&&(!touch||o.touch===true));
    const point=['point','place'].includes(o.kind);
    check((point?!!o.point:!o.point)&&q.targets.length===(point?0:1));
    const bound=W.bind(scene,q.actor,{kind:point?'point':o.kind,range,sight:false},q.targets,o.point);
    check(key(bound.positions[0])===key(actor.position));
    const target=q.targets[0],u=point?null:subject(s,target);
    if(u)check((u.kind??'creature')===o.kind&&u.place===place&&key(u.position)===key(bound.positions[1])&&
      !u.dead&&!u.destroyed&&(o.kind!=='object'||o.accessible===true));
    const input={s,q,o,scene,u,target,mod};
    const facts=inspect(input);
    const {revision,...terms}=o;
    const seal=digest([s.clock,scene.id,terms,bound.positions,bound.result,facts,mod]);
    return {input,facts,seal};
  }
  function bind(s,q,scene,components,grant,debit){
    check(grant.id===id&&q.rank===grant.rank&&grant.pool===debit.pool);
    const p=s.casters[q.actor];
    if(ability)check(['int','cha','wis'].includes(grant.stat)&&Number.isSafeInteger(grant.attack)&&
      Number.isSafeInteger(p.proficiency));
    const mod=ability?grant.attack-p.proficiency:null;
    const {seal}=review(s,q,scene,mod);
    return {result:{ids:q.targets.slice(),seal,mod}};
  }
  function finish(before,after,scene,result,draw){
    const c=completed(before,after);
    if(!c)return after;
    check(c.id===id&&!after.last.local&&equal(result.ids,c.targets)&&equal(before.units,after.units)&&
      before.sceneStamp===after.sceneStamp&&before.clock===after.clock);
    const q={...after.last.choice,revision:before.revision};
    const {input,facts,seal}=review(before,q,scene,result.mod);
    check(seal===result.seal);
    const next=structuredClone(after);
    const out=apply(next,input,facts,c,draw)??next;
    check(out.revision===after.revision&&equal(out.casters,after.casters)&&equal(out.turn,after.turn));
    out.last.local={id,instance:c.instance};
    return out;
  }
  return Object.freeze({id,level,kind:'local-effect',spec,bind,finish});
}

const id='nondetection',seconds=28800;
function inspect({u,o,target}){
  if(o.kind==='creature'){
    check(u.willing===true);
    return {target};
  }
  check(['object','place'].includes(o.kind));
  const size=o.kind==='object'?u.extentFeet:o.extentFeet;
  check(Array.isArray(size)&&size.length===3&&[...size].every(n=>Number.isFinite(n)&&n>0&&n<=10));
  if(o.kind==='place')check(valid(o.region));
  return {target:target??'@'+o.place+'/'+o.region,size};
}
function apply(next,{o},facts,c){
  next.effects.push({spell:id,target:facts.target,wardKind:o.kind,caster:c.actor,rank:c.rank,
    instance:c.instance,concentration:false,start:next.clock,until:next.clock+seconds});
}
function handler(lookup){
  return ward({id,range:5,seconds,material:{id:'diamond-dust',minCopper:2500,consume:true},inspect,apply},lookup);
}
// A ward can deny an otherwise permitted observation. It can never grant
// knowledge or make an unseen observer or creature visible.
function permits(s,e){
  check(e.reviewed===true&&e.revision===s.revision&&stamp(e.stamp)&&e.stamp===s.sceneStamp&&
    typeof e.permitted==='boolean'&&['ordinary','divination-target','scrying-sensor'].includes(e.method));
  const region=e.kind==='place';
  if(region)check(valid(e.region)&&s.places?.[e.place]?.authorized===true);
  else check(['creature','object'].includes(e.kind)&&(subject(s,e.subject).kind??'creature')===e.kind);
  const target=region?'@'+e.place+'/'+e.region:e.subject;
  return e.permitted&&(e.method==='ordinary'||!s.effects.some(l=>(l.spell===id||l.spell==='sequester')&&l.target===target&&
    l.wardKind===e.kind&&!l.suppressed&&inTime(s,l)));
}
module.exports=Object.freeze({id,handler,permits,ward});
