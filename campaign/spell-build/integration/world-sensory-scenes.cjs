'use strict';
// PHB 211, 230, 260, 276. Cues are private decisions and witness receipts,
// never map entities, light-based discovery grants, or obstacle creation.
const {check,valid,sync,subject}=require('../../spell-rulings/host.cjs');
const {text,localSenses,present}=require('../../spell-rulings/knowledge.cjs');
const {graph,key,distance}=require('../../spell-world/geometry.cjs');
const {bind}=require('../../spell-world/targets.cjs');
const {has,same,point}=require('../../spell-world/surfaces.cjs');
const {action}=require('../../spell-levels/5/mislead.cjs');
const {inTime}=require('../../spell-engine/conditions.cjs');
const {series}=require('../../dm-spell-instant.cjs');
const {abilityCheck}=require('../../spell-support.cjs');
const integer=Number.isSafeInteger;

function aim(s,scene,actor,at,range){
  const u=subject(s,actor),site=s.places?.[u.place];
  check(site?.authorized===true&&scene.id===u.place&&scene.revision===s.revision);
  const mapped=point(graph(site).position(point(at)));
  const frame=bind(scene,actor,{kind:'point',range,sight:false},[],mapped);
  check(same(frame.positions[0],u.position));
  return mapped;
}
function object(input,range){
  const {o,s,scene,q}=input,u=subject(s,o.object);
  check(u.kind==='object'&&!u.destroyed&&u.place===o.place&&valid(o.object)&&
    typeof u.instance==='string'&&u.instance.length&&o.objectInstance===u.instance&&
    scene.entities.some(x=>x.id===o.object&&x.kind==='object'&&same(x.position,u.position)));
  const frame=bind(scene,q.actor,{kind:'object',range,sight:false},[o.object]);
  check(same(frame.positions[0],s.units[q.actor].position)&&same(frame.positions[1],u.position));
  return u;
}
function anchor(input){
  const {s,q,scene,o}=input;
  const at=aim(s,scene,q.actor,o.at,30);
  check(['mental','audible'].includes(o.mode)&&Array.isArray(o.exclusions)&&
    new Set(o.exclusions).size===o.exclusions.length&&o.footprintReviewed===true);
  for(const k of o.exclusions){
    check(subject(s,k).kind!=='object'&&(k===q.actor||scene.known(q.actor,k)||
      Array.isArray(o.knownExclusions)&&o.knownExclusions.includes(k)));
  }
  const plan={at,mode:o.mode,exclusions:o.exclusions};
  if(o.object){
    const u=object(input,30);
    check(['door','window'].includes(u.type)&&same(u.position,at)&&u.closable===true);
    return {...plan,object:o.object,objectInstance:u.instance,cells:[at]};
  }
  // One bounded, complete, axis-aligned volume. The host attests which
  // surveyed cells are part of a room clipped by walls.
  check(Array.isArray(o.cells)&&o.cells.length&&o.cells.length<=64&&has(o.cells,at));
  const cells=o.cells.map(point),map=graph(input.site);
  check(new Set(cells.map(key)).size===cells.length);
  for(const p of cells){
    map.position(p);
    check(has(scene.cells,p)&&distance(input.unit.position,p)<=30&&scene.ray(at,p)?.clear===true);
  }
  for(const axis of ['q','r','z']){
    const values=cells.map(x=>x[axis]);
    check(Math.max(...values)-Math.min(...values)<4);
  }
  return {...plan,cells};
}
function record(s,e,remote=false){
  sync(s,e);
  const r=s.effects.find(x=>x.sensory&&x.caster===e.caster&&x.instance===e.instance);
  check(e.reviewed===true&&r&&inTime(s,r)&&!r.suppressed&&s.places?.[e.place]?.authorized===true&&
    !s.interrupt&&!s.pending&&!s.focusSave&&!s.review&&!s.pendingFall&&!s.turn.prompt);
  const place=r.sensorySite?r.place:s.units[r.target]?.place;
  check(remote||place===e.place&&s.units[e.actor].place===place);
  return r;
}
function due(s,actor,from,to){
  const u=subject(s,actor);
  check(present(s,actor)&&!u.dead&&u.kind!=='object'&&s.places[u.place]?.authorized===true);
  return s.effects.filter(r=>r.spell==='alarm'&&r.sensory&&r.place===u.place&&
    !r.suppressed&&inTime(s,r)&&!has(r.cells,from)&&has(r.cells,to)).map(r=>
      ({caster:r.caster,instance:r.instance,place:r.place,serial:r.serial+1}));
}
function stageTrigger(s,e){
  const r=record(s,e),u=s.units[e.actor],caster=subject(s,r.caster);
  check(r.spell==='alarm'&&integer(e.serial)&&e.serial===r.serial+1&&e.contactReviewed===true&&
    !u.dead&&u.kind!=='object'&&(u.width??1)===1&&present(s,e.actor));
  const map=graph(s.places[e.place]),to=map.position(u.position);
  if(r.object){
    const obj=subject(s,r.object);
    check(!obj.destroyed&&r.objectInstance===obj.instance&&obj.place===r.place&&same(obj.position,r.at));
  }
  if(e.kind==='enter'){
    const from=map.position(point(e.from));
    check(!has(r.cells,from)&&has(r.cells,to)&&distance(from,to)===5&&map.edge(from,to)?.walk);
  }else{
    check(e.kind==='touch'&&has(r.cells,point(e.at))&&distance(to,e.at)<=5);
  }
  const world=structuredClone(s);
  world.effects[s.effects.indexOf(r)].serial=e.serial;
  let alert=null;
  if(!r.exclusions.includes(e.actor)){
    if(r.mode==='audible')alert={kind:'audible',feet:60,seconds:10};
    else{
      let feet;
      if(caster.place===r.place)feet=distance(map.position(caster.position),r.at);
      else{
        check(e.rangeReviewed===true&&integer(e.distanceFeet)&&e.distanceFeet>=0);
        feet=e.distanceFeet;
      }
      if(feet<=5280&&!caster.dead&&present(s,r.caster)){
        check(!caster.conditions?.some(c=>c.kind==='unconscious')&&
          !s.effects.some(x=>x.target===r.caster&&x.spell==='catnap'&&!x.suppressed&&inTime(s,x)));
        if(caster.sleeping===true)world.units[r.caster].sleeping=false;
        alert={kind:'mental',recipient:r.caster};
      }
    }
  }
  return {world,alert};
}
function trigger(s,e){
  const result=stageTrigger(s,e);
  result.world.revision++;
  return result;
}

