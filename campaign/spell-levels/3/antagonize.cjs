// BMT p. 50. Both choices are private host decisions. Bind the initial
// creature by range and effect line, then check the caster's sight for
// the separate melee recipient. A reaction cannot be reserved in advance.
'use strict';
const {instant}=require('../../spell-rulings/instant.cjs');
const {check,subject,choice,valid}=require('../../spell-rulings/host.cjs');
const H=require('../../spell-rulings/influence.cjs');
const {bind}=require('../../spell-world/targets.cjs');
const {key,distance}=require('../../spell-world/geometry.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const Attacks=require('../../spell-engine/attacks.cjs');
const circle=require('../5/circle-of-power.cjs');
const id='antagonize',level=3,integer=Number.isSafeInteger;
function denied(s,k){
  return !Conditions.traits(s,k).canAct||Conditions.active(s,k,'slow')||Conditions.active(s,k,'gaseous-form');
}
function charmed(s,actor,k){
  return Conditions.list(s,actor).some(c=>c.kind==='charmed'&&c.caster===k);
}
// This bounded route requires a complete profile for one ordinary strike.
// Unsupported riders, competing attack choices and nested reactions need
// their own host resolver and cannot be treated as inability to attack.
function options(s,scene,caster,target){
  const u=subject(s,target),m=u.melee;
  check(m?.reviewed===true&&m.only===true&&m.ordinary===true&&valid(m.id)&&
    [5,10,15].includes(m.reach)&&integer(m.attack)&&integer(m.flat)&&
    [4,6,8,10,12].includes(m.sides)&&integer(m.count)&&m.count>=1&&m.count<=10&&
    ['bludgeoning','piercing','slashing'].includes(m.type)&&typeof m.magical==='boolean');
  const result=[];
  for(const [k,t] of Object.entries(s.units)){
    if(k===target||t.dead||t.kind==='object'||t.place!==u.place)continue;
    check((t.width??1)===1);
    if(distance(u.position,t.position)>m.reach)continue;
    const entry=scene.entities.find(x=>x.id===k);
    check(entry?.kind==='creature'&&key(entry.position)===key(t.position));
    if(!scene.known(caster,k))continue;
    const eye=scene.ray(s.units[caster].position,t.position,k);
    check(typeof eye?.visible==='boolean');
    if(!eye.visible)continue;
    const ray=scene.ray(u.position,t.position,k);
    check(typeof ray?.clear==='boolean');
    if(!ray.clear)continue;
    const legal=choice(m.permitted,k);
    check(typeof legal==='boolean');
    if(!legal||charmed(s,target,k))continue;
    check([0,2,5].includes(ray.cover));
    result.push({victim:k,cover:ray.cover});
  }
  return result;
}
function inspect(s,q,scene,a){
  const [target]=q.targets,u=subject(s,target),caster=subject(s,q.actor);
  check(q.targets.length===1&&scene.id===u.place&&a.complete===true&&integer(s.turnNo)&&
    integer(a.nextTurn)&&a.nextTurn>s.turnNo&&typeof a.reaction==='boolean'&&
    typeof s.turn.reactions[target]==='boolean'&&(u.width??1)===1&&!u.dead&&
    u.kind!=='object'&&integer(u.saves?.wis)&&integer(u.hp)&&integer(u.maxHp)&&u.hp>=0&&u.hp<=u.maxHp);
  const pick=bind(scene,q.actor,{kind:'creature',range:30,sight:false},q.targets);
  check(key(pick.positions[0])===key(caster.position)&&key(pick.positions[1])===key(u.position));
  // A counter made during this very cast may have spent this reaction.
  const spent=s.interrupt?.frames.slice(1).some(r=>r.actor===target);
  check(a.reaction===s.turn.reactions[target]||spent&&a.reaction&&!s.turn.reactions[target]);
  const eligible=a.reaction&&!denied(s,target)?options(s,scene,q.actor,target):[];
  let selected=null;
  if(eligible.length){
    selected=eligible.find(x=>x.victim===a.victim);
    check(selected&&a.strike===u.melee.id);
    Attacks.validate(s,{actor:target,id},{ids:[selected.victim]});
  }else check(a.victim===null);
  return {target,turn:s.turnNo,nextTurn:a.nextTurn,selected,eligible,
    modifiers:s.attackModifiers?.[target]??null};
}
function pending(s,k){
  return (s.antagonized?.[k]??[]).filter(row=>s.turnNo<row.untilTurn&&
    !(s.turnNo>row.startedTurn&&s.turn.active===row.caster));
}
// Commit the returned state only alongside the next real attack roll.
// All pending sources affect that same roll, without stacking disadvantage.
function nextAttack(s,e){
  H.reviewed(s,e);
  const rows=pending(s,e.actor);
  check(e.kind==='attack-roll'&&Conditions.traits(s,e.actor).canAct&&e.turn===s.turnNo&&e.next===true&&
    rows.some(r=>r.instance===e.instance&&r.caster===e.caster));
  const state=structuredClone(s);
  delete state.antagonized[e.actor];state.revision++;
  return {state,disadvantage:1};
}
function expire(s,e){
  H.reviewed(s,e);
  check(e.kind==='start-turn'&&e.actor===s.turn.active&&e.turn===s.turnNo);
  const n=structuredClone(s);
  for(const [k,rows] of Object.entries(n.antagonized??{})){
    const keep=rows.filter(r=>r.caster!==e.actor||r.startedTurn>=e.turn);
    if(keep.length)n.antagonized[k]=keep;else delete n.antagonized[k];
  }
  n.revision++;return n;
}
function melee(s,k,v,cover,scene,draw){
  const m=subject(s,k).melee;
  const result={ids:[v],cover:[cover]};
  const view={...s};
  if(pending(s,k).length){
    const pair=s.attackModifiers?.[k]?.[v]??{},d=pair.disadvantage??0;
    const mod={...pair,disadvantage:d+1};
    if(pair.baseline)mod.baseline={...pair.baseline,disadvantage:pair.baseline.disadvantage+1};
    view.attackModifiers={...s.attackModifiers,[k]:{...s.attackModifiers?.[k],[v]:mod}};
    delete s.antagonized[k];
  }
  s.turn.reactions[k]=false;
  const event=Attacks.attackOnly(view,{actor:k,id},{attack:m.attack,weaponAttack:m.weaponAttack!==false},result,draw);
  if(event.attack.passes){
    const part={type:m.type,...dice(draw,m.sides,m.count,m.flat,event.attack.crit)};
    Attacks.damage(s,event,part,{crit:event.attack.crit,magical:m.magical,auraScene:scene},draw);
    require('../../spell-rulings/strike.cjs').retaliation(s,k,event,draw,s.revision);
  }
  return event;
}
function apply(s,c,plan,dc,draw,scene){
  const {target,selected,nextTurn}=plan,victim=selected?.victim;
  const {save,negated}=circle.save(s,scene,target,{key:'wis',dc,cover:0,magical:true,half:true,causes:[]},draw);
  const event={id:target,save,negated};
  if(!negated){
    const part={type:'psychic',...dice(draw,4,c.rank+1)};
    Attacks.damage(s,event,part,{savedHalf:save.passes,auraScene:scene},draw);
  }
  if(save.passes||s.units[target].dead)return event;
  if(s.turn.reactions[target]&&!denied(s,target)){
    const legal=options(s,scene,c.actor,target);
    if(legal.length){
      check(selected&&legal.some(x=>x.victim===victim&&x.cover===selected.cover));
      event.melee=melee(s,target,victim,selected.cover,scene,draw);
      return event;
    }
  }
  (s.antagonized??={})[target]=[...pending(s,target),{caster:c.actor,instance:c.instance,startedTurn:s.turnNo,untilTurn:nextTurn}];
  event.penalty=true;
  return event;
}
const handler=lookup=>instant({id,level,components:'VSM',range:30,material:{id:'rogue-card'},
  save:true,inspect,apply},lookup);
module.exports=Object.freeze({id,level,handler,nextAttack,expire,penalty:(s,k)=>Number(!!pending(s,k).length)});
