'use strict';
// Private four-spell host adapter. The selected reference names a measured
// offer in the current actor's own table, never a map or template from the UI.
const {createHash}=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const {stamp,valid,subject,choice}=require('./spell-rulings/host.cjs');
const {completed}=require('./spell-engine/completion.cjs');
const {save}=require('./spell-engine/saves.cjs');
const D=require('./spell-levels/4/dimension-door.cjs');
const P=require('./spell-levels/4/polymorph.cjs');
const W=require('./spell-levels/5/wall-of-force.cjs');
const A=require('./spell-levels/5/animate-objects.cjs');
const check=v=>{if(!v)throw Error('Unavailable local spell decision.')};
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const roles=new Map([[D.id,D],[P.id,P],[W.id,W],[A.id,A]]);
const parameters={
  [D.id]:['V',0,null],[P.id]:['VSM',3600,'caterpillar-cocoon'],
  [W.id]:['VSM',600,'clear-gem-dust'],[A.id]:['VS',60,null]
};
function handler(id,lookup){
  check(roles.has(id)&&typeof lookup==='function');
  const {level}=roles.get(id),[recipe,seconds,material]=parameters[id];
  function spec(row){
    check(row.id===id&&row.level===level&&row.components.join('')===recipe&&
      !row.costCp&&!row.consumes&&row.tags.includes('concentration')===!!seconds&&
      equal(row.casting,[[1,'action']]));
    const component={verbal:true,somatic:recipe.includes('S')};
    if(material)component.material={id:material};
    return {local:true,component,focus:!!seconds,seconds,target:{kind:'local'}};
  }
  function inspect(s,q,scene){
    check(q.id===id&&s.revision===q.revision&&q.actor===s.turn.active&&valid(q.decision)&&
      !Object.hasOwn(q,'condition')&&!Object.hasOwn(q,'point')&&Array.isArray(q.targets)&&
      new Set(q.targets).size===q.targets.length&&s.clock>=0&&Number.isSafeInteger(s.clock));
    const offer=choice(lookup(s,q.actor),q.decision),a=offer.authority;
    check(stamp(s.sceneStamp)&&offer.stamp===s.sceneStamp&&offer.actor===q.actor&&
      offer.revision===s.revision&&offer.spell===id&&offer.rank===q.rank&&equal(q.targets,offer.subjects)&&
      a?.reviewed===true&&a.place===subject(s,q.actor).place&&s.places?.[a.place]?.authorized===true);
    const members=q.targets.map(k=>subject(s,k));
    check(members.every(u=>u.place===a.place));
    const request={id,revision:s.revision,actor:q.actor,rank:q.rank};
    let selected;
    if(id===D.id){
      check(a.knownDestination===true&&Array.isArray(a.arrivals)&&equal(a.arrivals.map(x=>x.id),q.targets));
      if(a.method==='visible')check(scene.knownPoint(q.actor,a.arrivals[0].position)===true);
      check(q.targets.every(k=>!s.transforms?.[k]));
      Object.assign(request,{place:a.place,method:a.method,arrivals:a.arrivals});
      selected=D.select(s,request);
    }else if(id===P.id){
      check(q.targets.length===1&&valid(a.form)&&a.templateVerified===true);
      Object.assign(request,{target:q.targets[0],form:a.form});
      selected=P.select(s,request,scene,a.beasts);
      const u=members[0];
      if(selected.save&&!u.shapechanger&&!u.dead&&u.hp>0)check(Number.isSafeInteger(u.saves?.wis));
    }else if(id===W.id){
      check(!q.targets.length&&a.geometryVerified===true);
      Object.assign(request,{axis:a.axis,place:a.place,panels:a.panels});
      W.place(s,request,a.prepared);
    }else{
      check(q.targets.length&&members.every(u=>!u.destroyed&&!u.wornBy&&!u.carriedBy));
      request.targets=q.targets;
      A.begin(s,request,scene);
    }
    // All inputs to placement and the selected subjects are private. Never
    // include their values or the seal in the visible targeting preview.
    const seal=digest([s.sceneStamp,q.actor,q.rank,q.decision,a,q.targets,s.clock,s.places[a.place],s.walls,
      Object.entries(s.units).filter(([,u])=>u.place===a.place)]);
    return {request,selected,a,seal};
  }
  function bind(s,q,scene,components,grant,debit){
    const {seal}=inspect(s,q,scene);
    check(grant.id===id&&grant.rank===q.rank&&debit.pool===grant.pool);
    const dc=id===P.id?grant.dc:null;
    check(dc===null&&id!==P.id||Number.isSafeInteger(dc)&&dc>0);
    return {result:{ids:[...q.targets],seal,dc}};
  }
  function finish(before,after,scene,result,draw){
    const c=completed(before,after);
    if(!c)return after;
    check(c.id===id&&before.sceneStamp===after.sceneStamp&&after.clock===before.clock&&
      equal(result.ids,c.targets)&&!after.last.local&&equal(before.units,after.units)&&
      equal(before.places,after.places)&&equal(before.walls,after.walls));
    const q={...after.last.choice,revision:before.revision};
    const {request,selected,a,seal}=inspect(before,q,scene);
    check(seal===result.seal);
    const rolls=[...after.last.rolls];
    function die(sides){
      const value=draw(sides,rolls.length);
      check(Number.isSafeInteger(value)&&value>0&&value<=sides);
      rolls.push({sides,value});return value;
    }
    // Existing single-purpose reducers advance once. Nest that work in the
    // already-paid decision, preserving the engine's action and balances.
    const paid={...after,revision:before.revision};
    let out,info={},target=c.actor,attached=!!seconds;
    if(id===D.id){
      const r=D.resolve(paid,request,die);
      out=r.state;info={arrived:r.arrived,events:r.events};
    }else if(id===P.id){
      target=request.target;
      const u=paid.units[target];
      const saving=selected.save&&!u.shapechanger&&!u.dead&&u.hp>0?
        save(paid,target,'wis',result.dc,0,die):null;
      const r=P.begin(paid,request,scene,a.beasts,saving?.passes??null);
      attached=r.changed;out=r.state;
      info={changed:attached,save:saving};
    }else if(id===W.id){
      const r=W.place(paid,request,a.prepared);
      out=r.state;info={barrier:r.instance};
    }else{
      out=A.begin(paid,request,scene);
      info={weight:out.animations[c.actor].weight};
    }
    if(attached){
      check(!out.effects.some(e=>e.caster===c.actor&&e.concentration&&e.until>out.clock));
      out.effects.push({spell:id,target,caster:c.actor,instance:c.instance,rank:c.rank,concentration:true,
        start:out.clock,until:out.clock+seconds,...info.barrier?{barrier:info.barrier}:{}});
    }
    check(out.revision===after.revision&&equal(out.casters,after.casters)&&equal(out.turn,after.turn));
    out.last.rolls=rolls;out.last.local={id,instance:c.instance,...info};
    return out;
  }
  return Object.freeze({id,level,kind:'local-effect',spec,bind,finish});
}
// Called inside a host transaction after expiry, dispel, or lost focus. Only
// restore an overlay that has a corresponding former, trusted focus link.
function reconcile(before,after){
  check(before.revision+1===after.revision&&before.clock<=after.clock);
  let s=after;
  for(const e of before.effects){
    if(!e.concentration||![P.id,W.id,A.id].includes(e.spell))continue;
    const linked=r=>r.caster===e.caster&&r.spell===e.spell&&r.instance===e.instance;
    if(e.until>s.clock&&s.effects.some(linked))continue;
    const state={...s,revision:before.revision};
    const event={revision:before.revision,actor:e.caster,instance:e.instance,cause:'lost-focus'};
    if(e.spell===P.id&&s.transforms?.[e.target]?.instance===e.instance){
      check(s.transforms[e.target].owner===e.caster);
      s=P.transition(state,{...event,target:e.target}).state;
    }else if(e.spell===A.id&&s.animations?.[e.caster]?.instance===e.instance)
      s=A.end(state,event);
    else if(e.spell===W.id&&s.walls?.[e.barrier]){
      check(s.walls[e.barrier].owner===e.caster);
      s=W.end(state,event.revision,e.barrier,'lost-focus');
    }
    if(s.effects.some(linked))s={...s,effects:s.effects.filter(r=>!linked(r))};
  }
  check(s.revision===after.revision&&equal(s.casters,after.casters));
  return s;
}
module.exports=Object.freeze({handler,reconcile});
