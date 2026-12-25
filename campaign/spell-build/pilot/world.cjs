'use strict';
// 2014 PHB 215, 220, 234, 282 and XGE 150, 152, 155, 158.
// A definition describes one published effect. Only current, private host
// decisions bind cells, participants, terrain, hearing or travel.
const {isDeepStrictEqual:equal,types:{isProxy}}=require('node:util');
const {instant}=require('../../spell-rulings/instant.cjs');
const {check,integer,prepare,fuel,light}=require('./world-common.cjs');
const {measured,directed,victims}=require('../../spell-rulings/bursts.cjs');
const {bind}=require('../../spell-world/targets.cjs');
const {area}=require('../../spell-world/movement.cjs');
const {same,has}=require('../../spell-world/surfaces.cjs');
const {distance,key}=require('../../spell-world/geometry.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const motions=require('./world-motion.cjs');
const projectile=require('./world-catapult.cjs');
const bonfire=require('./world-bonfire.cjs');

function row(id,level,template,shape,range,components,ability,type,dice,sides,half,extra={}){
  return Object.freeze({id,level,template,shape,range,components,ability,type,dice,sides,half,...extra});
}
const definitions=Object.freeze([
  row('arms-of-hadar',1,'world-burst','radius',10,'VS','str','necrotic',2,6,true,{reactionLock:true}),
  row('burning-hands',1,'world-burst','cone',15,'VS','dex','fire',3,6,true,{ignite:true}),
  row('catapult',1,'world-trajectory','point',60,'S','dex','bludgeoning',3,8,false,{flight:90}),
  row('dissonant-whispers',1,'world-retreat','point',60,'V','wis','psychic',3,6,true),
  row('earth-tremor',1,'world-burst','point',10,'VS','dex','bludgeoning',1,6,false,{terrain:true}),
  row('thunderwave',1,'world-burst','cube',15,'VS','con','thunder',2,8,true,{push:10,audible:300}),
  row('infestation',0,'world-scatter','point',30,'VSM','con','poison',1,6,false,{material:'living-flea'}),
  row('create-bonfire',0,'world-field','point',60,'VS','dex','fire',1,8,false,{seconds:60,ignite:true})
]);

function ground(s,scene,a,cells,origin){
  check(a.groundReviewed===true&&Array.isArray(a.ground)&&a.ground.length===cells.length);
  const mapped=new Map(a.ground.map(({cell,material})=>[key(cell),material]));
  const terrain=[];
  for(const p of cells){
    const kind=mapped.get(key(p));
    check((p.z??0)===(origin.z??0)&&['loose-earth','stone','other'].includes(kind));
    if(scene.isGround)check(scene.isGround(p)===true);
    if(kind!=='other')terrain.push(p);
  }
  return terrain;
}
function burst(d,s,q,scene,a){
  const origin=measured(s,q,scene,a);
  const cells=d.shape==='cone'||d.shape==='cube'?
    directed(s,q,scene,a,d.push?'front-cube':'cone',d.range):
    bind(scene,q.actor,{kind:'point',range:0,sight:false,
      area:{shape:'sphere',size:d.range,includeOrigin:true}},[],origin).result.cells;
  // Excluding the originator is independent of the mask. A companion
  // sharing the origin can still be affected. Do not require a caster save.
  const {[q.actor]:caster,...others}=s.units;
  const rows=victims(d.shape==='cone'&&a.includeOrigin?s:{...s,units:others},
    scene,a,origin,cells,d.ability);
  if(s.order){
    check(rows.every(r=>s.order.includes(r.id)));
    rows.sort((x,y)=>s.order.indexOf(x.id)-s.order.indexOf(y.id));
  }
  const plan={...prepare(s,q,scene,d,rows),cells,origin,turn:s.turnNo};
  if(d.reactionLock){
    plan.reactions=rows.map(({id})=>{
      check(typeof s.turn.reactions[id]==='boolean');
      return s.turn.reactions[id];
    });
  }
  if(d.ignite)plan.fuel=fuel(s,scene,a,cells,origin);
  if(d.terrain){
    check(rows.every(({id})=>{
      const u=s.units[id];
      return u.grounded===true&&!u.flying&&!u.heldAloft;
    }));
    plan.terrain=ground(s,scene,a,cells,origin);
  }
  if(d.push){
    check(a.includeOrigin===false);
    plan.moves=motions.wave(s,scene,a,origin,cells,rows);
  }
  return plan;
}
function resolveBurst(d,s,c,plan,dc,die,scene){
  const {selection,formula}=plan;
  const events=selection.ids.length?Saves.apply(s,s.last.choice,{...formula,dc},selection,die,scene):[];
  const report={events};
  if(d.ignite)report.ignited=light(s,plan.fuel);
  for(const e of events){
    if(e.save.passes)continue;
    const u=s.units[e.id];
    if(d.reactionLock){
      // Timing.next restores exactly this actor's reaction at turn start.
      s.turn.reactions[e.id]=false;
      e.reactionLocked=true;
    }
    if(d.terrain&&!u.dead&&!Conditions.immunities(s,e.id).has('prone')&&
      !Conditions.list(s,e.id).some(r=>r.kind==='prone')){
      (u.conditions??=[]).push({kind:'prone',id:'tremor-'+c.instance+'-'+e.id});
      e.prone=true;
    }
  }
  if(plan.terrain?.length){
    const name='tremor-'+c.instance;
    check(!Object.hasOwn(s.areas??={},name));
    s.areas[name]={...area(plan.terrain,{difficult:true}),spell:d.id,place:scene.id,created:s.clock};
    report.field=name;
  }
  if(d.push){
    report.pushed=motions.push(s,plan.moves,events);
    report.sound={feet:d.audible,origin:plan.origin,place:scene.id};
  }
  return report;
}
// Hand work is credited only after an independently elapsed, uninterrupted
// minute. Never advance the clock or clear a different spell's ground.
function clear(s,e){
  const a=s.areas?.[e.field],u=s.units[e.actor];
  check(e.reviewed===true&&s.revision===e.revision&&e.stamp===s.sceneStamp&&e.manual===true&&
    e.uninterrupted===true&&e.finished===s.clock&&integer(e.started)&&integer(e.finished)&&
    e.finished-e.started>=60&&a?.spell==='earth-tremor'&&e.started>=a.created&&
    e.started>=(s.lastClear?.[e.actor]??0)&&u?.place===a.place&&u.hp>0&&!u.dead&&
    s.places[a.place]?.authorized===true&&Conditions.traits(s,e.actor).canAct&&
    has(a.cells,e.point)&&distance(u.position,e.point)<=5);
  const next=structuredClone(s);
  for(const [id,field] of Object.entries(next.areas)){
    if(field.spell!=='earth-tremor'||field.place!==a.place||field.created>e.started)continue;
    field.cells=field.cells.filter(p=>!same(p,e.point));
    if(!field.cells.length)delete next.areas[id];
  }
  (next.lastClear??={})[e.actor]=e.finished;
  next.revision++;
  return next;
}

const abilities={str:'strength',dex:'dexterity',con:'constitution',wis:'wisdom'};
function build(definition,lookup){
  // Compare plain scalar data, never run a caller's getter, writer or code.
  check(definition&&typeof definition==='object'&&!isProxy(definition)&&
    Object.getPrototypeOf(definition)===Object.prototype&&typeof lookup==='function');
  const fields=Reflect.ownKeys(definition);
  const d=definitions.find(row=>fields.length===Object.keys(row).length&&fields.every(k=>{
    const desc=Object.getOwnPropertyDescriptor(definition,k);
    return Object.hasOwn(row,k)&&desc.enumerable&&Object.hasOwn(desc,'value')&&desc.value===row[k];
  }));
  check(d);
  let handler;
  if(d.id==='create-bonfire')handler=bonfire.build(d,lookup);
  else{
    const [inspect,apply]=d.id==='catapult'?[projectile.inspect,projectile.apply]:
      d.id==='infestation'?[motions.infestation,motions.infestResult]:
      d.id==='dissonant-whispers'?[motions.whispers,motions.whisperResult]:[burst,null];
    handler=instant({...d,material:d.material?{id:d.material}:null,save:true,
      inspect:(s,q,scene,a)=>{
        check(d.level===1||q.rank===0&&q.mode==='cantrip');
        return inspect(d,s,q,scene,a);
      },
      apply:(s,c,plan,dc,die,scene)=>apply?apply(s,plan,dc,die,scene):resolveBurst(d,s,c,plan,dc,die,scene)
    },lookup);
  }
  return Object.freeze({...handler,spec(book,grant){
    check(equal(book.saves,[abilities[d.ability]])&&equal(book.damageTypes,[d.type])&&
      book.tags.includes(d.level?'higher-slot':'cantrip-scaling')&&
      equal(book.duration,d.seconds?[['timed','minute',1]]:[['instant',null,null]]));
    return handler.spec(book,grant);
  }});
}
module.exports=Object.freeze({definitions,build,clear,onEnter:bonfire.onEnter,end:bonfire.end,onObject:bonfire.onObject});
