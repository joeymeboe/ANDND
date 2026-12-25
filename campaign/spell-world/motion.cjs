'use strict';
// Host-only adapter for one measured edge. Never accept hazard, allegiance,
// reactions, direction or distance from the player's movement request.
const {check,sync,subject}=require('../spell-rulings/host.cjs');
const {graph,key,distance}=require('./geometry.cjs');
const {area}=require('./movement.cjs');
const {refresh}=require('./stride.cjs');
const {traits,inTime}=require('../spell-engine/conditions.cjs');
const shell=require('../spell-levels/5/antilife-shell.cjs');
const tree=require('../spell-levels/4/guardian-of-nature.cjs');
const guard=require('../spell-levels/3/spirit-guardians.cjs');
const pull=require('../spell-levels/4/compulsion.cjs');
const freedom=require('../spell-levels/4/freedom-of-movement.cjs');
const hut=require('../spell-levels/3/leomunds-tiny-hut.cjs');
const surfaces=require('./surfaces.cjs');
const zones=require('./zones.cjs');
const ice=require('../spell-levels/6/investiture-of-ice.cjs');
const stone=require('../spell-levels/6/investiture-of-stone.cjs');
const flame=require('../spell-levels/6/investiture-of-flame.cjs');
const {inside}=require('../spell-levels/4/aura-of-life.cjs');
const soil=require('../spell-levels/0/mold-earth.cjs');
const scratch='motion-terrain';
const same=(a,b)=>key(a)===key(b);
function permit(s,e){
  sync(s,e);
  check(require('./pending.cjs').settled(s)&&e.reviewed===true&&Number.isSafeInteger(s.turnNo)&&s.turnNo===e.turn&&
    !s.focusSave&&!s.review&&!s.interrupt&&!s.counterReview&&!s.pending&&!s.pendingFall&&!s.spellPath&&
    !s.turn.prompt&&!s.pendingContacts&&!s.travelPending&&
    (!s.motion||s.motion.turn<s.turnNo||s.motion.turn===s.turnNo&&s.motion.stamp===s.sceneStamp));
}
function terrain(s,k,to,host){
  const u=s.units[k];
  check(!Object.hasOwn(s.areas,scratch)&&!Object.hasOwn(s.areas,soil.layer));
  // Only individually identified ground loses its surcharge. Barriers and
  // unrelated difficult effects on the same cell still apply.
  const areas={...soil.project(s,u.place,to)};
  for(const [id,a] of Object.entries(areas))if(a.difficult&&a.natural===true&&
    (ice.ignores(s,k,a.material)||stone.ignores(s,k,a.material)))areas[id]={...a,difficult:false};
  s={...s,areas};
  for(const {caster} of s.effects){
    if(!caster||caster===k||s.units[caster]?.place!==u.place||
      !ice.active(s,caster)&&tree.active(s,caster)?.form!=='great-tree')continue;
    const proof=host.terrain(s,caster,k,to);
    check(typeof proof.enemy==='boolean'&&typeof proof.ground==='boolean');
    if(tree.difficult(s,caster,to,proof)||ice.active(s,caster)&&ice.difficult(s,host.scene(s,k),caster,k,to,proof.ground)){
      return {...s,areas:{...s.areas,[scratch]:{...area([to],{difficult:true}),place:u.place}}};
    }
  }
  return s;
}
function leg(input,e,host,draw){
  permit(input,e);
  const {actor:k,to,kind}=e,walk=kind==='walk';
  check(walk||kind==='forced');
  // All integrated world legs pass here before movement or a contact roll.
  if(walk)check(require('../spell-build/integration/combat-hooks.cjs').walk(input,e));
  const base=walk&&input.stride?refresh(input):input;
  const s=walk?terrain(base,k,to,host):base;
  const u=subject(s,k),place=u.place;
  const live=shell.sources(s).some(a=>s.units[a.caster].place===place);
  let ended;
  if(live){
    // First check the edge and shell on a disposable copy. Nothing has
    // rolled or been paid on a stopped crossing.
    const result=shell.leg(s,surfaces.geometry(s,place),st=>host.scene(st,k),
      {subject:k,kind,path:[to],revision:s.revision,feet:e.feet});
    if(result.events.some(x=>x.reason==='stopped')){
      result.world.areas=structuredClone(base.areas);return result;
    }
    ended=result.events.find(x=>x.reason==='shell-ended');
  }
  const stormGround=s.effects.some(x=>x.spell==='storm-sphere'&&x.place===place&&!x.suppressed&&inTime(s,x));
  const marked=walk&&s.effects.some(x=>x.spell==='booming-blade'&&x.target===k&&
    x.expires>s.turnNo&&!x.suppressed&&inTime(s,x));
  if(marked)check(typeof e.voluntary==='boolean');
  let result;
  const sites=require('./sites.cjs'),site=sites.at(s,place,u.position,to);
  if(site){
    // The reviewed site owns this walk. Refuse simultaneous contact
    // handlers until the host can establish their order.
    check(walk&&!live&&!stormGround&&!marked&&!zones.active(s,place).length&&
      !s.effects.some(x=>x.spell===flame.id&&x.caster!==k&&flame.active(s,x.caster)));
    result=sites.leg(s,e,draw,site);
  }else if(marked&&e.voluntary){
    // The blade reader moves exactly one leg. Never replay that leg through
    // the ordinary movement reducer or apply a second movement charge.
    check(s.turn.active===k&&u.hp>0&&u.kind!=='object'&&!live&&!stormGround&&!surfaces.active(s,place).length&&
      !zones.active(s,place).length&&!Object.values(s.areas).some(a=>a.onEntry&&(!a.place||a.place===place))&&
      !s.effects.some(x=>x.spell===flame.id&&x.caster!==k&&flame.active(s,x.caster)));
    result=require('../spell-levels/0/booming-blade.cjs').step(s,{...e,from:u.position,place},draw);
    if(s.stride){
      const cost=u.remaining-result.world.units[k].remaining;
      check(Number.isSafeInteger(cost)&&cost>0);
      result.world.stride.spent+=cost;
      result.world=refresh(result.world);
    }
  }else{
    const effects=surfaces.active(s,place);
    const field=effects.some(x=>['create-bonfire','moonbeam','web','spike-growth','evards-black-tentacles','wall-of-fire','cloudkill',
      'insect-plague','dawn','maelstrom',
      'cloud-of-daggers','whirlwind'].includes(x.spell)||x.spell==='nathairs-mischief'&&x.surface.roll===4);
    const storm=stormGround||effects.some(x=>x.spell==='sickening-radiance');
    if(field||storm){
      // Never choose the order of two independent contact readers.
      check(!(field&&storm)&&!s.effects.some(x=>x.spell===flame.id&&x.caster!==k&&flame.active(s,x.caster)));
      const engine=field?require('../spell-engine/fields.cjs'):require('./storm.cjs');
      result=engine.step(s,e,draw,(st,actor)=>host.scene(st,actor));
      // A contact can restrain the mover after the path has paid its feet.
      // Re-read speed without making that expenditure available again.
      if(result.world.stride?.subject===k&&result.world.stride.turn===s.turnNo&&k===s.turn.active)
        result.world=refresh(result.world);
    }else result=zones.active(s,place).length?zones.step(s,e,draw):surfaces.step(s,e,draw);
  }
  let n=result.world;
  if(walk)delete n.areas[soil.layer];
  delete n.areas[scratch];
  for(const [id,a] of Object.entries(base.areas))if(a.difficult&&!s.areas[id].difficult&&n.areas[id])
    n.areas[id].difficult=true;
  if(ended){
    n.effects=n.effects.filter(a=>!(a.spell===shell.id&&a.caster===k&&a.instance===ended.instance));
    result.events.push(ended);
  }
  for(const [id,a] of Object.entries(n.areas))if(a.source?.spell===guard.id&&a.source.caster===k)
    n=guard.refresh(n,host.scene(n,k),id);
  if(!same(u.position,n.units[k].position)&&!n.units[k].dead){
    n=fire(n,k,u.position,host,draw,result.events);
  }
  n.motion={turn:e.turn,stamp:s.sceneStamp};
  result.world=n;return result;
}
// Support one horizontal ray of adjacent, same-height cells. The caller
// must handle bends, alternate routes, surface entries and reactions that
// change an edge before retrying with the new revision.
function pending(s,e,host){
  permit(s,e);
  const k=e.actor,u=subject(s,k);
  const links=s.effects.filter(x=>x.spell===pull.id&&x.target===k&&x.concentration&&!x.suppressed&&inTime(s,x));
  const link=links[0],d=link?.directive;
  check(links.length===1&&d?.turn===s.turnNo&&s.turn.active===k&&s.stride?.subject===k&&
    (u.width??1)===1&&!surfaces.active(s,u.place).length);
  const {q,r}=d.direction,n=Math.max(Math.abs(q),Math.abs(r));
  check(n>0&&Number.isInteger(q/n)&&Number.isInteger(r/n));
  const from=u.position,to={q:from.q+q/n,r:from.r+r/n,z:from.z??0};
  const previous=s.compelled;
  const row=previous?.turn===s.turnNo?previous:{actor:k,caster:link.caster,instance:link.instance,
    issued:d.issued,turn:s.turnNo,direction:d.direction,stamp:s.sceneStamp,feet:0,cost:0,last:from};
  check(row.actor===k&&row.caster===link.caster&&row.instance===link.instance&&
    row.stamp===s.sceneStamp&&same(row.last,from)&&row.issued===d.issued&&
    row.direction.q===q&&row.direction.r===r);
  const policy=host.review(s,k,from,to);
  check(policy?.reviewed===true&&policy.complete===true&&policy.reactionsSettled===true&&
    typeof policy.deadly==='boolean'&&policy.revision===s.revision);
  const g=surfaces.geometry(s,u.place);
  const edge=g.cells.some(x=>same(x,to))&&graph(g).edge(from,to);
  const at=refresh(s),remaining=at.units[k].remaining;
  if(!edge?.walk||policy.deadly||!remaining||!traits(s,k).canMove||
    Object.values(s.units).some(v=>v!==u&&v.place===u.place&&!v.dead&&v.occupies!==false&&same(v.position,to))||
    !hut.permits(s,u.place,from,to,'creature',k)||
    !shell.permits(s,host.scene(s,k),k,[to],'body'))return {row};
  const masks=Object.values(terrain(s,k,to,host).areas).filter(a=>
    (!a.place||a.place===u.place)&&!a.suppressed&&a.cells.some(p=>same(p,to)));
  const cost=edge.feet*(masks.some(x=>x.difficult)&&!freedom.active(s,k)?2:1);
  if(remaining<cost||masks.some(x=>x.barrier))return {row};
  return {row,to,cost,feet:edge.feet};
}
function compel(s,e,host,draw){
  const {row,to,feet,cost}=pending(s,e,host);
  if(to){
    check(e.kind==='move'&&e.attempt===undefined);
    const result=leg(s,{...e,kind:'walk',voluntary:false,to},host,draw);
    const n=result.world;
    check(same(n.units[e.actor].position,to)&&n.stride.spent-s.stride.spent===cost);
    n.compelled={...row,feet:row.feet+feet,cost:row.cost+cost,last:to};
    return result;
  }
  check(e.kind==='end-turn'&&typeof e.attempt==='boolean');
  const world=pull.endTurn(s,{...row,kind:e.kind,revision:s.revision,reviewed:true,maximum:true,
    hazardsReviewed:true,reactionsSettled:true,attempt:e.attempt},draw);
  delete world.compelled;
  return {world,events:[],receipt:{feet:row.feet,cost:row.cost}};
}
// Each verified Flame contact is a distinct settlement. An unresolved
// competing hazard needs a host ordering before either can be committed.
function fire(s,k,from,host,draw,events){
  const u=s.units[k],matches=[];
  for(const row of s.effects){
    const {caster:actor}=row;
    if(row.spell!==flame.id||actor===k||s.units[actor]?.place!==u.place||row!==flame.active(s,actor))continue;
    const at=s.units[actor].position;
    if(from&&distance(at,from)<=5||!inside(host.scene(s,k),at,u.position,5))continue;
    matches.push(row);
  }
  if(!matches.length)return s;
  check(matches.length===1&&!s.pendingContacts&&!s.focusSave&&!s.pendingFall);
  const {caster:actor,instance}=matches[0];
  const next=flame.contact(s,host.scene(s,k),{actor,subject:k,mover:k,from,instance,turn:s.turnNo,
    reason:from?'enter':'end',verified:true,stamp:s.sceneStamp,revision:s.revision},draw);
  if(next!==s)events.push({reason:'flame-contact',report:next.lastInvestiture});
  return next;
}
function end(s,e,host,draw){
  permit(s,e);check(e.kind==='end-turn'&&s.turn.active===e.actor);
  const events=[];
  const world=fire(s,e.actor,null,host,draw,events);
  return {world,events};
}
module.exports={leg,compel,end};
