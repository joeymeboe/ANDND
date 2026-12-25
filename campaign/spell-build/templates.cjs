'use strict';
// Compile only reviewed data into host handlers. A definition never supplies
// code, a path, a grant, DC, payment, scene, or permission to expose a target.
const {isProxy}=require('node:util').types;
const World=require('../spell-world/targets.cjs');
const {distance}=require('../spell-world/geometry.cjs');
const {count,cantrip}=require('../spell-engine/cantrips.cjs');
const Saves=require('../spell-engine/saves.cjs');
const Conditions=require('../spell-engine/conditions.cjs');
const {stamp}=require('../spell-rulings/host.cjs');
const {visible}=require('../spell-rulings/instant.cjs');
const {measured,victims}=require('../spell-rulings/bursts.cjs');
const {areaSpell}=require('../spell-levels/2/aganazzars-scorcher.cjs');

function check(ok){
  if(!ok)throw Error('Invalid spell template.');
}
function freeze(data){
  if(data&&typeof data==='object'){
    for(const part of Object.values(data))freeze(part);
    Object.freeze(data);
  }
  return data;
}

// Use explicit units. Damage entries give the base count and additional
// dice per higher slot. Ranged cantrips instead scale by character level.
const definitions=freeze([
  {id:'fire-bolt',level:0,template:'ranged-attack',range:120,
    hit:{type:'fire',count:1,sides:10}},
  {id:'sapping-sting',level:0,template:'save-cantrip',range:['point','feet',30],
    components:'VS',ability:'con',type:'necrotic',sides:4,onFailure:'prone'},
  {id:'sword-burst',level:0,template:'save-cantrip',range:['radius','feet',5],
    components:'V',ability:'dex',type:'force',sides:6},
  {id:'aganazzars-scorcher',level:2,template:'measured-area',range:30,
    materials:['red-dragon-scale'],ability:'dex',type:'fire',sides:8},
  {id:'hold-person',level:2,template:'hold',range:60,filter:{type:'humanoid'}},
  {id:'scorching-ray',level:2,template:'ranged-attack',range:120,
    hit:{type:'fire',count:2,sides:6},rays:3},
  {id:'snillocs-snowball-swarm',level:2,template:'measured-area',range:90,radius:5,
    materials:['piece-of-ice','white-rock-chip'],ability:'dex',type:'cold',sides:6},
  {id:'blight',level:4,template:'save-damage',target:{kind:'creature',sight:true,range:30},
    ability:'con',damage:[{type:'necrotic',count:8,sides:8,perSlot:1}]},
  {id:'flame-strike',level:5,template:'save-damage',ability:'dex',
    target:{kind:'point',range:60,sight:false,area:{shape:'cylinder',size:10,height:40}},
    material:{id:'sulfur'},chooseBoost:true,damage:[
      {type:'fire',count:4,sides:6,perSlot:1},{type:'radiant',count:4,sides:6,perSlot:1}]},
  {id:'hold-monster',level:5,template:'hold',range:90,filter:{exclude:'undead'}},
  {id:'chain-lightning',level:6,template:'save-damage',ability:'dex',bindWorld:true,
    target:{kind:'either',range:150,min:1,max:4,link:{from:'first',range:30,sight:false}},
    material:{id:'amber-wire-and-pins'},damage:[{type:'lightning',count:10,sides:8,perSlot:0}]},
  {id:'circle-of-death',level:6,template:'save-damage',ability:'con',bindWorld:true,
    target:{kind:'point',range:150,sight:false,area:{shape:'sphere',size:60}},
    material:{id:'black-pearl-powder',minCopper:50000,consume:false},
    damage:[{type:'necrotic',count:8,sides:6,perSlot:2}]}
]);

// Compare own data only, including nested arrays. Do not read accessors,
// inherited keys or proxies, or use JSON.stringify on untrusted objects.
function matches(input,expected){
  if(input===expected)return true;
  if(!expected||typeof expected!=='object'||!input||typeof input!=='object'||isProxy(input)||
     Array.isArray(input)!==Array.isArray(expected)||
     Object.getPrototypeOf(input)!==Object.getPrototypeOf(expected))return false;
  const keys=Reflect.ownKeys(expected);
  if(keys.length!==Reflect.ownKeys(input).length)return false;
  return keys.every(k=>{
    const prop=Object.getOwnPropertyDescriptor(input,k);
    return prop&&Object.hasOwn(prop,'value')&&prop.enumerable===Object.prototype.propertyIsEnumerable.call(expected,k)&&
      matches(prop.value,expected[k]);
  });
}

