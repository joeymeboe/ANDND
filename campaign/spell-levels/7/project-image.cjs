'use strict';
// PHB 270. A remote sensory origin, never a body, route or casting origin.
// The host selects the initial viewpoint as with Mislead.
const {action}=require('../5/destructive-wave.cjs');
const {Conditions,World,named,series}=require('../../dm-spell-instant.cjs');
const {check,choice,subject,sync}=require('../../spell-rulings/host.cjs');
const {text,comprehends}=require('../../spell-rulings/knowledge.cjs');
const {graph,key,distance}=require('../../spell-world/geometry.cjs');
const {location,measured}=require('../../spell-world/relocation.cjs');
const {abilityCheck}=require('../../spell-support.cjs');
const {plan}=require('../../../game/spell-components.js');
const id='project-image',material={id:'personal-replica',minCopper:500};
function measure(s,q,scene,target){
  const k=q.actor,u=subject(s,k),o=named(s,q),point=choice(s.imageSites,o.site);
  World.bind(scene,k,{kind:'self',range:0},q.targets);
  const gear=plan(s.casters[k],{verbal:true,somatic:true,material});
  check(o.kind==='projection'&&o.place===u.place&&['self','copy'].includes(o.origin)&&
    point.approved===true&&point.seenBy?.includes(k)&&point.measured===true&&
    point.from===u.place&&key(point.anchor)===key(u.position)&&Number.isSafeInteger(point.feet)&&
    point.feet>=0&&point.feet<=500*5280&&gear.itemId===o.replica&&
    s.casters[k].components.items.some(x=>x.id===o.replica&&x.owner===k&&x.depicts===k));
  const at=measured(s,point.place,point.position);
  if(u.place===point.place)check(distance(u.position,at)===point.feet);
  return {place:point.place,position:at,origin:o.origin,site:o.site,feet:point.feet,replica:o.replica};
}
function apply(s,c,proof,draw,row){
  Object.assign(row,proof.detail,{dc:proof.dc,aware:[]});return [];
}
const image=(s,k,instance)=>s.effects.find(x=>x.spell===id&&x.caster===k&&x.instance===instance&&
  x.target===k&&x.concentration&&!x.suppressed&&Conditions.inTime(s,x));
function current(s,e){
  sync(s,e);
  const t=image(s,e.caster,e.instance);
  check(t&&e.reviewed===true&&e.place===t.place&&key(t.position)===key(e.from)&&
    !s.review&&!s.interrupt&&!s.pending&&!s.pendingFall&&!s.travelPending&&!s.focusSave&&!s.pendingContacts);
  measured(s,t.place,t.position);
  return t;
}
function control(s,e,bonus){
  const t=current(s,e),k=e.actor;
  check(k===s.turn.active&&Conditions.traits(s,k).canAct&&!s.turn.prompt&&
    (bonus?s.turn.bonus:Number.isSafeInteger(s.turn.actions)&&s.turn.actions>0));
  const out=structuredClone(s);
  if(bonus)out.turn.bonus=false;else out.turn.actions--;
  out.revision++;return {out,row:out.effects[s.effects.indexOf(t)]};
}
function switchSense(s,e){
  const {out,row}=control(s,e,true);
  check(e.actor===e.caster&&e.origin===(row.origin==='self'?'copy':'self'));
  row.origin=e.origin;return out;
}
function perform(s,e){
  const {out,row}=control(s,e,false),u=subject(s,e.actor);
  check(e.actor===e.caster&&Array.isArray(e.path)&&e.pathApproved===true&&
    Number.isSafeInteger(u.speed)&&u.speed>=0&&e.currentSpeed===u.speed);
  const site=location(s,row.place),map=graph(site);
  let pos=map.position(row.position),feet=0;
  for(const step of e.path){
    const next=map.position(step),edge=map.edge(pos,next);
    check(edge);feet+=edge.feet;check(feet<=u.speed*2);pos=next;
  }
  const cue=choice(site.performances,e.cue);
  check(cue.approved===true&&cue.actor===e.actor&&cue.instance===row.instance&&
    cue.revision===s.revision&&key(cue.position)===key(pos));
  row.cue=structuredClone(cue);row.position={...pos};return out;
}
// Return only the channel granted to this observer, never a cue table or
// the list of those who discovered the image.
function view(s,e){
  const row=current(s,e);
  if(subject(s,e.actor).place!==row.place||e.perceived!==true)return null;
  const aware=row.aware.includes(e.actor),v={};
  if(e.sight===true){
    v.image=aware?'transparent':'apparent';
    if(row.cue?.look)v.gesture=text(row.cue.look);
  }
  if(e.sound===true&&row.cue?.speech){
    v.voice=aware?'hollow':'apparent';
    const f=row.cue.speech;
    if(f.medium==='speech'&&f.speaker===e.caster&&comprehends(s,e.actor,f,'sound'))v.speech=text(f.words);
  }
  return Object.keys(v).length?v:null;
}
function discern(s,e,draw){
  const row=current(s,e);
  check(!row.aware.includes(e.actor)&&subject(s,e.actor).place===e.place&&e.perceived===true);
  if(e.kind==='contact'){
    check(e.witnessed===true&&e.physical===true);
    const out=structuredClone(s);out.revision++;
    out.effects[s.effects.indexOf(row)].aware.push(e.actor);return out;
  }
  const task=control(s,e,false),rolls=[],mod=s.units[e.actor].investigation;
  check(e.kind==='examine'&&Number.isSafeInteger(mod));
  const result=abilityCheck(task.out,e.actor,{dc:row.dc,ability:'int',mod,guidance:e.guidance,
    fearInSight:e.fearInSight},series(rolls,draw));
  if(result.passes)task.row.aware.push(e.actor);
  task.out.lastInvestigation={actor:e.actor,instance:row.instance,result,rolls};
  return task.out;
}
function senses(s,k,instance){
  const row=image(s,k,instance);
  if(row?.origin!=='copy')return {personal:true};
  return {personal:false,place:row.place,position:{...row.position}};
}
function observe(s,e){
  const row=current(s,e);
  check(row.origin==='copy'&&e.actor===row.caster&&Array.isArray(e.facts));
  const out={sight:[],sound:[]};
  for(const f of e.facts){
    if(f.actor!==e.actor||f.revision!==s.revision||f.stamp!==e.stamp||f.instance!==row.instance||
      f.place!==row.place||f.observed!==true||f.permitted!==true||!['sight','sound'].includes(f.channel)||
      !f.from||key(f.from)!==key(row.position)||!comprehends(s,e.actor,f,f.channel))continue;
    out[f.channel].push(text(f.words));
  }
  return out;
}
function damage(s,e){
  const row=current(s,e);
  check(e.verifiedHit===true&&Number.isSafeInteger(e.damage)&&e.damage>0);
  const out=structuredClone(s);
  out.effects=out.effects.filter(t=>t.caster!==row.caster||t.spell!==id||t.instance!==row.instance);
  out.revision++;return out;
}
module.exports=Object.freeze({...action({id,level:7,components:'VSM',range:['point','miles',500],
  duration:['timed','day',1],seconds:86400,focus:true,target:{kind:'local'},material,measure,apply}),
  switchSense,perform,view,discern,senses,observe,damage});

