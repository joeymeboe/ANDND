'use strict';
// XGE 170. The host must supply surveyed level ground, complete contacts,
// and the original creatures' reviewed choice among tied exits. No pit,
// unsupported airborne landing, hidden navigation or inferred destination.
const {handler,follow,check,integer,coords,World,Conditions,unit,step,shift,key,distance,save}
  =require('../../dm-spell-containment.cjs');
const {land}=require('../../spell-world/space.cjs');
const {graph}=require('../../spell-world/geometry.cjs');
const id='watery-sphere';
const same=(t,link)=>t.spell===id&&t.caster===link.caster&&t.instance===link.instance;
function members(s,link){
  return s.effects.filter(t=>same(t,link)&&!t.anchor&&t.condition==='restrained'&&!t.suppressed&&
    Conditions.inTime(s,t)&&Conditions.list(s,t.target).some(c=>c.id===t.conditionId));
}
function release(s,link,k){
  s.effects=s.effects.filter(t=>!same(t,link)||t.anchor||t.target!==k);
}
function prone(s,k,link){
  if(Conditions.immunities(s,k).has('prone')||Conditions.list(s,k).some(t=>t.kind==='prone'))return false;
  (s.units[k].conditions??=[]).push({kind:'prone',id:'water-fall-'+link.instance+'-'+k});
  return true;
}
function flat(s,place,origin){
  check(s.places[place].cells.every(p=>(p.z??0)===origin.z));
}
function inside(scene,center,p,k){
  if(distance(center,p)>5)return false;
  const line=scene.ray(center,p,k);
  check(typeof line?.clear==='boolean');return line.clear;
}
function outside(u,origin,p){
  const width=u.width??1;
  for(let i=0;i<width;i++)for(let j=0;j<width;j++)
    if(distance(origin,{q:p.q+i,r:p.r+j,z:p.z})<=5)return false;
  return true;
}
// Limit choices to surveyed, straight, unblocked ejections. No voluntary
// action is spent. A ranked host choice is required even for a tied space.
function exit(s,place,origin,k,selected){
  const u=s.units[k],site=s.places[place],map=graph(site);
  const choices=site.cells.filter(p=>outside(u,origin,p)&&
    land(s,s.revision,place,[{id:k,position:p}]).arrived);
  const nearest=Math.min(...choices.map(p=>distance(p,u.position)));
  const p=coords(map.position(selected));
  check(choices.some(t=>key(t)===key(p))&&distance(u.position,p)===nearest);
  const dq=p.q-u.position.q,dr=p.r-u.position.r;
  check((!dq||Math.abs(dq)*5===nearest)&&(!dr||Math.abs(dr)*5===nearest));
  let from=coords(u.position);
  for(let n=0;n<nearest;n+=5){
    const next={q:from.q+Math.sign(dq),r:from.r+Math.sign(dr),z:from.z};
    check(step(s,map,place,from,next,u.width??1));
    from=next;
  }
  return p;
}
function entrants(s,scene,place,origin,prior=[]){
  const ids=[];
  for(const [k,u] of Object.entries(s.units)){
    if(u.place!==place||u.occupies===false||u.kind==='object'||u.dead||prior.includes(k))continue;
    const touches=inside(scene,origin,u.position,k);
    // A wider creature anchored outside the area needs a separate
    // footprint ruling. Never silently skip its overlapping squares.
    if(!touches&&(u.width??1)>1)check(outside(u,origin,u.position));
    if(touches){
      unit(s,scene,place,k);
      check(['tiny','small','medium','large','huge','gargantuan'].includes(u.size));
      check((u.width??1)===({large:2,huge:3,gargantuan:4}[u.size]??1));
      check(!s.effects.some(t=>t.spell===id&&t.target===k&&!t.anchor&&Conditions.inTime(s,t)));
      ids.push(k);
    }
  }
  return ids;
}
function review(s,scene,place,origin,ids,a,prior=[]){
  check(Array.isArray(a.order)&&a.order.length===ids.length&&new Set(a.order).size===ids.length&&
    a.order.every(k=>ids.includes(k))&&a.exitChoices===true);
  const targets=a.order.map(k=>{
    const u=unit(s,scene,place,k),auto=['huge','gargantuan'].includes(u.size);
    check(auto||integer(u.saves?.str));
    return {id:k,size:u.size,position:coords(u.position),auto,exit:exit(s,place,origin,k,a.exits[k])};
  });
  // Reserve nonintersecting landing cells before a save can spend a die.
  // Mixed Large groups needing multiple simultaneous expulsions are held.
  const live=targets.filter(t=>!t.auto).map(t=>t.id),possible=[...prior,...live];
  const large=possible.some(k=>s.units[k].size==='large');
  check(!large||possible.length<=2);
  const overflow=possible.length>(large?1:4);
  const falls=overflow?possible.slice(0,-1).map(k=>{
    const position=coords(a.falls[k]),u=s.units[k];
    check(distance(origin,position)===10&&outside(u,origin,position)&&
      land(s,s.revision,place,[{id:k,position}]).arrived);
    const toward={q:origin.q+Math.sign(position.q-origin.q),r:origin.r+Math.sign(position.r-origin.r),z:origin.z};
    check(step(s,graph(s.places[place]),place,toward,position));
    return {id:k,position};
  }):[];
  const reserved=new Map();
  for(const {id:k,position} of [...targets.map(t=>({id:t.id,position:t.exit})),...falls]){
    const width=s.units[k].width??1;
    for(let i=0;i<width;i++)for(let j=0;j<width;j++){
      const cell=key({q:position.q+i,r:position.r+j,z:position.z});
      check(!reserved.has(cell)||reserved.get(cell)===k);reserved.set(cell,k);
    }
  }
  return {targets,falls};
}
function measure(s,q,scene,a,map){
  check(!q.targets.length&&a.ground===true&&a.complete===true);
  const origin=coords(map.position(a.origin));flat(s,a.place,origin);
  const frame=World.bind(scene,q.actor,{kind:'point',range:90,sight:true,area:{shape:'sphere',size:5}},[],origin);
  const ids=entrants(s,scene,a.place,origin);
  check(frame.result.ids.length===ids.length&&ids.every(k=>frame.result.ids.includes(k)));
  return {origin,...review(s,scene,a.place,origin,ids,a)};
}
function catchAll(s,scene,link,d,draw){
  const events=[];
  for(const t of d.targets){
    const k=t.id,result=t.auto?{passes:true,automatic:true}:save(s,scene,k,'str',link.dc,0,draw,['restrained']);
    const event={id:k,save:result};events.push(event);
    if(result.passes){
      shift(s,link.place,[{id:k,position:t.exit}]);event.ejected=t.exit;
    }else if(Conditions.immunities(s,k).has('restrained')||Conditions.prevents(s,k,'restrained',true))
      event.prevented=true;
    else{
      const held=members(s,link);
      if(held.length===4||held.length&&(t.size==='large'||held.some(r=>s.units[r.target].size==='large'))){
        const who=held[held.length===1?0:draw(held.length)-1].target;
        const fall=d.falls.find(r=>r.id===who);check(fall);
        release(s,link,who);shift(s,link.place,[fall]);
        event.fall={...fall,prone:prone(s,who,link)};
      }
      s.effects.push({spell:id,caster:link.caster,instance:link.instance,target:k,rank:link.rank,
        concentration:true,start:s.clock,until:link.until,condition:'restrained',
        conditionId:'water-'+link.instance+'-'+k,engulfed:true});
      event.restrained=true;
    }
  }
  return events;
}
function apply(s,scene,link,d,draw){
  link.origin=d.origin;
  return catchAll(s,scene,link,d,draw);
}
// Restrict this adapter to a measured ground plane and a single final ram.
// The host must preflight contact-free intermediate steps before invoking it.
function move(s,e,scene,draw){
  return follow(s,e,scene,id,'move-water','action',draw,(out,link,map,die)=>{
    check(e.actor===link.caster&&e.ground===true&&e.complete===true&&Array.isArray(e.path)&&
      e.path.length>0&&e.path.length<=6&&key(e.from)===key(link.origin));
    flat(out,e.place,link.origin);
    const held=members(out,link).map(t=>t.target);
    const dq=e.path[0].q-link.origin.q,dr=e.path[0].r-link.origin.r;
    for(const [i,p] of e.path.entries()){
      const to=coords(map.position(p));
      check(to.q-link.origin.q===dq&&to.r-link.origin.r===dr&&step(out,map,e.place,link.origin,to));
      const arrivals=held.map(k=>{
        const u=out.units[k],from=u.position,position={q:from.q+dq,r:from.r+dr,z:to.z};
        check(u.place===link.place&&distance(link.origin,from)<=5&&
          step(out,map,e.place,from,position,u.width??1));
        return {id:k,position};
      });
      shift(out,e.place,arrivals);link.origin=to;
      if(i<e.path.length-1)check(!entrants(out,scene,e.place,to,held).length);
    }
    const frame={...scene,entities:scene.entities.map(t=>({...t,position:out.units[t.id].position}))};
    const ids=entrants(out,frame,e.place,link.origin,held);
    const detail=review(out,frame,e.place,link.origin,ids,e,held);
    const events=catchAll(out,frame,link,detail,die);
    return [{carried:held,to:link.origin},...events];
  });
}
// Stage one externally authorized step into an existing sphere. An end in
// the same water never substitutes for a fresh entry or grants movement.
function enter(before,after,e,scene,draw){
  const {anchor,frame}=require('../../dm-spell-containment.cjs');
  const {sync}=require('../../spell-rulings/host.cjs');
  const {ledger}=require('../shared/bonus.cjs');
  sync(after,e);
  const old=anchor(before,id,e.instance),s=structuredClone(after),link=anchor(s,id,e.instance);
  check(e.kind==='enter-water'&&e.reviewed===true&&e.contactFree===true&&e.complete===true&&
    e.turn===s.turnNo&&before.turnNo===e.turn&&before.revision+1===s.revision&&
    old&&link&&old.place===e.place&&link.place===e.place&&key(link.origin)===key(old.origin)&&
    before.sceneStamp===e.stamp&&!s.interrupt&&!s.pending&&!s.focusSave&&!s.review&&!s.turn.prompt&&
    s.lastContainment?.revision!==s.revision);
  const u=unit(s,scene,e.place,e.actor),start=before.units[e.actor];
  check(start.place===e.place&&outside(start,link.origin,start.position)&&
    step(s,frame(s,scene,e.place),e.place,start.position,u.position,u.width??1));
  const held=members(s,link).map(t=>t.target);
  const ids=entrants(s,scene,e.place,link.origin,held);
  check(ids.length===1&&ids[0]===e.actor);
  const d=review(s,scene,e.place,link.origin,ids,e,held),{rolls,die}=ledger(draw);
  const events=catchAll(s,scene,link,d,die);
  s.lastContainment={spell:id,actor:e.actor,instance:e.instance,revision:s.revision,kind:e.kind,turn:e.turn,events,rolls};
  return s;
}
function endTurn(s,e,scene,draw){
  return follow(s,e,scene,id,'end-water',null,draw,(out,link,map,die)=>{
    const restraint=members(out,link).find(t=>t.target===e.actor);
    check(restraint&&integer(e.turn)&&e.turn>(restraint.lastSave??-1)&&typeof e.attempt==='boolean');
    restraint.lastSave=e.turn;
    if(!e.attempt)return [];
    check(e.exitChoices===true);
    const position=exit(out,e.place,link.origin,e.actor,e.exit);
    const result=save(out,scene,e.actor,'str',link.dc,0,die,['restrained']);
    if(result.passes){
      release(out,link,e.actor);
      shift(out,e.place,[{id:e.actor,position}]);
    }
    return [{id:e.actor,save:result}];
  });
}
// Call once around the owner's staged expiry, focus loss, dismissal or
// dispel, before new movement. Suppression alone does not end the spell.
function reconcile(before,after){
  const lost=before.effects.filter(t=>t.spell===id&&t.anchor&&Conditions.inTime(before,t)&&
    !after.effects.some(r=>r.anchor&&same(r,t)&&Conditions.inTime(after,r)));
  if(!lost.length)return after;
  check(after.clock>=before.clock&&
    (after.revision===before.revision+1||after.revision===before.revision&&after.clock>before.clock));
  const out=structuredClone(after);
  for(const link of lost){
    if(out.waterEnds?.some(t=>same(t,link)))continue;
    const dropped=[],quenched=[];
    for(const t of members(before,link)){
      const u=out.units[t.target];
      check(u.place===link.place&&key(u.position)===key(before.units[t.target].position));
      if(prone(out,t.target,link))dropped.push(t.target);
    }
    for(const [k,u] of Object.entries(out.units)){
      if(u.kind!=='object'||!u.burning||u.destroyed||u.place!==link.place)continue;
      const holders=[u.heldBy,u.carriedBy,u.wornBy].filter(x=>x!=null);
      check(new Set(holders).size<=1);
      const source=holders.length?out.units[holders[0]]:u;
      check(source&&source.place===link.place);
      if(distance(source.position,link.origin)>30)continue;
      check(typeof u.normalFlame==='boolean');
      if(u.normalFlame){u.burning=false;quenched.push(k)}
    }
    out.effects=out.effects.filter(t=>!same(t,link));
    (out.waterEnds??=[]).push({spell:id,caster:link.caster,instance:link.instance,dropped,quenched});
  }
  return out;
}
module.exports=Object.freeze({...handler({id,range:90,material:'water-drop',measure,apply}),
  members,move,enter,endTurn,reconcile});