function scaling(d,rank){
  check(Number.isSafeInteger(rank)&&rank>=d.level&&rank<=(d.level?7:0));
  return rank-d.level;
}
function attack(d,{rank,characterLevel,boost}){
  const up=scaling(d,rank);
  check(boost===undefined);
  const hit={...d.hit},target={kind:'either',range:d.range,sight:false};
  if(!d.level)hit.count*=count(characterLevel);
  if(d.rays)Object.assign(target,{min:d.rays+up,max:d.rays+up,repeat:true});
  return {target,hit};
}
function saveDamage(d,{rank,boost}){
  const up=scaling(d,rank);
  check(d.chooseBoost&&up?d.damage.some(p=>p.type===boost):boost===undefined);
  const target=structuredClone(d.target);
  if(target.link)target.max+=up;
  const parts=d.damage.map(({type,count,sides,perSlot})=>({
    type,count:count+(!d.chooseBoost||type===boost?up*perSlot:0),sides
  }));
  return {target,...d.material?{material:{...d.material}}:{},
    save:{ability:d.ability,half:true},damage:parts.length===1?parts[0]:parts};
}
function hold(d,{rank,boost}){
  check(boost===undefined);
  return {target:{kind:'creature',range:d.range,sight:true,max:1+scaling(d,rank)},
    material:{id:'straight-iron'},save:{ability:'wis',half:false},
    hold:{...d.filter,condition:'paralyzed',seconds:60}};
}
function cluster(scene,actor,target,targets,point){
  const frame=World.bind(scene,actor,target,targets,point);
  // Pairwise separation, not just the distance to the first subject.
  for(let i=1;i<frame.positions.length;i++)for(let j=1;j<i;j++)
    check(distance(frame.positions[i],frame.positions[j])<=30);
  return frame;
}

// The trusted offer is optional at registration, required at cast time.
// The counter chain can advance revision but cannot change that offer.
function current(s,actor){
  const a=s.localChoice,prior=s.interrupt?.choice;
  check(a&&a.actor===actor&&stamp(a.token));
  if(prior)check(prior.actor===actor&&prior.id===a.spell&&prior.decision===a.token&&prior.revision===a.revision);
  return {[a.token]:prior?{...a,revision:s.revision}:a};
}
function saveCantrip(d){
  function select(s,q,scene,a){
    if(d.range[0]==='point'){
      const k=visible(s,q,scene,d.range[2]);
      return {ids:[k],cover:[0],positions:[s.units[q.actor].position,s.units[k].position]};
    }
    const origin=measured(s,q,scene,a);
    const cells=scene.cells.filter(p=>distance(p,origin)<=d.range[2]);
    const {[q.actor]:caster,...units}=s.units;
    const rows=victims({...s,units},scene,a,origin,cells,d.ability);
    return {ids:rows.map(r=>r.id),cover:rows.map(r=>r.cover),
      positions:[origin,...rows.map(r=>s.units[r.id].position)]};
  }
  function apply(s,c,selection,effect,draw,scene){
    const events=Saves.apply(s,s.last.choice,effect,selection,draw,scene);
    if(d.onFailure)for(const e of events){
      const u=s.units[e.id],kind=d.onFailure;
      if(e.save.passes||u.dead||Conditions.immunities(s,e.id).has(kind)||
        Conditions.list(s,e.id).some(r=>r.kind===kind))continue;
      (u.conditions??=[]).push({kind,id:d.id+'-'+c.instance+'-'+e.id});
      e[kind]=true;
    }
    return events;
  }
  const rule=cantrip({...d,select,apply});
  return Object.freeze({...rule,...rule.handler(current)});
}
function buildTemplate(definition){
  const d=definitions.find(candidate=>matches(definition,candidate));
  check(d);
  // Always build from immutable canonical data. Host descriptors and the
  // results of spec() are fresh, even when callers reuse a JSON definition.
  const {id,level}=d;
  switch(d.template){
    case 'ranged-attack':return Object.freeze({id,level,spec:g=>attack(d,g)});
    case 'save-cantrip':return saveCantrip(d);
    case 'measured-area':return Object.freeze(areaSpell(d));
    case 'save-damage':return Object.freeze({id,level,spec:g=>saveDamage(d,g),
      ...(d.bindWorld?{bind:World.bind}:{})});
    case 'hold':return Object.freeze({id,level,spec:g=>hold(d,g),bind:cluster});
    default:throw Error('Unsupported spell template.');
  }
}
module.exports=Object.freeze({definitions,buildTemplate});
