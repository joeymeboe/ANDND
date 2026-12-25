'use strict';
// All authority here is host-only. A reaction carries the original pending
// damage, never a second attack roll or an already-applied hit.
const {check,sync,subject,valid}=require('../../spell-rulings/host.cjs');
const {distance,key}=require('../../spell-world/geometry.cjs');
const Timing=require('../../../game/spell-timing.js');
const C=require('../../spell-engine/conditions.cjs');
const A=require('../../spell-engine/attacks.cjs');
const Links=require('../../spell-engine/links.cjs');
const {series}=require('../../dm-spell-instant.cjs');
const {bind:aim}=require('../../spell-world/targets.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const H=require('./combat-hooks.cjs');
const int=Number.isSafeInteger;
const damageTypes=new Set(['acid','bludgeoning','cold','fire','force','lightning','necrotic',
  'piercing','poison','psychic','radiant','slashing','thunder']);
function ready(s,e){
  sync(s,e);
  check(e.reviewed===true&&int(s.turnNo)&&e.turn===s.turnNo&&!s.pending&&!s.interrupt&&!s.review&&
    !s.focusSave&&!s.turn.prompt&&!s.combatReaction&&!s.offeredReactions&&!s.pendingFall&&
    require('../../spell-world/pending.cjs').ordinary(s));
}
function packet(ps){
  check(Array.isArray(ps)&&ps.length>0&&ps.every(p=>damageTypes.has(p.type)&&int(p.sum)&&p.sum>=0));
}
function finish(s,out,event,rolls=[]){
  out.revision=s.revision+1;
  return {world:Links.reconcile(s,out),event,rolls};
}
function frame(s,scene){
  check(scene&&scene.revision===s.revision);
  return scene;
}
function open(s,e){
  ready(s,e);
  const {actor,spell,event,rank,token,impact:x}=e;
  check(s.casters[actor]?.actor===actor&&int(rank)&&rank>=1&&rank<=7&&valid(token)&&
    x?.target===actor&&x.unresolved===true&&C.traits(s,actor).canAct&&!C.traits(s,actor).noReaction&&
    int(e.nextCasterTurn)&&e.nextCasterTurn>s.turnNo&&e.place===s.units[actor].place&&
    s.places?.[e.place]?.authorized===true&&e.place===x.place);
  packet(x.parts);
  if(x.kind==='hit'){
    const source=subject(s,x.source);
    check(source.place===e.place&&typeof x.weapon==='boolean'&&typeof x.melee==='boolean'&&
      typeof x.critical==='boolean'&&int(x.kept)&&x.kept>=2&&x.kept<=20&&int(x.total)&&int(x.ac)&&
      (x.kept===20?x.critical:x.total>=x.ac)&&(x.magical===undefined||typeof x.magical==='boolean'));
    if(x.serial!==undefined)check(int(x.serial)&&x.serial>(s.combatHitSerial??0));
  }
  if(spell==='shield'){
    check(!H.active(s,spell,actor)&&(x.kind==='hit'||x.kind==='magic-missile'&&
      x.parts.every(p=>p.type==='force'&&p.sum>=2&&p.sum<=5)));
  }else{
    check(spell==='absorb-elements'&&['damage','hit'].includes(x.kind)&&
      ['acid','cold','fire','lightning','thunder'].includes(x.element)&&
      x.parts.some(p=>p.type===x.element&&p.sum>0)&&!C.damageImmunities(s,actor).includes(x.element));
  }
  const out=structuredClone(s);
  if(x.kind==='hit'&&x.serial!==undefined)out.combatHitSerial=x.serial;
  out.turn=Timing.trigger(s.turn,actor,event,rank);
  out.revision++;
  out.offeredReactions=[spell];
  out.combatReaction=structuredClone({...e,revision:out.revision,subjects:[]});
  return out;
}
function reactionChoice(s,actor){
  const r=s.combatReaction;
  check(r&&r.actor===actor&&r.revision===s.revision&&r.turn===s.turnNo&&r.stamp===s.sceneStamp);
  return {[r.token]:r};
}
function impact(s,k,x,draw,scene){
  const shield=H.active(s,'shield',k);
  if(shield&&(x.kind==='magic-missile'||x.kind==='hit'&&x.kept!==20&&x.total<x.ac+5))
    return {id:k,blocked:true};
  const event={id:k};
  const hit=x.kind==='hit'?{actor:x.source,weapon:x.weapon,melee:x.melee,critical:x.critical}:null;
  if(x.kind==='magic-missile'){
    event.darts=[];
    for(const part of x.parts){
      if(s.units[k].dead)break;
      const dart={id:k};
      A.damage(s,dart,part,{auraScene:scene},draw);event.darts.push(dart);
    }
  }else A.damage(s,event,x.parts,{auraScene:scene,crit:!!x.critical,hit,magical:x.magical??!x.weapon},draw);
  return event;
}
function settle(s,draw,scene){
  const r=s.combatReaction;
  delete s.combatReaction;delete s.offeredReactions;
  if(r.impact.kind==='hit')H.hostile(s,r.impact.source,[r.actor],true);
  return impact(s,r.actor,r.impact,draw,scene);
}
function decline(s,e,draw,scene){
  sync(s,e);
  const r=reactionChoice(s,e.actor)[e.token];
  check(e.reviewed===true&&e.turn===s.turnNo&&r&&r.event===e.event);
  const out=structuredClone(s),rolls=[];
  out.turn=Timing.pass(s.turn,e.actor,e.event);
  return finish(s,out,settle(out,series(rolls,draw),frame(s,scene)),rolls);
}
// One host-priced ordinary attack. The optional response is a reviewed
// opportunity, not an automatic cast. Carry the rolled attack and base
// damage across the prompt, then add any riders only to a surviving hit.
function attack(s,e,draw,scene){
  ready(s,e);
  const {actor,target,serial,weapon,melee,magical,range,formula:f,reaction:r}=e;
  const u=subject(s,actor),v=subject(s,target);
  check(actor===s.turn.active&&actor!==target&&C.traits(s,actor).canAct&&
    int(serial)&&serial>(s.combatHitSerial??0)&&int(e.attack)&&int(range)&&range>0&&
    [weapon,melee,magical].every(x=>typeof x==='boolean')&&damageTypes.has(f?.type)&&
    int(f.flat)&&int(f.count)&&f.count>0&&int(f.sides)&&f.sides>=2&&
    scene.id===u.place&&v.place===u.place&&s.places?.[u.place]?.authorized===true&&!v.dead&&v.kind!=='object');
  // The player spell picker requires an allied caster. An ordinary enemy
  // attack uses the attacker's own measured sight and cover, with no grant.
  frame(s,scene);
  for(const k of [actor,target]){
    const rows=scene.entities.filter(x=>x.id===k),p=s.units[k].position;
    check(rows.length===1&&rows[0].kind==='creature'&&key(rows[0].position)===key(p)&&
      scene.cells.some(cell=>key(cell)===key(p))&&scene.known(actor,k)===true);
  }
  const line=scene.ray(u.position,v.position,target);
  check(distance(u.position,v.position)<=range&&line?.clear===true&&line.visible===true&&[0,2,5].includes(line.cover));
  const result={ids:[target],cover:[line.cover]};
  const out=structuredClone(s),rolls=[],die=series(rolls,draw);
  const event=A.attackOnly(out,{actor},{attack:e.attack,weaponAttack:weapon,melee,scene},result,die);
  const a=event.attack;
  if(a.passes){
    const amount=dice(die,f.sides,f.count,f.flat,a.crit);
    const part={type:f.type,values:amount.values,sum:Math.max(0,amount.sum)};
    if(r){
      const impact={kind:'hit',target,place:u.place,source:actor,unresolved:true,serial,weapon,melee,magical,
        critical:a.crit,kept:a.kept,total:a.total,ac:a.dc,parts:[part]};
      if(r.spell==='absorb-elements')impact.element=part.type;
      const pending=open(out,{actor:target,turn:e.turn,stamp:e.stamp,revision:e.revision,reviewed:true,
        spell:r.spell,token:r.token,event:r.event,rank:r.rank,nextCasterTurn:r.nextCasterTurn,place:u.place,impact});
      return {world:Links.reconcile(s,pending),event:{...event,pending:true},rolls};
    }
    A.damage(out,event,part,{auraScene:scene,crit:a.crit,magical,hit:{actor,weapon,melee,critical:a.crit}},die);
  }
  out.combatHitSerial=serial;
  return finish(s,out,event,rolls);
}
// Use instead of a direct damage call for a verified external hit after
// targeting, wards and any pre-damage reactions have already settled.
function hit(s,e,draw,scene){
  ready(s,e);packet(e.parts);
  const {actor,target,melee,critical,weapon}=e,u=subject(s,target);
  check(e.hit===true&&typeof melee==='boolean'&&typeof weapon==='boolean'&&typeof critical==='boolean'&&
    e.serial>(s.combatHitSerial??0)&&int(e.serial)&&u.place===subject(s,actor).place&&
    scene.id===u.place&&!u.dead&&u.kind!=='object'&&e.wardsResolved===true);
  const out=structuredClone(s),rolls=[],event={id:target};
  H.hostile(out,actor,[target],true);
  out.combatHitSerial=e.serial;
  A.damage(out,event,structuredClone(e.parts),{hit:{actor,weapon,melee,critical},crit:critical,
    auraScene:frame(s,scene),magical:e.magical===true},series(rolls,draw));
  return finish(s,out,event,rolls);
}
function transfer(s,e,scene,draw){
  ready(s,e);
  const {actor,target,instance}=e,traits=C.traits(s,actor);
  check(actor===s.turn.active&&traits.canAct&&!traits.blinded&&s.turn.bonus&&e.target!==e.previous&&
    subject(s,target).place===s.units[actor].place&&!s.units[target].dead&&scene.id===s.units[actor].place);
  const out=structuredClone(s);
  const r=out.effects.find(r=>H.mark(r.spell)&&r.caster===actor&&r.target===e.previous&&
    r.instance===instance&&H.live(out,r));
  check(r&&int(r.dropped)&&r.dropped<s.turnNo);
  const b=aim(frame(s,scene),actor,
    {kind:'creature',range:90,sight:true},[target]);
  check([actor,target].every((k,i)=>key(s.units[k].position)===key(b.positions[i])));
  const rolls=[],ward=H.guard(out,actor,target,series(rolls,draw),scene);
  out.turn.bonus=false;
  if(!ward||ward.passes){r.target=target;delete r.dropped}
  return finish(s,out,{target,ward},rolls);
}
function duelMove(s,e,draw,scene){
  ready(s,e);
  const out=structuredClone(s),rolls=[],k=e.actor;
  const r=H.active(out,'compelled-duel',k);
  check(r&&r.instance===e.instance&&s.turn.active===k&&r.permittedTurn!==s.turnNo&&scene.id===s.units[k].place&&
    distance(s.units[k].position,e.to)===5&&s.units[k].place===s.units[r.caster].place&&
    distance(s.units[r.caster].position,e.to)>30&&scene.cells.some(p=>key(p)===key(e.to)));
  const save=H.save(out,k,'wis',r.dc,series(rolls,draw),frame(s,scene));
  if(save.passes)r.permittedTurn=s.turnNo;
  return finish(s,out,{allowed:save.passes,save},rolls);
}
function endTurn(s,e){
  ready(s,e);
  check(e.actor===s.turn.active&&e.kind==='end-turn');
  const out=structuredClone(s);
  out.effects=out.effects.filter(r=>{
    if(r.spell!=='compelled-duel'||r.caster!==e.actor||!H.live(s,r))return true;
    const a=s.units[e.actor],b=s.units[r.target];
    return a.place===b.place&&distance(a.position,b.position)<=30;
  });
  return finish(s,out,{ended:s.effects.length-out.effects.length});
}
function order(s,e,draw,sceneFor){
  ready(s,e);
  check(!s.pendingContacts&&!s.spellPath&&!s.travelPending&&!s.counterReview);
  const k=e.actor,r=H.active(s,'command',k);
  check(r&&r.through===s.turnNo&&r.instance===e.instance&&s.turn.active===k&&e.startOfTurn===true&&
    typeof e.possible==='boolean');
  let out=structuredClone(s);
  const u=out.units[k],action=r.word;
  if(e.contact!==undefined)check(['approach','flee'].includes(action)&&e.possible&&C.traits(out,k).canAct);
  if(action==='custom')require('../../spell-rulings/approved-terms.cjs').verifyOrder(s,r,e);
  H.remove(out,r);
  if(!e.possible||!C.traits(out,k).canAct)return finish(s,out,{ignored:true});
  let outcome=action;
  if(action==='custom'){
    outcome=require('../../spell-rulings/approved-terms.cjs').perform(out,r,e);
  }else if(action==='grovel'){
    check(!C.immunities(s,k).has('prone'));
    if(!C.list(s,k).some(x=>x.kind==='prone'))(u.conditions??=[]).push({kind:'prone',id:'grovel-'+r.instance});
  }else if(action==='drop'){
    check(e.handsReviewed===true&&!out.casters[k]?.components.items.some(i=>i.held));
    for(const item of Object.values(out.units))if(item.heldBy===k){
      check(item.kind==='object'&&item.place===u.place&&!item.wornBy);
      item.heldBy=null;if(item.carriedBy===k)item.carriedBy=null;
      item.position={...u.position};
    }
  }else if(action==='approach'||action==='flee'){
    if(e.contact!==undefined){
      const result=require('./command-course.cjs').course(out,r,e,draw,sceneFor);
      return finish(s,result.world,result.event,result.rolls);
    }
    const from=out.units[r.caster],near=action==='approach';
    check(from.place===u.place&&e.pathReviewed===true&&e.fullCourse===true&&Array.isArray(e.path)&&
      e.noInterrupts===true&&!out.effects.some(x=>x.surface?.place===u.place)&&C.traits(out,k).canMove);
    let prior=u.position,feet=distance(from.position,prior);
    for(const p of e.path){
      check(H.walk(out,{kind:'walk',actor:k,to:p},prior));
      prior=p;
      const next=distance(from.position,p);
      check(near?feet>5&&next<feet:next>feet);feet=next;
    }
    if(e.path.length){
      const moved=require('../../spell-world/movement.cjs').step(out,
        require('../../spell-world/space.cjs').restricted(out,u.place),
        {kind:'walk',revision:s.revision,subject:k,path:e.path});
      check(!moved.events.length);
      out=moved.world;
    }
  }else check(action==='halt'&&e.canStop===true);
  out.units[k].remaining=0;
  out.turn.actions=0;out.turn.bonus=false;
  return finish(s,out,{order:outcome,endTurn:true});
}
module.exports={open,reactionChoice,settle,decline,attack,hit,transfer,duelMove,endTurn,order,impact};