function mask(scene,points){
  const cells=scene.cells.filter(p=>points.some(a=>{
    if(distance(a,p)>10)return false;
    const ray=scene.ray(a,p);
    check(typeof ray?.clear==='boolean');
    return ray.clear;
  })).map(point);
  return {reviewed:true,place:scene.id,cells};
}
function lights(s,scene,actor,o,previous){
  const combined=o.mode==='combined';
  check((combined||o.mode==='separate')&&Array.isArray(o.points)&&
    (combined?o.points.length===1:o.points.length>=2&&o.points.length<=4));
  const points=o.points.map(p=>aim(s,scene,actor,p,120));
  if(previous){
    check(previous.mode===o.mode&&previous.points.length===points.length&&o.pathReviewed===true&&
      points.every((p,i)=>distance(previous.points[i],p)<=60));
  }
  if(!combined)check(points.every((p,i)=>points.some((q,j)=>i!==j&&distance(p,q)<=20)));
  const forms=o.forms??previous?.forms??points.map(()=>combined?'humanoid':'light');
  check(Array.isArray(forms)&&forms.length===points.length&&forms.every((shape,i)=>
    (combined?shape==='humanoid':['light','torch','lantern','orb'].includes(shape))&&
    (!previous||shape===previous.forms[i])));
  return {mode:o.mode,points,forms:[...forms],glow:mask(scene,points)};
}
function illumination(s,place,p,base){
  check(['none','dim','bright'].includes(base)&&s.places?.[place]?.authorized===true);
  graph(s.places[place]).position(point(p));
  const lit=s.effects.some(r=>r.spell==='dancing-lights'&&inTime(s,r)&&!r.suppressed&&
    r.glow?.place===place&&has(r.glow.cells,p));
  return lit&&base==='none'?'dim':base;
}
// Use on the current staged frame after any room movement or geometry change.
// The host owns the surrounding revision and refreshes the active shade mask.
function reconcile(s,scene){
  check(scene.revision===s.revision&&s.places?.[scene.id]?.authorized===true);
  const n=structuredClone(s);
  n.effects=n.effects.filter(r=>{
    if(r.spell!=='dancing-lights'||!r.sensory||!inTime(n,r)||r.suppressed)return true;
    const u=subject(n,r.caster);
    if(u.place!==r.place)return false;
    if(r.place!==scene.id)return true;
    const kept=r.points.map(p=>distance(p,u.position)<=120);
    r.points=r.points.filter((_,i)=>kept[i]);
    r.forms=r.forms.filter((_,i)=>kept[i]);
    if(!r.points.length)return false;
    r.glow=mask(scene,r.points);
    return !n.effects.some(x=>x.spell==='darkness'&&x.shade?.place===r.place&&!x.suppressed&&
      inTime(n,x)&&r.glow.cells.some(p=>has(x.shade.cells,p)));
  });
  return n;
}

