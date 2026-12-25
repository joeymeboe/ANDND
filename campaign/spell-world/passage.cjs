'use strict';
// Private host adapter for already approved paired openings. The client
// supplies only a versioned choice. Geometry, occupants and elapsed time
// are re-read from the host. Never use this to identify an unknown door.
const {check,subject,choice,sync,stamp}=require('../spell-rulings/host.cjs');
const {location,measured}=require('./relocation.cjs');
const {canOpen}=require('./objects.cjs');
const {land}=require('./space.cjs');
const {key,distance}=require('./geometry.cjs');
const {traits}=require('../spell-engine/conditions.cjs');
const Links=require('../spell-engine/links.cjs');
const {clear}=require('./transition.cjs');
const guard=require('../spell-levels/3/spirit-guardians.cjs');
const shelter=require('../spell-levels/3/leomunds-tiny-hut.cjs');
const plants=require('../spell-levels/6/transport-via-plants.cjs');
function settled(s){
  check(!s.review&&!s.counterReview&&!s.interrupt&&!s.pending&&!s.turn.prompt&&!s.pendingFall&&
    !s.pendingContacts&&!s.spellPath&&!s.travelPending&&!s.encounter&&!s.fieldHost&&!s.stride);
}
function door(s,k,row){
  if(!row.door)return;
  // A shared latch has a physical face on each side. Never duplicate its
  // inventory, enchantment, fasteners or current suppression deadline.
  const u=subject(s,row.door);
  check(u.kind==='object'&&u.closable&&u.passage===row.passage&&!u.destroyed);
  if(!u.closed)return;
  const face={...u,position:row.edge,place:row.from};
  check(canOpen({...s,units:{...s.units,[row.door]:face}},k,row.door));
}
function carried(s,moved){
  for(const u of Object.values(s.units)){
    if(u.kind!=='object')continue;
    const id=u.carriedBy??u.wornBy;
    if(!moved.has(id))continue;
    check(u.occupies===false&&(!u.carriedBy||!u.wornBy||u.carriedBy===u.wornBy));
    const holder=subject(s,id);
    u.place=holder.place;u.position={...holder.position};
  }
}
function cross(s,cmd,lookup,frame){
  sync(s,cmd);settled(s);
  check(Object.keys(cmd).sort().join(',')==='actor,id,revision,stamp'&&s.turn.active===cmd.actor);
  const row=choice(lookup(s,cmd.actor),cmd.id);
  const {from,to,arrivals,seconds,mode}=row;
  check(row.actor===cmd.actor&&row.stamp===s.sceneStamp&&row.revision===s.revision&&
    row.discovered===true&&row.allowed===true&&row.passable===true&&
    stamp(row.nextStamp)&&row.nextStamp!==s.sceneStamp&&from!==to&&
    ['room','board','field'].includes(mode)&&Number.isSafeInteger(seconds)&&seconds>=0);
  // Flights ending on this interval have a separate landing/reaction
  // boundary. Never advance past it in an ordinary door command.
  clear(s,seconds);
  const site=location(s,from),dest=location(s,to);
  check(site.plane===dest.plane&&typeof site.plane==='string');
  measured(s,from,row.edge);measured(s,to,row.exit);
  const moved=new Set(arrivals.map(a=>a.id));
  check(moved.has(cmd.actor)&&moved.size===arrivals.length&&traits(s,cmd.actor).canAct);
  door(s,cmd.actor,row);
  for(const a of arrivals){
    const u=subject(s,a.id);
    const sites=require('./sites.cjs');
    check(!sites.at(s,from,u.position,row.edge)&&!sites.at(s,to,row.exit,a.position));
    check(u.kind!=='object'&&!u.rider&&!u.mount&&u.place===from&&traits(s,a.id).canMove&&(u.width??1)===1&&
      (a.id===cmd.actor||u.willing===true)&&key(measured(s,from,u.position))===key(a.start)&&
      distance(u.position,row.edge)<=5&&distance(a.position,row.exit)<=5&&
      shelter.permits(s,from,u.position,row.edge,'creature',a.id));
  }
  const {arrived,state:n}=land(s,s.revision,to,arrivals);
  check(arrived);
  require('./roster.cjs').cross(s,n,moved,from,to);
  carried(n,moved);
  // First multi-place crossing assigns any pre-existing, single-map terrain
  // to its original map. An attached aura is recalculated at the new origin.
  for(const a of Object.values(n.areas??{})){
    if(!a.place)a.place=from;
    check(!a.movable||a.source?.spell===guard.id);
  }
  Links.elapse(n,seconds);
  for(const k of moved)check(traits(n,k).canMove);
  n.sceneStamp=row.nextStamp;n.context=mode;
  let next=plants.expire(shelter.reconcile(n));
  for(const [name,a] of Object.entries(next.areas??{})){
    if(a.source?.spell===guard.id&&moved.has(a.source.caster)){
      const scene=frame(next,a.source.caster);
      check(scene.id===to&&scene.revision===next.revision);
      next=guard.refresh(next,scene,name);
    }
  }
  for(const {id,position} of arrivals){
    check(shelter.permits(next,to,row.exit,position,'creature',id));
    for(const h of Object.values(next.shelters??{}))
      if(h.place===to&&h.cells.some(p=>key(p)===key(position)))check(h.guests.includes(id));
    for(const a of Object.values(next.areas??{})){
      // An entry-triggering destination needs its own event and decision.
      // Refuse it here rather than skip the hazard or fabricate a roll.
      if(a.place!==to||a.suppressed||!a.cells.some(p=>key(p)===key(position)))continue;
      check(!a.barrier&&(!a.onEntry||a.exempt.includes(id)||moved.has(a.source?.caster)));
    }
  }
  const out=require('./sites.cjs').reconcile(Links.reconcile(s,next));
  require('./roster.cjs').ready(out);
  return out;
}
module.exports={cross};
