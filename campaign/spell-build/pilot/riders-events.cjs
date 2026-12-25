'use strict';
// Follow-ups are stamped host transitions, never additional cast grants.
// A stale or incomplete transition throws without touching the input state.
const {check,sync,subject}=require('../../spell-rulings/host.cjs');
const {bind}=require('../../spell-world/targets.cjs');
const {distance,key}=require('../../spell-world/geometry.cjs');
const {ordinary}=require('../../spell-world/pending.cjs');
const {ledger}=require('../../spell-levels/shared/bonus.cjs');
const {count}=require('../../spell-engine/cantrips.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const {abilityCheck}=require('../../spell-support.cjs');
const A=require('../../spell-engine/attacks.cjs');
const C=require('../../spell-engine/conditions.cjs');
const Hit=require('./riders-hit.cjs');
const {end}=Hit;
const int=Number.isSafeInteger;
function measure(d,s,actor,targets,scene){
  const spec=targets.length?{kind:'creature',range:d.range,sight:d.casting==='reaction'}:
    {kind:'self',range:0};
  const {positions,result}=bind(scene,actor,spec,targets);
  for(const [i,k] of [actor,...result.ids].entries()){
    const u=subject(s,k);
    check(u.place===scene.id&&!u.dead&&u.kind!=='object'&&key(positions[i])===key(u.position));
  }
  if(d.id==='witch-bolt')check([actor,...targets].every(k=>(s.units[k].width??1)===1));
  const observers=targets.length&&d.casting==='action'?A.validate(s,{actor},result)??null:null;
  return {ids:result.ids,cover:result.cover,positions,observers};
}
function shoot(d,s,actor,aim,stats,level,rank,die,scene,connect){
  const event=A.attackOnly(s,{actor},stats,aim,die);
  if(event.attack.passes){
    if(connect)connect();
    const part={type:d.type,...dice(die,d.sides,d.level?rank:count(level),0,event.attack.crit)};
    A.damage(s,event,part,{crit:event.attack.crit,magical:true,auraScene:scene},die);
  }
  return event;
}
function matching(s,id,caster){
  const rows=s.effects.filter(r=>r.spell===id&&r.caster===caster&&C.inTime(s,r));
  check(rows.length<=1);
  return rows[0];
}
function present(s,k,scene){
  const u=subject(s,k),entries=scene.entities.filter(x=>x.id===k);
  check(u.place===scene.id&&entries.length===1&&key(entries[0].position)===key(u.position)&&
    scene.cells.some(x=>key(x)===key(u.position)));
  return u;
}
function arc(s,r,scene){
  const a=subject(s,r.caster),b=subject(s,r.target);
  if(a.dead||b.dead||a.place!==b.place)return false;
  present(s,r.caster,scene);
  present(s,r.target,scene);
  check((a.width??1)===1&&(b.width??1)===1);
  if(distance(a.position,b.position)>30)return false;
  const ray=scene.ray(a.position,b.position,r.target);
  check(typeof ray?.clear==='boolean');
  return ray.clear;
}
function near(s,e,r,scene){
  if(e.actor===r.target)return;
  const u=present(s,e.actor,scene),v=present(s,r.target,scene);
  check(e.touch===true&&(u.width??1)===1&&(v.width??1)===1&&
    distance(u.position,v.position)<=5&&scene.ray(u.position,v.position,r.target)?.clear===true);
}
function attempt(s,e,r,ability,die,scene){
  const u=subject(s,e.actor),score=u.scores?.[ability];
  check(int(score)&&score>=1&&score<=30);
  let fearInSight=false;
  if(C.traits(s,e.actor).frightened){
    check(typeof e.fearInSight==='boolean');
    fearInSight=e.fearInSight;
    if(ability==='wis'&&C.list(s,e.actor).some(x=>x.id===r.conditionId)){
      const source=subject(s,r.caster);
      if(source.place===u.place){
        present(s,r.caster,scene);
        const ray=scene.ray(u.position,source.position,r.caster);
        check(typeof ray?.visible==='boolean'&&(!ray.visible||fearInSight));
      }
    }
  }
  const test=abilityCheck(s,e.actor,{ability,dc:r.dc,mod:Math.floor((score-10)/2),
    guidance:e.guidance,fearInSight},die);
  if(test.passes)end(s,r);
  return {test};
}
function act(d,s,e,r,die,scene){
  const k=e.actor;
  check(s.turn.active===k&&int(s.turn.actions)&&s.turn.actions>0&&C.traits(s,k).canAct&&
    s.units[k].kind!=='object');
  // A repeat is an action, not a fresh spell. Leave bonus-cast history intact.
  s.turn.actions--;
  switch(d.id){
    case 'produce-flame':{
      check(k===r.caster&&['hurl','dismiss'].includes(e.kind));
      if(e.kind==='dismiss'){end(s,r);return {dismissed:true}}
      // Throw now as part of the original cast, or use a later turn.
      // Another available action on the casting turn cannot bridge the two.
      check(int(r.heldTurn)&&int(s.turnNo)&&s.turnNo>r.heldTurn);
      const aim=measure(d,s,k,[e.target],scene);
      end(s,r);
      return shoot(d,s,k,aim,r.stats,s.casters[k].characterLevel,0,die,scene);
    }
    case 'witch-bolt':{
      check(k===r.caster&&e.kind==='sustain'&&e.target===r.target&&int(r.lastUse)&&
        s.turnNo>r.lastUse&&arc(s,r,scene)&&!C.traits(s,k).noHarmfulTarget);
      r.lastUse=s.turnNo;
      const event={id:r.target};
      A.damage(s,event,{type:d.type,...dice(die,d.sides,1)},{magical:true,auraScene:scene},die);
      if(s.units[r.target].dead)end(s,r);
      return event;
    }
    case 'searing-smite':
      check(!r.armed&&e.kind==='douse');
      near(s,e,r,scene);
      end(s,r);
      return {doused:true};
    case 'ensnaring-strike':
      check(!r.armed&&e.kind==='free'&&C.list(s,r.target).some(x=>x.id===r.conditionId));
      near(s,e,r,scene);
      return attempt(s,e,r,'str',die,scene);
    case 'wrathful-smite':
      check(!r.armed&&e.kind==='resolve'&&k===r.target);
      return attempt(s,e,r,'wis',die,scene);
    default:check(false);
  }
}
function afterStep(d,s,e,r,die,scene){
  if(d.id==='searing-smite'){
    check(!r.armed&&e.kind==='extinguished'&&e.actor===r.target&&e.fireOut===true);
    end(s,r);
    return {doused:true};
  }
  check(d.id==='witch-bolt'&&['geometry','other-action'].includes(e.kind));
  if(e.kind==='other-action')check(e.actor===r.caster);
  const ended=e.kind==='other-action'||!arc(s,r,scene);
  if(ended)end(s,r);
  return {ended};
}
function hooks(d){
  if(!d.seconds)return {};
  function active(s,caster){
    const r=matching(s,d.id,caster);
    return r&&!r.suppressed?r:undefined;
  }
  function transition(kind,apply){
    return (s,e,draw,scene)=>{
      sync(s,e);
      check(e.verified===true&&int(e.instance)&&e.instance>0&&scene.revision===s.revision&&
        s.places?.[scene.id]?.authorized===true&&!s.review&&!s.interrupt&&!s.pending&&!s.turn.prompt&&
        !s.focusSave&&!s.pendingFortune&&!s.pendingContacts&&!s.pendingFall&&!s.spellPath&&ordinary(s));
      if(d.level)check(int(s.turnNo)&&s.turnNo>=0);
      present(s,e.actor,scene);
      const n=structuredClone(s),r=matching(n,d.id,e.caster),{rolls,die}=ledger(draw);
      check(r?.instance===e.instance&&(!r.suppressed||kind==='afterStep'));
      const result=apply(d,n,e,r,die,scene);
      n.lastRider={actor:e.actor,caster:r.caster,spell:d.id,instance:r.instance,kind,result,rolls};
      n.revision++;
      return require('../../spell-engine/links.cjs').reconcile(s,n);
    };
  }
  const hooks={active};
  if(d.hit){
    hooks.eligible=(s,e)=>Hit.eligible(d,s,e,active(s,e.actor));
    hooks.strike=transition('strike',Hit.strike);
  }
  if(['ensnaring-strike','searing-smite'].includes(d.id))hooks.start=transition('start',Hit.start);
  if(!['thunderous-smite','hail-of-thorns'].includes(d.id))hooks.act=transition('act',act);
  if(['witch-bolt','searing-smite'].includes(d.id))hooks.afterStep=transition('afterStep',afterStep);
  if(d.id==='produce-flame')hooks.light=(s,k)=>{
    if(!active(s,k))return null;
    const u=subject(s,k);
    return {place:u.place,center:{...u.position},bright:10,dim:10};
  };
  if(d.id==='wrathful-smite')hooks.permits=(s,k,to)=>{
    const u=subject(s,k);
    return C.list(s,k).every(x=>{
      if(x.kind!=='frightened'||!x.caster||!s.effects.some(r=>r.spell===d.id&&r.caster===x.caster&&
        r.instance===x.instance&&r.target===k&&r.conditionId===x.id))return true;
      const source=subject(s,x.caster);
      return u.place!==source.place||distance(source.position,to)>=distance(source.position,u.position);
    });
  };
  return hooks;
}
module.exports={hooks,end,measure,shoot};