function depiction(o,limit){
  check(o.appearanceReviewed===true&&o.harmless===true&&o.mode==='image'&&
    Array.isArray(o.feet)&&o.feet.length===3&&o.feet.every(n=>Number.isFinite(n)&&n>0&&n<=limit));
  check(limit===5?o.form==='object':['object','creature','phenomenon'].includes(o.form));
  return {look:text(o.cue),form:o.form,feet:o.feet};
}
function image(input){
  const {s,o,q,scene}=input,minor=q.id==='minor-illusion';
  const at=aim(s,scene,q.actor,o.at,minor?30:60);
  const grants=s.casters[q.actor].grants.filter(g=>g.id===q.id&&g.mode===q.mode&&
    g.rank===q.rank&&g.provider===q.provider);
  check(grants.length===1&&integer(grants[0].dc)&&grants[0].dc>0);
  const plan={at,mode:o.mode,dc:grants[0].dc,aware:[]};
  if(minor&&o.mode==='sound'){
    check(o.soundReviewed===true&&o.withinVolume===true);
    return {...plan,sound:text(o.cue)};
  }
  return {...plan,...depiction(o,minor?5:15)};
}
function move(s,e,scene){
  const r=record(s,e);
  check(r.caster===e.actor&&['dancing-lights','silent-image'].includes(r.spell));
  const lightsMove=r.spell==='dancing-lights';
  const n=action(s,e,lightsMove),row=n.effects[s.effects.indexOf(r)];
  if(lightsMove){
    Object.assign(row,lights(s,scene,e.actor,e,r));
    return reconcile(n,{...scene,revision:n.revision});
  }
  check(e.pathReviewed===true&&e.form===r.form&&e.naturalMovement===true);
  const shape=depiction(e,15);
  check(shape.feet.every((x,i)=>x===r.feet[i]));
  Object.assign(row,shape,{at:aim(s,scene,e.actor,e.at,60)});
  return n;
}
function illusion(s,e){
  const r=record(s,e);
  check(['minor-illusion','silent-image'].includes(r.spell)&&!r.aware.includes(e.actor));
  const senses=localSenses(s,e.actor);
  check(r.sound?!senses.deafened:!senses.blinded);
  return r;
}
function inspect(s,e,draw){
  const row=illusion(s,e),u=s.units[e.actor];
  check(e.perceived===true&&integer(u.investigation));
  const out=action(s,e),rolls=[];
  const result=abilityCheck(out,e.actor,{mod:u.investigation,ability:'int',dc:row.dc,
    guidance:e.guidance,fearInSight:e.fearInSight},series(rolls,draw));
  if(result.passes)out.effects[s.effects.indexOf(row)].aware.push(e.actor);
  out.lastInspection={actor:e.actor,instance:row.instance,rolls,checkResult:result};
  return out;
}
function interact(s,e){
  const row=illusion(s,e);
  check(row.mode==='image'&&e.physical===true&&e.witnessed===true);
  const world=structuredClone(s);
  world.effects[s.effects.indexOf(row)].aware.push(e.actor);
  world.revision++;
  return world;
}
function project(s,e,r){
  const senses=localSenses(s,e.actor);
  if(!e.permitted||r.spell==='alarm')return null;
  if(r.object){
    const obj=s.units[r.object];
    if(!obj||obj.destroyed||obj.place!==e.place||obj.instance!==r.objectInstance||
      r.flameSerial&&(!obj.burning||obj.flameSerial!==r.flameSerial))return null;
  }
  const result={};
  if(!senses.blinded&&e.permitted.look===true&&r.look)result.look=r.look;
  if(!senses.deafened&&e.permitted.sound===true&&r.sound)result.sound=r.sound;
  if(!senses.remote){
    if(e.permitted.touch===true&&r.touch)result.touch=r.touch;
    if(e.permitted.scent===true&&r.scent)result.scent=r.scent;
    if(e.permitted.taste===true&&r.flavor)result.flavor=r.flavor;
    if(e.permitted.touch===true&&['warm','chill'].includes(r.change))result.temperature=r.change;
  }
  if(r.volume&&!senses.deafened&&e.permitted.sound===true)result.voiceMultiplier=r.volume;
  if(r.forms&&!senses.blinded&&e.permitted.look===true&&Array.isArray(e.visibleLights)){
    const seen=r.forms.filter((_,i)=>e.visibleLights.includes(i));
    if(seen.length)result.lights=seen;
  }
  if(!Object.keys(result).length)return null;
  if(r.aware?.includes(e.actor)||r.aware&&e.truesightApplies===true){
    result.faint=true;
    if(result.look)result.transparent=true;
  }
  return result;
}
// A one-shot cue can be witnessed only on its original state. The observer
// gets neither the private token nor the rest of the original event.
function cue(s,e){
  sync(s,e);
  const r=s.last?.events?.[0];
  check(r?.instant===true&&e.instance===s.revision&&e.instance===r.instance&&
    e.reviewed===true&&e.place===r.place&&s.units[e.actor].place===r.place&&
    s.places[r.place]?.authorized===true&&s.last.choice.actor===e.caster);
  return project(s,e,r);
}
function view(s,e){return project(s,e,record(s,e))}
module.exports={aim,object,anchor,record,due,trigger,stageTrigger,cue,lights,illumination,reconcile,image,move,inspect,interact,view};
