// Host-approved scene changes. No recipient may supply arbitrary destination
// poses or a clock delta. Keep units and dependent effects keyed by stable ID.
'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const host=require('../spell-rulings/host.cjs');
const Links=require('../spell-engine/links.cjs');
const timing=require('../../game/spell-timing.js');
const {key}=require('./geometry.cjs');
function check(ok){if(!ok)throw Error('Unavailable spell boundary.')}
// A reviewed reassignment may differ from concentration ownership. Crossing
// cannot create, reassign, drop or spend a controlled turn.
function controllers(s,seconds){
  const seat=k=>Object.hasOwn(s.casters,k)&&s.casters[k].actor===k&&Object.hasOwn(s.units,k);
  if(s.controllers!==undefined){
    check(s.controllers&&equal(Object.keys(s.controllers).sort(),Object.keys(s.casters).sort()));
    for(const [id,k] of Object.entries(s.controllers))check(id===k&&seat(k));
  }
  if(!s.controlled&&!s.animations&&!s.effects.some(e=>e.spell==='animate-objects')&&
    !Object.values(s.homunculi??{}).some(b=>b.form==='mm-homunculus'))return;
  const c=s.controlled;
  check(!c||(!c.prompt&&Array.isArray(c.order)&&!c.order.length));
  for(const [id,r] of Object.entries(c?.actors??{})){
    if(r.bond){
      const b=s.homunculi?.[r.caster];
      check(b?.unit===id&&r.controller===r.caster&&b.instance===r.instance&&seat(r.caster)&&
        !s.units[r.caster].dead&&s.units[id]?.hp>0&&!s.units[id].dead);
      continue;
    }
    const g=s.animations?.[r.caster];
    check(!r.dormant&&seat(r.caster)&&seat(r.controller)&&g&&g.instance===r.instance&&
      g.until>s.clock+seconds&&Object.hasOwn(g.originals,id)&&s.units[id]?.hp>0);
  }
  for(const e of s.effects)if(e.spell==='animate-objects')
    check(!e.suppressed&&s.animations?.[e.caster]?.instance===e.instance);
  // Reconcile a hypothetical next revision. Any repair indicates a stale owner.
  const verified=require('../spell-engine/controlled.cjs').reconcile(s,{...s,revision:s.revision+1});
  check(equal(verified.controlled,c)&&equal(verified.units,s.units));
}
// Shared gate for paired passages and scene projection. An unanswered
// reaction, banishment or forced landing cannot be resolved by travelling.
function clear(s,seconds){
  check(Number.isSafeInteger(seconds)&&seconds>=0&&Number.isSafeInteger(s.clock+seconds)&&
    require('./pending.cjs').settled(s)&&!Object.keys(s.shunted??{}).length&&!s.review&&!s.pending&&!s.travelPending&&!s.jauntPassage&&!s.turn.prompt&&!s.pendingFall&&!s.focusSave&&
    !s.pendingFortune&&!s.barbsVerdict&&!s.suspendedBarbs&&!s.featherPrompt&&
    !s.combatReaction&&!s.reactionWitness&&!s.offeredReactions&&!s.triggerPending&&!s.legacyPending&&
    !Object.keys(s.blinkTransit??{}).length&&!Object.keys(s.etherealTransit??{}).length&&
    !s.interrupt&&!s.counterReview&&!s.spellPath&&!s.pendingContacts&&!s.steelWind&&
    !Object.keys(s.banishmentTransit??{}).length&&!Object.keys(s.turn.held??{}).length);
  require('./roster.cjs').ready(s,seconds);
  controllers(s,seconds);
  const end=s.clock+seconds;
  for(const e of s.effects){
    if(e.spell==='earthbind'||e.spell==='levitate')check(require('./altitude.cjs').settled(s,e.target));
    if(['fly','investiture-of-wind','draconic-transformation','gaseous-form','delayed-blast-fireball','reverse-gravity','whirlwind'].includes(e.spell)&&!e.suppressed&&e.until>s.clock&&e.until<=end)
      check(false);
    for(const mask of e.linkMask?.sources??[])
      check(mask.until===null||mask.until<=s.clock||mask.until>end);
  }
}
function transfer(s,route){
  check(!s.encounter&&!s.fieldHost&&!s.fieldOrigin&&!s.roomHost&&!s.fight&&!s.stride);
  check(route&&route.allowed===true&&route.from===s.sceneStamp&&route.to!==route.from&&
    typeof route.to==='string'&&route.to.length&&['field','board','room','dialogue','travel','rest'].includes(route.mode));
  clear(s,route.seconds);
  // The host turn scheduler must handle repeat saves and start-of-turn
  // orders before this projection can reset actions, even for the same seat.
  if(route.newTurn===true){
    check(!require('../spell-engine/saves.cjs').due(s,s.turn.active).length);
    for(const e of s.effects)if(e.spell==='command')
      check(!require('../spell-engine/conditions.cjs').inTime(s,e));
  }
  check(Number.isSafeInteger(route.seconds)&&route.seconds>=0&&Object.hasOwn(s.casters,route.next));
  const destinations=new Set(route.cells.map(key)),occupied=new Set();
  check(destinations.size===route.cells.length&&Object.keys(route.anchors).length===Object.keys(s.units).length);
  const next=structuredClone(s);
  for(const [id,unit] of Object.entries(next.units)){
    const p=route.anchors[id];
    check(Object.hasOwn(route.anchors,id)&&p&&[p.q,p.r,p.z??0].every(Number.isSafeInteger)&&destinations.has(key(p)));
    if(!unit.dead&&unit.kind!=='object'){
      check((unit.width??1)===1&&!unit.rider&&!unit.mount&&!occupied.has(key(p)));occupied.add(key(p));
    }
    if(s.wards&&key(unit.position)!==key(p))check(!require('./sites.cjs').at(s,unit.place,unit.position,p));
    unit.position={q:p.q,r:p.r,z:p.z??0};
  }
  Links.elapse(next,route.seconds);
  next.context=route.mode;next.sceneStamp=route.to;
  if(route.newTurn===true)next.turn=timing.next(next.turn,route.next);
  else check(next.turn.active===route.next);
  next.revision++;
  const out=require('./sites.cjs').reconcile(Links.reconcile(s,next));
  require('./roster.cjs').ready(out);
  check(equal(out.controllers,s.controllers)&&equal(out.controlled,s.controlled));
  controllers(out,0);
  return out;
}
// Private pins only. Never send these, the frames or the route table to
// a client. The session accepts its existing opaque boundary key alone.
function capture(s){
  const actor=s.turn.active;
  check(['field','room','board'].includes(s.context)&&!s.fieldHost&&!s.fieldOrigin&&
    !s.roomHost&&!s.fight&&!s.stride&&s.controllers?.[actor]===actor);
  host.sync(s,{actor,revision:s.revision,stamp:s.sceneStamp});
  check(!s.units[actor].dead&&s.units[actor].hp>0);
  clear(s,0);
  if(s.context==='field')check(!s.encounter);
  else check(!require('./continuity.cjs').state(s).held);
  return {v:1,actor,mode:s.context,stamp:s.sceneStamp,revision:s.revision,clock:s.clock,
    digest:require('../dm-house-events43.cjs').tag(s)};
}
// The host binds an approved move to one settled source snapshot. Fresh
// frames come from encounter.room/board only. Do not reinterpret the
// previous scene as a destination, or grant an action to enter combat.
function handoff(s,key,approved){
  const {source,route,frame}=host.choice(approved,key);
  check(equal(source,capture(s))&&host.stamp(route.to)&&s.controllers[route.next]===route.next);
  check(host.stamp(route.destination)&&route.discovered===true&&route.passable===true);
  const {encounter,...base}=s;
  const next=transfer(base,route);
  clear(next,0);
  check(!next.units[route.next].dead&&next.units[route.next].hp>0);
  // This is scene reprojection only. Physical changes of place need their
  // own passage or native movement owner before a new frame is joined.
  for(const u of Object.values(next.units))check(u.place===undefined||u.place===route.destination);
  if(route.mode==='field'){
    check(frame===undefined);
    return next;
  }
  const room=route.mode==='room';
  check((room||route.mode==='board')&&frame?.mode===route.mode&&
    frame.actor===route.next&&frame.actions===1&&frame.source===route.destination&&
    Number.isSafeInteger(frame.round)&&frame.round>=1&&
    equal(Object.keys(frame).sort(),['actions','actor','mode','round','source','units',...(room?['foeIds']:[])].sort()));
  if(room)check(Array.isArray(frame.foeIds)&&
    equal(frame.foeIds.slice().sort(),Object.keys(next.units).filter(k=>!Object.hasOwn(next.casters,k)).sort()));
  const joined=require('./encounter.cjs').attach(next,frame);
  check(!require('./continuity.cjs').state(joined).held);
  return joined;
}
// Use the normal review, reaction and replay paths in each scene. Only a
// reserved, approved boundary can leave the attached encounter projection.
function join(options,approved){
  const book=structuredClone(approved);
  const keys=Object.keys(book);
  const reserved=k=>Object.hasOwn(book,k);
  function cross(s,id){
    const out=handoff(s,id,book),actor=out.turn.active;
    const g=options.geometryFor(out,actor);
    check(g&&g.id===book[id].route.destination&&g.stamp===out.sceneStamp&&g.mode===out.context&&
      g.actor===actor&&g.observers?.[actor]?.ids?.includes(actor));
    // A route can be internally consistent and still land outside the
    // current floor. Revalidate against the host's actual measured scene
    // on both offer and dispatch, without adding any observer grants.
    const scene=require('./scene.cjs').adapt(out,g,actor);
    const measured=new Set(scene.cells.map(key));
    check(Object.values(out.units).every(u=>measured.has(key(u.position))));
    return out;
  }
  const config={...options,transitions(s){
    const rows=Array.from(options.transitions?.(s)??[]);
    check(!rows.some(r=>reserved(r.key)));
    for(const key of keys){
      const entry=book[key];
      if(entry.source.stamp!==s.sceneStamp||entry.source.revision!==s.revision)continue;
      try{cross(s,key)}catch{continue}
      rows.push({key,label:entry.label});
    }
    return rows;
  },transition(s,key){
    return reserved(key)?cross(s,key):options.transition(s,key);
  }};
  const plain=require('../spell-session.cjs').create(config);
  const combat=require('./continuity.cjs').reader(config);
  function reader(s){
    if(s.context==='field'){check(!s.encounter);return plain}
    check(['board','room'].includes(s.context)&&s.encounter);
    return combat;
  }
  return {menu:(record,play)=>reader(record.state).menu(record,play),
    execute(s,cmd,draw){
      const owner=reader(s);
      if(cmd.kind==='boundary'&&reserved(cmd.key))return plain.execute(s,cmd,draw);
      return owner.execute(s,cmd,draw);
    }};
}
module.exports={transfer,clear,capture,handoff,join};
