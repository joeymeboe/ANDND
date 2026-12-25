// Private world reducer. Paid casts transform existing authorized bodies
// in place. A control deadline is distinct from the body's lifetime.
'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const {createHash}=require('node:crypto');
const {check,choice,stamp,valid,sync,subject}=require('./host.cjs');
const {completed}=require('../spell-engine/completion.cjs');
const {effect}=require('./routes.cjs');
const {bind}=require('../spell-world/targets.cjs');
const {land}=require('../spell-world/space.cjs');
const {key,distance,graph}=require('../spell-world/geometry.cjs');
const Path=require('../spell-world/path.cjs');
const Conditions=require('../spell-engine/conditions.cjs');
const Components=require('../../game/spell-components.js');
const n=Number.isSafeInteger;
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const tiny='tiny-servant',day=86400;
// MM 2014 pp. 148, 272 and 316. Only the measured body and the defenses
// consumed here are projected. Full action resolution belongs to combat.
const sizes={skeleton:[272,13,13,30,2,2],zombie:[316,22,8,20,-2,3],ghoul:[148,22,12,30,2,0]};
function undead(form){
  const [page,hp,ac,speed,initiative,conSave]=sizes[form];
  return {form,pin:'mm.'+page,type:'undead',hp,ac,speed,initiative,conSave,
    conditionImmunities:form==='zombie'?['poisoned']:['exhaustion','poisoned',...(form==='ghoul'?['charmed']:[])],
    immune:['poison'],vulnerable:form==='skeleton'?['bludgeoning']:[]};
}
function active(s,k,record){
  const body=subject(s,k);
  return body.owner===record.actor&&body.form===record.form&&body.origin===record.origin&&
    !body.dead&&body.hp>0&&s.clock<record.until&&(record.spell!==tiny||s.effects.some(x=>
      x.spell===tiny&&x.target===k&&x.caster===record.actor&&x.instance===record.instance&&
      !x.suppressed&&Conditions.inTime(s,x)));
}
function capacity(d,rank,mode){
  check(n(rank)&&rank>=d.level&&rank<=7&&(mode==='animate'||!d.tiny&&mode==='reassert'));
  return d.capacity(rank,mode==='reassert');
}
function inspect(d,lookup,s,q,scene){
  check(q.id===d.id&&q.mode==='slot'&&s.turn.active===q.actor&&q.revision===s.revision&&
    stamp(s.sceneStamp)&&scene.revision===s.revision&&(s.context==='field'||
      s.encounter?.castingRounds===q.id&&s.encounter.actor===q.actor&&s.encounter.mode===s.context&&
      s.encounter.stamp===s.sceneStamp&&s.encounter.revision===s.revision&&q.provider==='class'&&
      require('../spell-world/pending.cjs').minuteAllowed(q.id,q.mode,q.rank,s.context)&&
      q.targets.length===1&&Object.hasOwn(s.encounter.staticProps??{},q.targets[0]))&&
    ['condition','ready','boost','point'].every(k=>!Object.hasOwn(q,k))&&
    n(s.clock)&&s.clock>=0&&n(s.clock+day+60));
  const o=choice(lookup(s,q.actor),q.decision),u=subject(s,q.actor),place=u.place,site=choice(s.places,place);
  check(o.reviewed===true&&o.spell===q.id&&o.actor===q.actor&&o.stamp===s.sceneStamp&&
    o.place===place&&site.authorized===true&&o.rank===q.rank&&o.revision===s.revision&&equal(o.subjects,q.targets));
  if(s.context!=='field')check(o.mode==='animate');
  const again=o.mode==='reassert',max=capacity(d,q.rank,o.mode);
  const b=bind(scene,q.actor,{kind:again?'creature':'object',range:d.tiny?5:10,sight:false,max},q.targets);
  check(key(b.positions[0])===key(u.position));
  let supplies=null;
  if(d.night){
    const span=choice(site.nights,o.night);
    check(span.reviewed===true&&n(span.start)&&n(span.end)&&span.start<=s.clock&&s.clock<span.end);
    const items=Components.plan(s.casters[q.actor],{verbal:true,somatic:true,material:d.recipe(q.targets.length)});
    check(items.method==='bundle'&&!items.consume);
    supplies={span,items:items.items};
  }
  const rows=q.targets.map((k,i)=>{
    const v=subject(s,k),at=v.position;
    check(v.place===place&&key(b.positions[i+1])===key(at)&&(v.width??1)===1&&
      !Object.hasOwn(s.casters,k)&&!v.summon&&valid(v.origin));
    if(again){
      const r=choice(s.raised,k);
      check(active(s,k,r)&&r.spell===d.id&&r.actor===q.actor&&Object.values(d.bodies).includes(r.form)&&
        v.type==='undead'&&v.kind==='creature');
      return {k,at,origin:r.origin,instance:r.instance,until:r.until,form:r.form};
    }
    check(!Object.hasOwn(s.raised??{},k)&&v.kind==='object'&&v.authorized===true&&
      !v.carriedBy&&!v.wornBy&&!v.destroyed&&!v.attached);
    if(d.tiny){
      check(v.size==='tiny'&&v.magical===false&&v.attached===false&&o.touch?.includes(k));
      return {k,origin:v.origin,at,form:tiny};
    }
    check(['small','medium'].includes(v.size)&&v.humanoid===true&&Object.hasOwn(d.bodies,v.remains));
    return {k,origin:v.origin,at,form:d.bodies[v.remains]};
  });
  check(new Set(rows.map(x=>x.origin)).size===rows.length);
  if(!again){
    check(!rows.some(x=>Object.values(s.raised??{}).some(y=>x.origin===y.origin)));
    const arrivals=rows.map(({k,at})=>({id:k,position:at}));
    check(land(s,s.revision,place,arrivals).arrived);
  }
  // Only the reader supplies the edition's measured profile. A party
  // choice or restored save cannot inject a different stat block.
  const sheet=d.tiny?d.profile():null;
  const {revision,...proof}=o;
  const reference=digest([scene.id,proof,u.position,rows,supplies,sheet]);
  return {rows,again,place,sheet,reference,seal:digest([reference,s.clock])};
}
function apply(next,c,d,plan){
  const {rows,again,place,sheet}=plan,until=next.clock+(d.tiny?28800:day);
  for(const {k,origin,at,form} of rows){
    if(again){
      const r=next.raised[k];
      r.until=until;r.instance=c.instance;
      continue;
    }
    const body=sheet?structuredClone(sheet):undead(form);
    const row={spell:c.id,actor:c.actor,instance:c.instance,origin,form,until,feet:d.feet,lastTurn:-1};
    if(d.tiny){
      row.original=next.units[k];
      effect(next,c,k,28800);
    }
    (next.raised??={})[k]=row;
    next.units[k]={...body,kind:'creature',position:{...at},owner:c.actor,origin,place,
      team:'ally',width:1,maxHp:body.hp,conditions:[],remaining:0};
  }
  next.last.local={id:c.id,instance:c.instance,reassert:again};
}
function handler(d,lookup){
  const {id,level}=d;
  check(typeof lookup==='function');
  function spec(row,grant){
    const rank=grant?.rank??level;
    check(row.id===id&&row.level===level&&row.page===d.page&&row.source===(d.tiny?'xge':'phb')&&
      equal(row.casting,[[1,'minute']])&&equal(row.duration,[d.tiny?['timed','hour',8]:['instant',null,null]])&&
      equal(row.range,d.tiny?['point','touch',null]:['point','feet',10])&&!row.tags.includes('concentration')&&
      !row.tags.includes('ritual')&&row.components.join('')===(d.tiny?'VS':'VSM')&&!row.consumes&&
      (row.costCp??0)===(d.copper??0)&&n(rank)&&rank>=level&&rank<=7);
    const component={verbal:true,somatic:true};
    if(d.material)component.material=structuredClone(d.material);
    return {local:true,component,target:{kind:'local'},focus:false,seconds:d.tiny?28800:0};
  }
  function bindRule(s,q,scene,components,grant,debit){
    check(grant.id===id&&grant.rank===q.rank&&debit.pool===grant.pool&&(!d.night||components.method==='bundle'));
    const {reference,seal}=inspect(d,lookup,s,q,scene);
    return {result:{ids:q.targets.slice(),reference,seal}};
  }
  function finish(before,after,scene,result){
    const c=completed(before,after);
    if(!c)return after;
    check(c.id===id&&before.sceneStamp===after.sceneStamp&&!after.last.local&&equal(c.targets,result.ids));
    const q={...after.last.choice,revision:before.revision},s={...after,revision:before.revision};
    const plan=inspect(d,lookup,s,q,scene);
    check(plan.reference===result.reference&&plan.seal===result.seal);
    const next=structuredClone(after);apply(next,c,d,plan);return next;
  }
  return Object.freeze({id,level,kind:'local-effect',spec,bind:bindRule,finish});
}
function proof(s,e){
  sync(s,e);
  check(e.reviewed===true&&!s.pending&&!s.interrupt&&!s.review&&!s.pendingFall&&!s.pendingContacts&&
    !s.focusSave&&!s.turn.prompt);
}
// One mental command costs one bonus action even across several live casts.
// An order is an opaque key from the reviewed host menu.
function command(s,e){
  proof(s,e);
  const u=s.units[e.actor],site=choice(s.places,u.place),map=graph(site);
  check(site.authorized===true&&s.turn.active===e.actor&&s.turn.bonus===true&&Conditions.traits(s,e.actor).canAct&&
    valid(e.order)&&Array.isArray(e.targets)&&e.targets.length>0&&new Set(e.targets).size===e.targets.length);
  const next=structuredClone(s);
  for(const k of e.targets){
    const r=choice(s.raised,k),v=s.units[k];
    check(active(s,k,r)&&r.actor===e.actor&&r.spell===e.spell&&v.place===u.place&&
      distance(map.position(u.position),map.position(v.position))<=r.feet);
    next.raised[k].order=e.order;
  }
  next.turn.bonus=false;next.revision++;
  return next;
}
// The encounter service owns initiative, action resolution and the proof of
// task completion. A repeated event cannot refresh a servant's movement.
function turn(s,e){
  proof(s,e);
  const k=e.target,r=choice(s.raised,k),v=subject(s,k),site=choice(s.places,v.place);
  check(e.actor===r.actor&&r.instance===e.instance&&active(s,k,r)&&site.authorized===true&&
    n(e.turn)&&e.turn>r.lastTurn&&typeof e.complete==='boolean'&&Conditions.traits(s,k).canAct);
  const order=r.order??'defend';
  let next=structuredClone(s);
  next.units[k].remaining=v.speed;
  if(e.path?.length){
    check(e.open===true&&Conditions.traits(s,k).canMove&&
      Object.values(s.units).every(u=>u.place!==v.place||(u.width??1)===1));
    const {world,events}=Path.run(next,site,{revision:s.revision,kind:'walk',subject:k,path:e.path});
    check(!events.length);
    next=world;
  }
  next.raised[k].lastTurn=e.turn;
  if(e.complete)delete next.raised[k].order;
  next.lastRaisedTurn={target:k,turn:e.turn,order};
  next.revision=s.revision+1;
  return next;
}
// A restored object keeps its original identity. The host supplies the
// measured overflow after body damage and any object-specific defenses.
function revert(original,location,overflow){
  check(original.kind==='object'&&original.size==='tiny'&&valid(original.origin)&&
    valid(location.place)&&[location.position.q,location.position.r,location.position.z??0].every(n)&&
    n(overflow)&&overflow>=0);
  const object={...structuredClone(original),place:location.place,position:{...location.position}};
  if(overflow){
    check(n(object.hp)&&object.hp>0);
    object.hp=Math.max(0,object.hp-overflow);
    if(!object.hp)object.destroyed=true;
  }
  return object;
}
// Called in the same staged revision as the clock, damage or effect change.
// Never infer allegiance from a lapsed control agreement.
function reconcile(s,rulings={}){
  const next=structuredClone(s);
  for(const [k,r] of Object.entries(s.raised??{})){
    const v=subject(s,k);
    check(v.owner===r.actor&&v.form===r.form&&v.origin===r.origin);
    if(active(s,k,r))continue;
    const gone=v.dead||v.hp===0;
    if(r.spell===tiny){
      const owns=x=>x.target===k&&x.spell===tiny&&x.instance===r.instance&&x.caster===r.actor;
      check(!s.effects.some(x=>owns(x)&&x.suppressed)&&!s.effects.some(x=>x.target===k&&!owns(x)));
      const site=choice(s.places,v.place);
      check(site.authorized===true);graph(site).position(v.position);
      const overflow=gone?choice(rulings,k).overflow:0;
      if(gone)check(rulings[k].reviewed===true&&rulings[k].instance===r.instance);
      next.units[k]=revert(r.original,v,overflow);
      next.effects=next.effects.filter(x=>!owns(x));
    }else{
      if(!gone){
        const decision=choice(rulings,k);
        check(decision.instance===r.instance&&decision.reviewed===true&&['neutral','enemy'].includes(decision.team));
        next.units[k].team=decision.team;
      }
      delete next.units[k].owner;
    }
    delete next.raised[k];
  }
  if(!Object.keys(next.raised??{}).length)delete next.raised;
  return next;
}
function build(d){
  return Object.freeze({id:d.id,level:d.level,handler:lookup=>handler(d,lookup),
    capacity:(rank,mode)=>capacity(d,rank,mode)});
}
module.exports=Object.freeze({build,command,turn,reconcile,revert});
