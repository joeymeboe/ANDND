'use strict';
// A paid cast starts one source. Later uses take turn economy but are
// neither new spells nor payments. No external actor or target lookup.
const {isDeepStrictEqual:equal}=require('node:util');
const {createHash}=require('node:crypto');
const {check,subject,sync,choice,stamp}=require('./host.cjs');
const {completed}=require('../spell-engine/completion.cjs');
const {traits,inTime}=require('../spell-engine/conditions.cjs');
const {dice,healTarget}=require('../spell-engine/rolls.cjs');
const attack=require('../spell-engine/attacks.cjs');
const {bind}=require('../spell-world/targets.cjs');
const {measured}=require('../spell-levels/4/aura-of-life.cjs');
const beacon=require('../spell-levels/3/beacon-of-hope.cjs');
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
function pulse(id){
  const drain=id==='vampiric-touch',level=3;
  check(drain||id==='aura-of-vitality');
  function spec(row){
    check(row.id===id&&row.level===level&&row.tags.includes('concentration')&&
      row.components.join('')===(drain?'VS':'V')&&equal(row.duration,[['timed','minute',1]])&&
      equal(row.casting,[[1,'action']])&&equal(row.range,drain?['point','self',null]:['radius','feet',30])&&
      !row.costCp&&!row.consumes&&(!drain||equal(row.attack,['M'])));
    return {local:true,target:{kind:'local'},component:{verbal:true,somatic:drain},focus:true,seconds:60};
  }
  function measure(s,k,scene,targets,start){
    const u=subject(s,k);
    check(s.turn.active===k&&Number.isSafeInteger(s.turnNo)&&Number.isSafeInteger(s.clock+60)&&
      scene.id===u.place&&s.places?.[u.place]?.authorized===true&&measured(s,scene,k).kind==='creature');
    if(!drain&&start){check(!targets.length);return {ids:[]}}
    const t=targets[0],v=subject(s,t);
    check(targets.length===1&&!v.dead&&u.place===v.place&&v.kind!=='object'&&
      measured(s,scene,t).kind==='creature'&&Number.isSafeInteger(v.maxHp)&&v.maxHp>0&&
      Number.isSafeInteger(v.hp)&&v.hp>=0&&v.hp<=v.maxHp);
    const result=bind(scene,k,{kind:'creature',team:drain?'other':'any',range:drain?5:30,sight:false},targets).result;
    if(drain)attack.validate(s,{actor:k,id},result);
    return result;
  }
  function resolve(s,row,result,scene,draw,rolls,serial){
    const {caster:k,rank}=row,target=result.ids[0];
    function die(sides){
      const value=draw(sides,rolls.length);check(Number.isSafeInteger(value)&&value>0&&value<=sides);
      rolls.push({sides,value});return value;
    }
    row.used=s.turnNo;
    if(!drain){
      const maximum=beacon.maximized(s,target),hp=maximum?12:dice(die,6,2).sum;
      return {target,maximum,restored:healTarget(s,target,hp)};
    }
    // Stage the one-shot modifier without copying the damage target or
    // persisting the modifier after this attack.
    const prior=s.attackModifiers;
    const penalty=require('../spell-levels/3/antagonize.cjs').penalty(s,k);
    if(penalty){
      const pair=prior?.[k]?.[target]??{};
      const extra={...pair,disadvantage:(pair.disadvantage??0)+1};
      if(pair.baseline)extra.baseline={...pair.baseline,disadvantage:pair.baseline.disadvantage+1};
      s.attackModifiers={...prior,[k]:{...prior?.[k],[target]:extra}};
      delete s.antagonized[k];
    }
    const [event]=attack.apply(s,{actor:k,id},{attack:row.attack,hit:{count:rank,sides:6,type:'necrotic'}},
      result,die,scene);
    if(penalty){
      if(prior)s.attackModifiers=prior;else delete s.attackModifiers;
    }
    const hp=event.attack.passes?Math.floor(event.delta.damage/2):0;
    const restored=hp?healTarget(s,k,hp):0;
    require('./strike.cjs').retaliation(s,k,event,die,serial);
    return {target,event,restored};
  }
  function handler(lookup){
    function inspect(s,q,scene,bonus){
      const a=choice(lookup(s,q.actor),q.decision);
      check(q.id===id&&q.revision===s.revision&&q.rank>=3&&q.rank<=7&&!q.ready&&
        !Object.hasOwn(q,'condition')&&!Object.hasOwn(q,'point')&&a.reviewed===true&&
        a.actor===q.actor&&stamp(a.stamp)&&a.stamp===s.sceneStamp&&a.revision===s.revision&&
        a.place===s.units[q.actor].place&&a.spell===id&&a.rank===q.rank&&equal(a.subjects,q.targets)&&
        (!drain||Number.isSafeInteger(bonus)));
      const frame=measure(s,q.actor,scene,q.targets,true);
      const {revision,...terms}=a;
      return {ids:frame.ids,bonus,seal:digest([scene.id,s.clock,s.turnNo,terms,frame,s.units,s.attackModifiers]),frame};
    }
    function quote(s,q,scene,components,grant,debit){
      check(grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
      const {frame,...result}=inspect(s,q,scene,drain?grant.attack:null);
      return {result};
    }
    function finish(before,after,scene,result,draw){
      const c=completed(before,after);
      if(!c)return after;
      const {actor,instance,rank}=c;
      check(c.id===id&&!after.last.local&&equal(before.units,after.units)&&before.clock===after.clock&&
        before.sceneStamp===after.sceneStamp&&!after.effects.some(x=>x.caster===actor&&x.concentration&&inTime(after,x)));
      const {frame,...expected}=inspect(before,{...after.last.choice,revision:before.revision},scene,result.bonus);
      check(equal(expected,result));
      const n=structuredClone(after);
      const row={spell:id,caster:actor,target:actor,instance,rank,concentration:true,start:n.clock,until:n.clock+60,
        ...(drain?{attack:result.bonus}:{})};
      n.effects.push(row);
      if(drain&&n.attackModifiers)attack.restoreModifiers(before,n,n.attackModifiers);
      const report=drain?resolve(n,row,frame,{...scene,revision:n.revision},draw,n.last.rolls,n.revision):null;
      n.last.local={id,instance,report};return n;
    }
    return Object.freeze({id,level,kind:'local-effect',spec,bind:quote,finish});
  }
  function use(s,e,scene,draw){
    sync(s,e);
    const {actor,instance,target}=e;
    check(e.reviewed===true&&e.kind===(drain?'action':'bonus')&&s.turnNo===e.turn&&
      !s.pending&&!s.interrupt&&!s.review&&!s.turn.prompt&&!s.focusSave&&!s.pendingContacts&&!s.pendingFall&&
      traits(s,actor).canAct&&(drain?s.turn.actions>0:s.turn.bonus===true));
    const n=structuredClone(s);
    const row=n.effects.find(x=>x.spell===id&&x.caster===actor&&x.target===actor&&x.instance===instance);
    check(row?.concentration&&inTime(n,row)&&!row.suppressed&&(row.used===undefined||row.used<s.turnNo));
    const frame=measure(n,actor,scene,[target],false),rolls=[];
    if(drain)n.turn.actions--;else n.turn.bonus=false;
    const report=resolve(n,row,frame,scene,draw,rolls,n.revision+1);
    n.lastPulse={id,actor,instance,report,rolls};n.revision++;
    return require('../spell-engine/links.cjs').reconcile(s,n);
  }
  return Object.freeze({id,level,handler,use});
}
module.exports={pulse};
