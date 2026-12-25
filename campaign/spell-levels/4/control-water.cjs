'use strict';
// PHB p. 227. The survey describes one body of freestanding water. It must
// supply the actual shore, trench, current, vessel paths or vortex section.
const {rule,check,unit,event,complete,owner,action,once,active,survey,entry,
  has,distance,key,n,axis,Roll,damage,athletics}=require('../../dm-spell-nature.cjs');
const {land}=require('../../spell-world/space.cjs');
const {step}=require('../../spell-world/movement.cjs');
const {hash}=require('../../spell-world/surfaces.cjs');
const id='control-water',level=4;
function cells(list,allowed){
  check(Array.isArray(list)&&list.length>0&&new Set(list.map(key)).size===list.length&&
    list.every(p=>has(allowed,p)));
}
function waveRows(s,src,w){
  const rows=[];
  for(const [k,u] of Object.entries(s.units)){
    if(u.place!==src.place||!u.vehicle||!has(w.cells,u.position))continue;
    if(u.size==='gargantuan')continue;
    check(u.kind==='object'&&['tiny','small','medium'].includes(u.size)&&(u.width??1)===1&&
      u.authorized===true&&u.unoccupied===true&&!u.destroyed&&!u.attached&&!u.capsized);
    const lane=w.lanes.find(l=>has(l,u.position));check(lane);
    rows.push({id:k,position:lane.at(-1)});
  }
  if(rows.length)check(land(s,s.revision,src.place,rows).arrived);
  return rows;
}
function inspect(src,site,selection,s,scene){
  const w=site.water;
  check(w?.free===true&&['standing','open','flowing'].includes(w.kind));
  cells(w.cells,src.cells);
  const {mode}=selection;
  if(mode==='flood'){
    check(w.kind==='standing'&&n(selection.rise)&&selection.rise>0&&selection.rise<=20&&
      w.flood?.rise===selection.rise&&w.flood.reviewed===true&&Array.isArray(w.flood.spill));
    if(w.flood.spill.length){
      cells(w.flood.spill,scene.cells);
      check(w.flood.spill.every(p=>!has(w.cells,p)));
    }
  }else if(mode==='wave'){
    check(w.kind==='open'&&w.travelReviewed===true&&Array.isArray(w.lanes)&&w.lanes.length);
    const flat=w.lanes.flat();cells(flat,w.cells);
    check(flat.length===w.cells.length&&w.lanes.every(l=>l.length>=2&&
      l.every((p,i)=>!i||distance(l[i-1],p)===5)&&distance(l[0],l.at(-1))===(l.length-1)*5));
    src.initialWave=hash([waveRows(s,src,w),s.units]);
  }else if(mode==='part'){
    check(w.trenchReviewed===true&&w.toBottom===true&&w.across===true);
    cells(w.trench,w.cells);cells(w.banks,w.cells);
    check(w.trench.every(p=>!has(w.banks,p)));
  }else if(mode==='redirect'){
    check(w.kind==='flowing'&&w.currentReviewed===true);
    axis(selection.direction,true);
  }else{
    check(mode==='whirlpool'&&w.vortexReviewed===true&&n(w.width)&&n(w.length)&&n(w.depth)&&
      w.width>=50&&w.length>=50&&w.depth>=25&&site.side>=50);
    cells(w.vortex,w.cells);
    check(has(w.vortex,site.center)&&w.vortex.every(p=>distance(site.center,p)<=25));
  }
}
function wave(s,src,site,die){
  const rows=waveRows(s,src,site.water),events=[];
  for(const r of rows){
    const vessel=s.units[r.id];
    vessel.position=structuredClone(r.position);
    vessel.capsized=die(4)===1;
    events.push({...r,capsized:vessel.capsized});
  }
  return events;
}
function begin(s,src,site,die){
  if(src.choice.mode!=='wave')return [];
  src.lastWave=src.created;
  return wave(s,src,site,die);
}
function refill(s,src){
  const start=Math.min(s.clock,src.until);
  check(n(start+6));
  if(s.clock<start+6)(s.waterRefills??=[]).push({place:src.place,survey:src.survey,digest:src.digest,
    start,until:start+6,instance:src.instance});
}
function change(s,e,scene,draw){
  const {next,link,site,die,events}=event(s,e,id,scene,draw);
  owner(s,link,e);
  if(e.kind==='wave'){
    check(link.choice.mode==='wave'&&e.turn>link.lastWave&&e.travelReviewed===true);
    link.lastWave=e.turn;
    events.push(...wave(next,link,site,die));
  }else{
    check(e.kind==='change'&&e.transitionReviewed===true);
    action(next,e.actor);
    inspect(link,site,e.selection,s,scene);
    if(link.choice.mode==='part'&&e.selection.mode!=='part')refill(next,link);
    if(link.choice.mode!==e.selection.mode)delete link.caught;
    link.choice=structuredClone(e.selection);
    if(e.selection.mode==='wave'){
      link.lastWave=e.turn;
      events.push(...wave(next,link,site,die));
    }
  }
  return complete(s,next);
}
// Call on the same trusted state pair as focus, replacement or expiration.
function reconcile(before,after){
  check(after.revision===before.revision+1&&after.clock>=before.clock);
  const out=structuredClone(after);
  out.waterRefills=(out.waterRefills??[]).filter(x=>x.until>out.clock);
  for(const src of before.effects){
    if(src.spell!==id||!src.nature||src.choice.mode!=='part'||!active(before,id,src.instance))continue;
    if(!active(out,id,src.instance)&&!out.effects.some(t=>t.instance===src.instance&&t.suppressed)&&
      !out.waterRefills.some(x=>x.instance===src.instance))refill(out,src);
  }
  return out;
}
function project(s,scene,instance){
  const src=active(s,id,instance);
  if(!src)return null;
  const {water:w}=survey(s,scene,src),{mode,direction,rise}=src.choice;
  const result={mode,until:src.until,wet:w.cells};
  if(mode==='part')Object.assign(result,{wet:w.cells.filter(p=>!has(w.trench,p)),trench:w.trench,banks:w.banks});
  if(mode==='flood')Object.assign(result,{rise,wet:w.cells.concat(w.flood.spill)});
  if(mode==='wave')result.waveHeight=20;
  if(mode==='redirect')result.direction=direction;
  if(mode==='whirlpool')Object.assign(result,{vortex:w.vortex,caught:src.caught??{}});
  return structuredClone(result);
}
function applyVortex(next,e,link,events,die,scene){
  const u=next.units[e.actor];
  if(u.kind==='object'){
    check(n(e.round)&&e.round===next.roundNo&&u.simpleDamage===true&&!u.carriedBy&&!u.wornBy&&
      !u.attached&&n(u.hp)&&n(u.maxHp)&&u.hp>0);
    once(link,'object',e.actor,e.round);
    const packet={type:'bludgeoning',...Roll.dice(die,8,2)};
    const result=Roll.damage(u,[packet]);
    u.hp=result.afterHP;u.temp=result.afterTemp;
    if(u.hp===0)u.destroyed=true;
    events.push({id:e.actor,damage:result.damage});
  }else{
    const [hit]=damage(next,link,[e.actor],[0],'str',true,
      {type:'bludgeoning',count:2,sides:8},die,scene);
    if(active(next,id,link.instance)){
      (link.caught??={})[e.actor]=!hit.save.passes;
      hit.caught=link.caught[e.actor];
    }
    events.push(hit);
  }
}
function vortex(s,e,scene,draw){
  const {next,link,site,die,events}=event(s,e,id,scene,draw),w=site.water;
  const object=s.units[e.actor].kind==='object',u=unit(s,scene,e.actor,object);
  check(link.choice.mode==='whirlpool'&&e.submerged===true&&has(w.cells,u.position));
  if(object&&e.kind==='round'){
    check(has(w.vortex,u.position)&&e.remained===true);
  }else{
    check(!object||e.kind==='enter');
    entry(s,e,{...link,cells:w.vortex},u);
  }
  applyVortex(next,e,link,events,die,scene);
  return complete(s,next);
}
// Direction and cadence come from a measured movement ruling. Reject
// unresolved contacts or a path skipping the first vortex boundary.
function pull(s,e,scene,draw){
  const {next,link,site,die,events}=event(s,e,id,scene,draw),w=site.water;
  const object=s.units[e.actor].kind==='object',u=unit(s,scene,e.actor,object);
  const toward=p=>Math.min(...w.vortex.map(v=>distance(v,p)));
  check(!require('../../spell-engine/saves.cjs').hasAuras(s)&&!s.shelters&&s.areas&&
    e.kind==='pull'&&link.choice.mode==='whirlpool'&&e.cadenceApproved===true&&
    e.submerged===true&&has(w.cells,u.position)&&toward(u.position)<=25&&toward(u.position)>0&&
    Array.isArray(e.path)&&e.path.length===2&&e.path.every((p,i)=>has(w.cells,p)&&
      toward(p)===toward(u.position)-5*(i+1)));
  once(link,'pull',e.actor,e.turn);
  const moved=step(next,s.places[link.place],{kind:'forced',subject:e.actor,
    path:e.path,feet:10,revision:s.revision});
  check(!moved.events.length&&key(moved.world.units[e.actor].position)===key(e.path.at(-1)));
  next.units[e.actor].position=moved.world.units[e.actor].position;
  if(has(w.vortex,e.path.at(-1))){
    once(link,'enter',e.actor,e.turn);
    applyVortex(next,e,link,events,die,scene);
  }
  return complete(s,next);
}
function swim(s,e,scene,draw){
  const {next,link,site,die,events}=event(s,e,id,scene,draw),u=unit(s,scene,e.actor);
  check(e.kind==='swim'&&link.choice.mode==='whirlpool'&&s.turn.active===e.actor&&
    e.submerged===true&&has(site.water.cells,u.position));
  const caught=link.caught?.[e.actor]===true;
  if(caught)action(next,e.actor);
  else once(link,'swim',e.actor,e.turn);
  const roll=athletics(s,e,link,die,caught);
  if(roll.passes&&caught)delete link.caught[e.actor];
  events.push({id:e.actor,roll,canSwimAway:roll.passes});
  return complete(s,next);
}
module.exports=Object.freeze({...rule({id,level,source:'phb',page:227,range:300,
  duration:['timed','minute',10],seconds:600,material:'water-and-dust',inspect,begin}),
  change,project,reconcile,pull,vortex,swim});
