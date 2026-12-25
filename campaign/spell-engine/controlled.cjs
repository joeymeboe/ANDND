'use strict';
// Private host adapter. Initiative, control assignments and adjudicated actions
// come from the encounter host, never a client or a spell choice. The caster
// still owns the spell, its concentration and its bonus-action command.
const Animate=require('../spell-levels/5/animate-objects.cjs');
const Conditions=require('./conditions.cjs');
const check=ok=>{if(!ok)throw Error('Unavailable controlled actor.')};
const same=(a,b)=>!!a&&a.caster===b.caster&&a.instance===b.instance;
const local=e=>e.concentration&&['animate-objects','wall-of-force','polymorph'].includes(e.spell);
const idle=s=>!s.pending&&!s.interrupt&&!s.review&&!s.pendingFall&&!s.turn?.prompt;
function placed(sheet,current){
  const next={...sheet,position:structuredClone(current.position)};
  if(Object.hasOwn(current,'place'))next.place=current.place;
  return next;
}
// Fold into ONE staged host revision. Suppression sets aside the current
// construct sheet, retaining HP and orders. The original occupies its space.
function reconcile(before,after){
  const bonded=Object.values(after.homunculi??{}).some(b=>b.form==='mm-homunculus');
  const animated=before.animations||after.animations||after.controlled||bonded;
  if(!animated&&!before.effects?.some(local))return after;
  let s=animated?structuredClone(after):after;
  for(const [id,r] of Object.entries(s.controlled?.actors??{})){
    const g=s.animations?.[r.caster];
    if(r.dormant&&g?.instance===r.instance&&Object.hasOwn(g.originals,id)){
      check(s.units[id].kind==='object');
      g.originals[id]=structuredClone(s.units[id]);
    }
  }
  // Lazy to avoid a host/decision import cycle.
  s=require('../dm-spell-local.cjs').reconcile(before,s);
  if(!animated)return s;
  // The damage owner may already have called Animate.end for the final object.
  s.effects=s.effects.filter(e=>e.spell!==Animate.id||
    before.animations?.[e.caster]?.instance!==e.instance||s.animations?.[e.caster]?.instance===e.instance);
  const c=s.controlled??{actors:{},round:-1,order:[]},actors={};
  for(const [caster,g] of Object.entries(s.animations??{})){
    const source={caster,instance:g.instance};
    const links=s.effects.filter(e=>e.spell===Animate.id&&e.concentration&&same(e,source));
    check(links.length===1&&links[0].until===g.until&&Conditions.inTime(s,links[0]));
    for(const id of Object.keys(g.originals)){
      check(!Object.hasOwn(actors,id)&&Object.hasOwn(s.units,id));
      const old=c.actors[id],u=s.units[id];
      const r=same(old,source)?old:{...source,controller:caster};
      if(!r.dormant){
        check(u.type==='construct'&&u.owner===caster&&u.hp>=0);
        if(u.hp===0){
          s=Animate.end({...s,revision:before.revision},{revision:before.revision,actor:caster,
            instance:g.instance,cause:'zero',target:id});
          if(!s.animations?.[caster])s.effects=s.effects.filter(e=>e.spell!==Animate.id||!same(e,source));
          continue;
        }
      }
      if(links[0].suppressed&&!r.dormant){
        r.dormant=u;
        s.units[id]=placed(g.originals[id],u);
      }else if(!links[0].suppressed&&r.dormant){
        s.units[id]=placed(r.dormant,u);
        delete r.dormant;
      }
      actors[id]=r;
    }
  }
  if(bonded||Object.values(c.actors).some(r=>r.bond))
    require('../spell-world/homunculus.cjs').reconcile(s,actors);
  // A new source at a reused key never inherits a turn or a pending action.
  c.order=c.order.filter(id=>actors[id]&&!actors[id].dormant&&same(c.actors[id],actors[id]));
  c.actors=actors;
  const p=c.prompt;
  if(p&&(p.revision!==s.revision||c.order[0]!==p.target||
    !same(actors[p.target],p)||actors[p.target].controller!==p.controller))delete c.prompt;
  if(Object.keys(actors).length)s.controlled=c;
  else delete s.controlled;
  return s;
}
function command(s,q){
  check(idle(s)&&s.units[q.actor]&&Conditions.traits(s,q.actor).canAct&&q.targets.every(id=>{
    const r=s.controlled?.actors[id];
    return r&&!r.bond&&!r.dormant&&r.caster===q.actor&&r.instance===q.instance;
  }));
  return reconcile(s,Animate.command(s,q));
}
// Each entry in the host's reviewed initiative order is one independent
// action. Spending an entry never spends (or refreshes) a party action.
function event(s,e){
  check(e.reviewed===true&&e.revision===s.revision&&s.controlled);
  // A permanent bond never inherits Animate Objects reassignment rights.
  for(const [k,b] of Object.entries(s.homunculi??{}))if(b.form==='mm-homunculus'){
    const row=s.controlled.actors[b.unit];
    check(row?.bond===true&&row.caster===k&&row.controller===k);
  }
  for(const [id,row] of Object.entries(s.controlled.actors))if(row.bond){
    const b=s.homunculi?.[row.caster];
    check(b?.unit===id&&b.controller===row.controller&&b.instance===row.instance&&
      !s.focusSave&&!s.travelPending&&!s.pendingContacts&&!s.spellPath&&
      s.units[id].plane&&s.units[id].plane===s.units[row.caster].plane&&
      !s.units[row.caster].dead&&!s.units[id].dead&&s.units[id].hp>0&&idle(s)&&
      (e.kind!=='round'||!s.controlled.prompt&&!s.controlled.order.length));
    require('../spell-world/homunculus.cjs').identity(s,row.caster,b);
  }
  const next=structuredClone(s),c=next.controlled;
  next.revision++;
  if(e.kind==='round'){
    const ids=Object.keys(c.actors).filter(k=>!c.actors[k].dormant);
    check(Number.isSafeInteger(e.round)&&e.round>c.round&&Array.isArray(e.order)&&
      e.order.length===ids.length&&ids.every(k=>e.order.includes(k)));
    c.order=[...e.order];c.round=e.round;
  }else{
    const r=c.actors[e.target];
    check(same(r,e)&&!r.dormant&&r.controller===e.controller);
    if(e.kind==='assign'){
      check(!r.bond&&['hero','ally'].includes(e.to)&&s.casters[e.to]?.actor===e.to);
      r.controller=e.to;
    }else{
      check(idle(s)&&c.order[0]===e.target&&Conditions.traits(s,e.target).canAct);
      if(e.kind==='offer'){
        check(!c.prompt);
        c.prompt={...r,target:e.target,revision:next.revision};
      }else{
        check(e.kind==='spend'&&c.prompt?.revision===s.revision&&c.prompt.target===e.target&&
          same(c.prompt,r)&&c.prompt.controller===r.controller);
        c.order.shift();
      }
    }
  }
  if(c.prompt?.revision!==next.revision)delete c.prompt;
  return next;
}
module.exports={reconcile,command,event};
