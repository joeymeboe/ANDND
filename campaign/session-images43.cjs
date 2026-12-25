'use strict';
// PHB 260. Only the House pays for a cast and rolls an attack. Adapt its
// current defender to the isolated illusion rule for redirection and loss.
const {isDeepStrictEqual:same}=require('node:util');
const {Characters:C}=require('./game-runtime.cjs');
const {check,integer}=require('./rules-expansion/record.cjs');
const mirror=require('./spell-levels/2/mirror-image.cjs');
const id=mirror.id,dismiss='dismiss-mirror-image';
const handles=action=>action===id||action===dismiss;
const eligible=r=>r.sees&&r.reliesOnSight&&!r.seesThrough;
// Only the reviewed room profiles have the three source-backed attributes
// below. Do not infer enemy sight from the player's light or the attack.
let geometry;
function measured(s,p,i,k){
  const f=s.fight,u=s.members[k];
  if(f?.field?.unified&&f.profiles){
    const t=require('./encounter-turns.cjs');
    p=t.observer(f,p,i);
    if(!t.observes(s,p,i,k))return null;
  }
  if(!f||f.board||!u||u.status!=='alive'||u.fallen||u.emerged||!(f.hp[i]>0)||
    p.seesThrough!==false||!Number.isInteger(p.visionFeet)||p.visionFeet<=0||
    !['darkvision','blindsight'].includes(p.vision))return null;
  const G=require('./room-geometry43.cjs');
  const feet=require('./session-room-attacks.cjs').feet({...s,actor:k},i,
    place=>(geometry??=G.load(G.full)).places[place]);
  if(!feet||feet>p.visionFeet)return null;
  if(s.buffs?.some(b=>b.target===k&&b.spell==='invisibility'&&b.left>0))return null;
  return {sees:true,reliesOnSight:p.vision==='darkvision',seesThrough:false};
}
// This is an ordered attacker -> defender fact, never the player's
// darkvision or an inference from being able to make a melee attack.
function sight(s,p,i,k){
  const r=typeof p?.illusion==='function'?p.illusion(s,i,k):p&&measured(s,p,i,k);
  if(!r||!['sees','reliesOnSight','seesThrough'].every(key=>typeof r[key]==='boolean'))return null;
  return {sees:r.sees&&!s.world.smoke?.includes(s.fight.field?s.members[k].place:s.fight.place),
    reliesOnSight:r.reliesOnSight,seesThrough:r.seesThrough};
}
function current(s,k){
  const row=s.fight?.effects?.[k]?.images;
  return row&&row.start<=s.clock&&row.until>s.clock?row:null;
}
function plans(s,p){
  const f=s.fight,k=s.actor,m=s.members[k],a=s.sheets[k];
  if(!f||f.board||f.reaction||f.used||s.pending||s.ending||s.withdrawn||
    f.order?.[f.index]!==k||!f.party.includes(k)||!f.effects?.[k]||
    f.effects[k].surprised||f.effects[k].frozen||!a.hp||m.status!=='alive'||
    m.emerged||m.fallen||!f.field&&m.place!==f.place||a.creator!==2||a.cards)return [];
  if(current(s,k))return [{action:dismiss,key:k}];
  if(f.bonusSpell||!a.prepared.includes(id)||!Number.isSafeInteger(s.clock+60))return [];
  const profile=C.profile(a);
  if(!profile.prepared.includes(id))return [];
  const slots=a.slots.flatMap((n,j)=>j>=1&&integer(n,1,profile.maxSlots[j])?[j+1]:[]);
  if(!slots.length)return [];
  // No purchase for an unreviewed match or an entirely immune threat.
  const facts=f.hp.flatMap((hp,i)=>hp>0?[sight(s,p,i,k)]:[]);
  if(!f.field&&!facts.every(Boolean)||!facts.some(r=>r&&eligible(r)))return [];
  return slots.map(slot=>({action:id,key:k,slot}));
}
function options(s,p,choice){
  for(const {action,key,slot} of plans(s,p)){
    if(action===dismiss)choice(action,key,'Dismiss Mirror Image · Action');
    else choice(action,key,'Mirror Image · 3 duplicates · This fight, up to 1 minute · Action · Slot '+slot,{slot});
  }
}
function cast(s,p,cmd,rows){
  check(plans(s,p).some(q=>same(q,cmd)));
  const E=require('./dm-house-events43.cjs');
  const {action,key:k,slot}=cmd,f=s.fight,e=f.effects[k];
  f.used=true;
  if(action===dismiss){
    delete e.images;
    E.effect(rows,'battle.'+dismiss,k,[k],'Mirror Image dismissed.',{actor:k});
    return;
  }
  s.sheets[k].slots[slot-1]--;
  e.images={spell:id,target:k,caster:k,rank:slot,instance:'images-'+k+'-'+s.revision+'-'+f.round,
    concentration:false,start:s.clock,until:s.clock+60,images:3};
  E.effect(rows,'battle.'+id,k,[k],'Mirror Image · 3 duplicates.',{actor:k,slot,until:e.images.until});
}
// Call only for a fresh attack, after Sanctuary. A false return leaves
// the ordinary body attack, including its existing Shield prompt, intact.
// A true return has consumed that attack even when the duplicate survived.
function divert(s,p,i,k,rows,strike){
  const r=current(s,k),f=s.fight;
  if(!r||f.board||!f.party.includes(k)||!(f.hp[i]>0)||!s.sheets[k].hp)return false;
  const illusion=sight(s,p,i,k);
  if(!illusion)return false;
  const E=require('./dm-house-events43.cjs'),attacker='opponent-'+i;
  const frame={clock:s.clock,effects:[r],units:{[k]:{mods:C.profile(s.sheets[k]).mods}},
    attackModifiers:{[attacker]:{[k]:{illusion}}}};
  const redirect=mirror.redirect(frame,attacker,k,size=>E.die(s,size));
  if(!redirect)return false;
  const {roll,threshold,redirected,ac}=redirect,receipt={roll,threshold,redirected};
  let line='Mirror Image · The attack targets you.';
  if(redirected){
    // The duplicate gets neither the target's Shield, Dodge and armor
    // nor advantages for a grab or paralysis affecting the real creature.
    const attack=strike(s,p.attack,ac,false,false);
    const remaining=mirror.settle(frame,k,redirect,attack.hit);
    if(!remaining)delete f.effects[k].images;
    Object.assign(receipt,{ac,total:attack.total,hit:attack.hit,remaining});
    line='Mirror Image · '+(attack.hit?'Duplicate destroyed':'Duplicate missed')+' · '+remaining+' left.';
  }
  E.effect(rows,'images.attack.'+s.dice,k,[k],line,receipt);
  return redirected;
}
function expire(s,rows){
  const f=s.fight;
  if(!f||f.board)return;
  for(const k of f.party){
    const e=f.effects?.[k];
    if(e?.images&&e.images.until<=s.clock){
      const at=e.images.until;
      delete e.images;
      require('./dm-house-events43.cjs').effect(rows,'images.expired.'+at,k,[k],'Mirror Image ends.',{at});
    }
  }
}
module.exports=Object.freeze({id,handles,current,options,cast,divert,expire});
